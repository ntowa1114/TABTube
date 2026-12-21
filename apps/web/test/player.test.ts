import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readGuestHistory, writeGuestHistory } from '@/lib/history';
import { clampPoint, resolvePoint } from '@/lib/player/ab-loop';
import { nextRate, PlayerController } from '@/lib/player/controller';
import { draftOf } from '@/lib/player/draft';
import { matchShortcut } from '@/lib/player/shortcuts';
import {
  createTempoRamp,
  rampEverySetting,
  rampStep,
  rampTargetSetting,
  resolveTarget,
} from '@/lib/player/tempo-ramp';
import {
  ALL_RATES,
  DEFAULT_RATES,
  normalizeRate,
  parseRates,
  speedList,
} from '@/lib/player/speed-list';
import {
  countInBeatsSetting,
  countInEveryLoopSetting,
  countInSetting,
  createCountIn,
  prerollSecondsSetting,
  prerollSetting,
  tapBpm,
  type Clicker,
} from '@/lib/player/count-in';
import { placeLabels, sectionColors, ticks } from '@/lib/player/timeline';
import type { YouTubeApi } from '@/lib/player/youtube-api';

const V1 = 'dQw4w9WgXcQ';
const V2 = 'aaaaaaaaaaa';

/** 本物と同じ癖（再生前の seekTo で再生が始まる、など）を持つ偽物 */
class FakePlayer {
  static last: FakePlayer;
  time = 0;
  rate = 1;
  state = 5;
  calls: string[] = [];
  videoId: string;
  constructor(
    _el: HTMLElement,
    readonly options: ConstructorParameters<YouTubeApi['Player']>[1],
  ) {
    this.videoId = options.videoId;
    FakePlayer.last = this;
  }
  to(state: number) {
    this.state = state;
    this.options.events.onStateChange({ data: state });
  }
  playVideo() {
    this.calls.push('play');
    if (this.state !== 1) this.to(1);
  }
  pauseVideo() {
    this.calls.push('pause');
    this.to(2);
  }
  seekTo(sec: number) {
    this.calls.push(`seek ${sec}`);
    this.time = sec;
    if (this.state !== 2 && this.state !== 1) this.to(1);
  }
  cueVideoById({ videoId, startSeconds = 0 }: { videoId: string; startSeconds?: number }) {
    this.calls.push(`cue ${videoId} ${startSeconds}`);
    this.videoId = videoId;
    this.rate = 1;
    this.state = 5;
  }
  loadVideoById({ videoId, startSeconds = 0 }: { videoId: string; startSeconds?: number }) {
    this.calls.push(`load ${videoId} ${startSeconds}`);
    this.videoId = videoId;
    this.rate = 1;
    this.time = startSeconds;
    this.state = 3;
  }
  getCurrentTime = () => this.time;
  getDuration = () => 298.4;
  getPlaybackRate = () => this.rate;
  setPlaybackRate(rate: number) {
    this.rate = rate;
    this.options.events.onPlaybackRateChange({ data: rate });
  }
  getAvailablePlaybackRates = () => [0.25, 0.5, 0.75, 1, 1.5, 2];
  destroy() {
    this.calls.push('destroy');
  }
}
const loadFake = async () => ({ Player: FakePlayer }) as unknown as YouTubeApi;

async function start(options?: { start?: number }) {
  const c = new PlayerController(loadFake);
  c.attach(document.createElement('div'));
  c.open(V1, options);
  c.setActive(true);
  await vi.advanceTimersByTimeAsync(0);
  const yt = FakePlayer.last;
  yt.options.events.onReady();
  const tick = () => vi.advanceTimersByTimeAsync(60);
  return { c, yt, tick, state: () => c.store.get() };
}

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

describe('PlayerController', () => {
  it('開いただけ・位置を変えただけでは再生を始めない', async () => {
    const { c, yt, state } = await start();
    expect(yt.options.playerVars.autoplay).toBe(0);
    c.seek(72);
    c.loadLoop({ loopId: 'x', startSec: 80, endSec: 90 });
    expect(yt.calls).toEqual([]);
    expect(state()).toMatchObject({ playing: false, currentTime: 80, loop: true });
    c.play();
    expect(yt.time).toBe(80);
    expect(state().playing).toBe(true);
  });

  it('動画の再生ボタンを直接押されても、選んだ位置と速度から始める', async () => {
    const { c, yt } = await start();
    c.seek(30);
    c.setRate(0.75);
    yt.rate = 1;
    yt.to(1);
    expect(yt.time).toBe(30);
    expect(yt.rate).toBe(0.75);
  });

  it('B点まで来たら A点へ戻る。移動が反映されるまで二重に戻さない', async () => {
    const { c, yt, tick, state } = await start();
    c.play();
    c.setPoint('a', 10);
    expect(state().loop).toBe(false);
    c.setPoint('b', 12);
    expect(state().loop).toBe(true);
    yt.calls = [];
    yt.time = 11.9;
    await tick();
    expect(yt.calls).toEqual([]);
    yt.time = 12.02;
    yt.seekTo = (sec) => void yt.calls.push(`seek ${sec}`); // 反映が遅れている状態
    await tick();
    await tick();
    expect(yt.calls).toEqual(['seek 10']);
    expect(state().currentTime).toBe(10);
    c.toggleLoop();
    yt.time = 13;
    await vi.advanceTimersByTimeAsync(1600);
    expect(state().currentTime).toBe(13);
  });

  it('B点が動画の終わりでもループする', async () => {
    const { c, yt, tick, state } = await start();
    c.play();
    await tick();
    c.setPoint('a', 290);
    c.setPoint('b', 999);
    expect(state().b).toBe(298.4);
    yt.to(0);
    expect(yt.time).toBe(290);
    expect(state().playing).toBe(true);
  });

  it('A と B は逆にできない', async () => {
    const { c, state } = await start();
    c.setPoint('a', 10);
    expect(c.setPoint('b', 10)).toBe(false);
    expect(c.setPoint('b', 10.1)).toBe(true);
    expect(c.nudge('a', 0.1)).toBe(false);
    c.movePoint('a', 50);
    expect(state()).toMatchObject({ a: 10, b: 10.1 });
  });

  it('保存した区間を開いたまま点を設定すると、新しい区間が始まる', async () => {
    const { c, state } = await start();
    c.loadLoop({ loopId: 'x', startSec: 10, endSec: 20 });
    expect(c.markPoint('a', 60)).toBe(true);
    expect(state()).toMatchObject({ a: 60, b: null, loop: false, loopId: null });
    expect(c.markPoint('b', 50)).toBe(false); // A点だけのときは、逆の順番を断る
    c.markPoint('b', 70);
    c.markPoint('a', 62);
    expect(state()).toMatchObject({ a: 62, b: 70, loop: true });
    c.markPoint('a', 90);
    expect(state()).toMatchObject({ a: 90, b: null, loop: false });
  });

  it('ループの外をゲージで選ぶと、引き戻さずにループを止める', async () => {
    const { c, yt, tick, state } = await start();
    c.play();
    c.loadLoop({ loopId: 'x', startSec: 10, endSec: 20 });
    c.jump(15);
    expect(state().loop).toBe(true);
    c.jump(60);
    await tick();
    expect(yt.time).toBe(60);
    expect(state()).toMatchObject({ a: 10, b: 20, loop: false, loopId: 'x' });
  });

  it('隠したら一時停止し、同じ動画に戻ると位置・速度・A-Bを復元する', async () => {
    const { c, yt, tick, state } = await start();
    c.play();
    c.setRate(0.5);
    c.setPoint('a', 5);
    c.setPoint('b', 9);
    yt.time = 6.5;
    await tick();
    c.setActive(false);
    expect(yt.calls.at(-1)).toBe('pause');
    c.open(V2);
    expect(state()).toMatchObject({ a: null, rate: 1, currentTime: 0 });
    c.open(V1, { start: 100 });
    expect(yt.calls.at(-1)).toBe(`cue ${V1} 6.5`);
    expect(state()).toMatchObject({ a: 5, b: 9, loop: true, rate: 0.5, currentTime: 6.5 });
  });

  it('動画を開く前にログイン前の A-B を戻しても、消えない', async () => {
    const c = new PlayerController(loadFake);
    c.restoreLoop(V1, 12, 20);
    c.open(V1);
    expect(c.store.get()).toMatchObject({ a: 12, b: 20, loop: true });
  });

  it('続きからは、その位置を頭出しするだけ', async () => {
    const { yt, state } = await start({ start: 83 });
    expect(yt.calls).toEqual([`cue ${V1} 83`]);
    expect(state().playing).toBe(false);
  });

  it('曲が終わったら知らせ、連続再生で開いた曲だけを頭から再生する', async () => {
    const { c, yt, state } = await start();
    const ended = vi.fn(() => {
      c.playNext(V2);
      c.open(V2, { duration: 200 });
    });
    // 前に V2 で残したループと位置は使わない
    c.restoreLoop(V2, 10, 20);
    c.onEnded = ended;
    c.play();
    yt.calls = [];
    yt.to(0);
    expect(ended).toHaveBeenCalledTimes(1);
    expect(yt.calls).toEqual([`load ${V2} 0`]);
    expect(state()).toMatchObject({ youtubeId: V2, a: 10, b: 20, loop: false });
    yt.to(1);
    expect(state().playing).toBe(true);

    // 手で移った曲は、頭出しだけ
    c.open(V1);
    expect(yt.calls.at(-1)).toMatch(/^cue /);
    expect(state().playing).toBe(false);
  });

  it('連続再生の読み込み中に隠したら、見えないまま再生しない', async () => {
    const { c, yt, state } = await start();
    c.play();
    c.playNext(V2);
    c.open(V2);
    c.setActive(false);
    yt.to(1);
    expect(yt.calls.at(-1)).toBe('pause');
    expect(state().playing).toBe(false);
  });

  it('最後まで聴いた曲に戻ったら、頭から始める', async () => {
    const { c, yt, tick, state } = await start();
    c.play();
    yt.time = 298;
    await tick();
    c.open(V2);
    c.open(V1, { duration: 298 });
    expect(state().currentTime).toBe(0);
  });

  it('再生できない動画と、読み込めないときを区別する', async () => {
    const { yt, state } = await start();
    yt.options.events.onError({ data: 150 });
    expect(state().status).toBe('unavailable');

    const c = new PlayerController(() => Promise.reject(new Error()));
    c.attach(document.createElement('div'));
    c.open(V1);
    await vi.advanceTimersByTimeAsync(0);
    expect(c.store.get().status).toBe('offline');
  });
});

describe('A-B と速度の計算', () => {
  it('範囲', () => {
    expect(resolvePoint({ a: 10, b: null }, 'b', 9, 100)).toBeNull();
    expect(resolvePoint({ a: null, b: null }, 'a', -3, 100)).toBe(0);
    expect(resolvePoint({ a: 1, b: 2 }, 'a', 1.1 + 0.1, 100)).toBe(1.2);
    expect(clampPoint({ a: 10, b: 20 }, 'a', 25, 100)).toBe(19.9);
    expect(clampPoint({ a: 10, b: 20 }, 'b', 500, 100)).toBe(100);
    expect(nextRate([0.5, 1, 2], 0.75, 1)).toBe(1);
    expect(nextRate([0.5, 1, 2], 2, 1)).toBeNull();
  });
});

describe('matchShortcut', () => {
  const key = (code: string, extra: Partial<KeyboardEvent> = {}) =>
    matchShortcut({
      code,
      key: 'Process', // 日本語入力がオンのとき
      shiftKey: false,
      ctrlKey: false,
      metaKey: false,
      altKey: false,
      repeat: false,
      ...extra,
    });
  it('キーの位置で判定する', () => {
    expect(key('KeyA')).toEqual({ type: 'setPoint', point: 'a' });
    expect(key('Digit3')).toEqual({ type: 'loadLoop', index: 2 });
    expect(key('ArrowLeft', { shiftKey: true })).toEqual({ type: 'seekBy', sec: -10 });
    expect(key('Slash', { shiftKey: true })).toEqual({ type: 'help' });
    expect(key('KeyR', { ctrlKey: true })).toBeNull();
    expect(key('KeyL', { repeat: true })).toBeNull();
  });
  it('日本語配列の [ ] も正しい向きにする', () => {
    expect(key('BracketLeft', { key: '[' })).toEqual({ type: 'stepRate', direction: -1 });
    expect(key('BracketRight', { key: '[' })).toEqual({ type: 'stepRate', direction: -1 });
    expect(key('Backslash', { key: ']' })).toEqual({ type: 'stepRate', direction: 1 });
    expect(key('BracketLeft', { key: '@' })).toBeNull();
  });
});

describe('タイムライン', () => {
  it('目盛りを間引く', () => {
    expect(ticks(298, 880)).toEqual([60, 120, 180, 240]);
    expect(ticks(3600, 880)).toHaveLength(11);
    expect(ticks(298, 326)).toEqual([120, 240]);
  });
  it('区間の色は、並べ替えても変わらない', () => {
    const [x, y] = [{ loopId: '01X' }, { loopId: '02Y' }];
    expect(sectionColors([y!, x!])).toEqual(sectionColors([x!, y!]));
    expect(sectionColors([x!, y!]).get('02Y')).toBe('var(--tt-section-2)');
  });
  it('重なる区間は2段目、それでも重なれば番号だけ', () => {
    const loop = (startSec: number) => ({ startSec, name: 'ギターソロ' });
    const boxes = placeLabels([loop(0), loop(5), loop(8), loop(200)], 300, 600);
    expect(boxes.map((b) => [b.row, b.short])).toEqual([
      [0, false],
      [1, false],
      [0, true],
      [0, false],
    ]);
  });
});

it('未ログインの履歴は、同じ動画を1件にまとめて新しい順に残す', () => {
  const entry = (youtubeId: string, day: number, positionSec = 0) => ({
    youtubeId,
    instrument: 'guitar' as const,
    positionSec,
    openedAt: `2026-12-0${day}T00:00:00.000Z`,
  });
  writeGuestHistory(entry(V1, 1));
  writeGuestHistory(entry(V2, 2));
  writeGuestHistory(entry(V1, 3, 83.4));
  expect(readGuestHistory().map((e) => [e.youtubeId, e.positionSec])).toEqual([
    [V1, 83.4],
    [V2, 0],
  ]);
});

it('下書きは、保存していない A-B があるときだけ出す', () => {
  const loops = [{ loopId: 'x', startSec: 10, endSec: 20 }];
  const draft = (a: number | null, b: number | null, loopId: string | null = null) =>
    draftOf({ a, b, loopId }, loops);
  expect(draft(null, null)).toBeNull();
  expect(draft(5, null)).toEqual({ kind: 'half', next: 'b' });
  expect(draft(null, 5)).toEqual({ kind: 'half', next: 'a' });
  expect(draft(5, 9)).toMatchObject({ kind: 'new' });
  expect(draft(10, 20, 'x')).toBeNull();
  expect(draft(10.1, 20, 'x')).toMatchObject({ kind: 'changed', loop: loops[0] });
  expect(draft(10, 20, '削除済み')).toMatchObject({ kind: 'new' });
  expect(draftOf({ a: 10, b: 20, loopId: 'x' }, undefined)).toBeNull();
});

describe('段階的テンポアップ', () => {
  const rates = [0.25, 0.5, 0.75, 1, 1.5, 2];

  it('決めた周回ごとに1段階上げ、目標は越えない', () => {
    const base = { every: 2, rates, target: 1 };
    expect(rampStep({ ...base, laps: 0, rate: 0.5 })).toEqual({ laps: 1, rate: null });
    expect(rampStep({ ...base, laps: 1, rate: 0.5 })).toEqual({ laps: 0, rate: 0.75 });
    expect(rampStep({ ...base, laps: 1, rate: 1 })).toEqual({ laps: 2, rate: null });
    expect(rampStep({ ...base, laps: 1, rate: 1, target: 1.25 })).toEqual({ laps: 2, rate: null });
  });

  it('ループで戻るたびに数え、範囲や速度を変えたら数え直す。別の動画では止まる', async () => {
    speedList.set(rates);
    rampEverySetting.set('2');
    rampTargetSetting.set('1');
    const { c, yt, tick } = await start();
    const ramp = createTempoRamp(c);
    c.play();
    await tick();
    c.setRate(0.5);
    c.setPoint('a', 10);
    c.setPoint('b', 20);
    ramp.setOn(true);
    const lap = async () => {
      yt.time = c.store.get().b! + 0.1;
      await tick();
      await vi.advanceTimersByTimeAsync(1600);
    };
    await lap();
    expect(ramp.store.get()).toEqual({ on: true, laps: 1 });
    await lap();
    expect(yt.rate).toBe(0.75);
    expect(ramp.store.get().laps).toBe(0);
    await lap();
    c.setPoint('b', 19); // 数えていた1周は捨て、新しい範囲で数え直す
    await lap();
    expect(yt.rate).toBe(0.75);
    await lap();
    expect(yt.rate).toBe(1);
    await lap();
    await lap();
    expect(yt.rate).toBe(1); // 目標で止まる
    c.open(V2);
    expect(ramp.store.get().on).toBe(false);
    rampEverySetting.set('2');
    speedList.reset();
  });

  it('目標が選択肢から消されたら、それ以下でいちばん速い選択肢にする', () => {
    expect(resolveTarget(1, [0.5, 0.9, 1, 1.5])).toBe(1);
    expect(resolveTarget(1, [0.5, 0.9, 1.5])).toBe(0.9);
    expect(resolveTarget(0.3, [0.5, 0.9])).toBe(0.5);
  });
});

describe('速度の選択肢', () => {
  it('0.25〜2の0.05刻みだけを受け付ける', () => {
    expect(normalizeRate(0.85)).toBe(0.85);
    expect(normalizeRate(0.1 + 0.2)).toBe(0.3);
    expect(normalizeRate(0.83)).toBeNull();
    expect(normalizeRate(0.2)).toBeNull();
    expect(normalizeRate(2.05)).toBeNull();
    expect(normalizeRate(Number.NaN)).toBeNull();
    expect(ALL_RATES).toHaveLength(36);
    expect(ALL_RATES[0]).toBe('0.25');
    expect(ALL_RATES.at(-1)).toBe('2');
  });

  it('保存した文字列を、小さい順・重なりなしの一覧にする。壊れていれば初期値', () => {
    expect(parseRates(null)).toBe(DEFAULT_RATES);
    expect(parseRates('1,0.9,0.9,0.5')).toEqual([0.5, 0.9, 1]);
    expect(parseRates('1,abc')).toBe(DEFAULT_RATES);
    expect(parseRates('1')).toBe(DEFAULT_RATES);
  });

  it('初期値と同じなら保存しない。−／＋ は選択肢の中で動き、端では false', async () => {
    speedList.set([1, 0.9, 0.5]);
    expect(localStorage.getItem('tabtube.speeds.v1')).toBe('0.5,0.9,1');
    expect(speedList.get()).toEqual([0.5, 0.9, 1]);
    const { c } = await start();
    expect(c.stepRate(-1)).toBe(true);
    expect(c.store.get().rate).toBe(0.9);
    c.setRate(0.5);
    expect(c.stepRate(-1)).toBe(false);
    speedList.set([...DEFAULT_RATES]);
    expect(localStorage.getItem('tabtube.speeds.v1')).toBeNull();
  });
});

describe('プリロールとカウントイン', () => {
  const fakeClicker = () => {
    const clicks: [number, boolean][] = [];
    const clicker: Clicker = {
      resume: () => undefined,
      click: (delay, accent) => void clicks.push([delay, accent]),
      stop: () => undefined,
    };
    return { clicks, make: () => clicker };
  };
  afterEach(() => {
    for (const store of [prerollSetting, countInSetting, countInEveryLoopSetting]) store.set('off');
    prerollSecondsSetting.set('2');
    countInBeatsSetting.set('4');
  });

  it('プリロールがオンなら、ループの頭と区間の呼び出しで A点の少し前へ戻る', async () => {
    const { c, yt, tick } = await start();
    createCountIn(c, () => null);
    prerollSetting.set('on');
    prerollSecondsSetting.set('3');
    c.loadLoop({ loopId: 'x', startSec: 10, endSec: 20 });
    expect(c.store.get().currentTime).toBe(7);
    c.play();
    await vi.advanceTimersByTimeAsync(1600);
    yt.calls = [];
    yt.time = 20.05;
    await tick();
    expect(yt.calls).toEqual(['seek 7']);
    c.loadLoop({ loopId: 'y', startSec: 1, endSec: 5 });
    expect(c.store.get().currentTime).toBe(0); // 0秒より前には行かない
  });

  it('カウントインは拍を数えてから再生する。もう一度押すとやめる', async () => {
    const { c, yt } = await start();
    const { clicks, make } = fakeClicker();
    const count = createCountIn(c, make);
    countInSetting.set('on');
    countInBeatsSetting.set('4');
    count.setBpm(120); // 0.5秒ごと
    c.play();
    expect(yt.calls).not.toContain('play');
    expect(count.store.get()).toMatchObject({ beat: 1, beats: 4 });
    expect(clicks).toEqual([
      [0, true],
      [0.5, false],
      [1, false],
      [1.5, false],
    ]);
    await vi.advanceTimersByTimeAsync(1100);
    expect(count.store.get().beat).toBe(3);
    await vi.advanceTimersByTimeAsync(1000);
    expect(yt.calls).toContain('play');
    expect(count.store.get().beat).toBe(0);

    c.pause();
    yt.calls = [];
    c.play();
    c.toggle(); // 数えている間に押す
    await vi.advanceTimersByTimeAsync(3000);
    expect(yt.calls).not.toContain('play');
    expect(count.store.get().beat).toBe(0);
  });

  it('速度に合わせて数える。ループのたびに数えるときは、頭で止めて数える', async () => {
    const { c, yt, tick } = await start();
    const { clicks, make } = fakeClicker();
    const count = createCountIn(c, make);
    count.setBpm(100);
    c.setRate(0.5); // 50 BPM = 1.2秒ごと
    c.play();
    countInSetting.set('on');
    countInEveryLoopSetting.set('on');
    countInBeatsSetting.set('2');
    c.setPoint('a', 10);
    c.setPoint('b', 20);
    yt.calls = [];
    yt.time = 20.05;
    await tick();
    expect(yt.calls).toEqual(['seek 10', 'pause']);
    expect(clicks.map(([delay]) => delay)).toEqual([0, 1.2]);
    await vi.advanceTimersByTimeAsync(2500);
    expect(yt.calls.at(-1)).toBe('play');
  });

  it('タップの間隔から、1×のときのテンポを出す', () => {
    expect(tapBpm([0], 1)).toBeNull();
    expect(tapBpm([0, 500, 1000], 1)).toBe(120);
    expect(tapBpm([0, 1000], 0.5)).toBe(120); // 0.5×で60なら、原曲は120
    expect(tapBpm([0, 100], 1)).toBe(240); // 上限
  });
});
