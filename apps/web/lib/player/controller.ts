import { youtubeIdSchema } from '@tabtube/shared';
import { createStore, useStore, type Store } from '../store';
import { resumeAt } from '../links';
import { readItem, writeItem } from '../storage';
import { clampPoint, resolvePoint, type Point } from './ab-loop';
import { loadYouTubeApi, YT_STATE, type YouTubeApi, type YouTubePlayer } from './youtube-api';

export interface PlayerState {
  youtubeId: string | null;
  /** offline は YouTube のスクリプト自体を読み込めなかったとき */
  status: 'idle' | 'loading' | 'ready' | 'unavailable' | 'offline';
  playing: boolean;
  currentTime: number;
  duration: number;
  rate: number;
  availableRates: readonly number[];
  a: number | null;
  b: number | null;
  loop: boolean;
  /** 読み込み中の保存した区間 */
  loopId: string | null;
}

/** 再生を始めるまで、YouTube は選べる速度を [1] としか返さないことがある。それまでの仮の一覧 */
const PROVISIONAL_RATES = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75, 2];
const TICK_MS = 50;
/** seekTo の直後は、しばらく移動前の時刻が返る */
const SEEK_SETTLE_MS = 1500;
const RATE_SETTLE_MS = 1000;

const INITIAL: PlayerState = {
  youtubeId: null,
  status: 'idle',
  playing: false,
  currentTime: 0,
  duration: 0,
  rate: 1,
  availableRates: PROVISIONAL_RATES,
  a: null,
  b: null,
  loop: false,
  loopId: null,
};

type Saved = Pick<PlayerState, 'a' | 'b' | 'loop' | 'loopId' | 'rate'> & { position: number };
const savedKey = (youtubeId: string) => `tabtube.player.v1.${youtubeId}`;
const isSec = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0;

function readSaved(youtubeId: string): Saved | null {
  try {
    const v = JSON.parse(readItem('session', savedKey(youtubeId)) ?? 'null') as Saved | null;
    if (!v || !isSec(v.position) || !isSec(v.rate) || v.rate === 0) return null;
    const a = isSec(v.a) ? v.a : null;
    const b = isSec(v.b) && (a === null || v.b > a) ? v.b : null;
    return {
      a,
      b,
      loop: v.loop === true && a !== null && b !== null,
      loopId: typeof v.loopId === 'string' ? v.loopId : null,
      rate: v.rate,
      position: v.position,
    };
  } catch {
    return null;
  }
}

function writeSaved(youtubeId: string, saved: Saved): void {
  writeItem('session', savedKey(youtubeId), JSON.stringify(saved));
}

/**
 * YouTube の埋め込みプレイヤー1つと、A-Bループの状態を持つ。
 * 画面（React）は状態を読むだけにして、50ms ごとの確認で全体を描き直さないようにする。
 */
export class PlayerController {
  readonly store: Store<PlayerState> = createStore(INITIAL);
  private yt: YouTubePlayer | null = null;
  private ytReady = false;
  private container: HTMLElement | null = null;
  /** 読み込みを待つ間に、閉じたり付け替えたりしたことを見分ける */
  private generation = 0;
  private timer: ReturnType<typeof setInterval> | undefined;
  /** まだ1度も再生していない。この間に seekTo を呼ぶと、勝手に再生が始まる */
  private cold = true;
  private coldSeek: number | null = null;
  private ended = false;
  private seeking: { target: number; until: number } | null = null;
  private rateCheckAt = 0;
  private active = false;
  /** 連続再生で次に開く動画。開いたら、頭から再生を始める */
  private upNext: string | null = null;
  /** 連続再生で読み込み、再生が始まるのを待っている */
  private starting = false;
  /** 曲が最後まで終わったとき（ループで戻るときは呼ばない） */
  onEnded: (() => void) | null = null;
  /** A-Bループで B点から A点へ戻ったとき（段階的テンポアップが数える） */
  onLoopRestart: (() => void) | null = null;

  constructor(private readonly loadApi: () => Promise<YouTubeApi> = loadYouTubeApi) {}

  // ---- 動画の開閉 ----

  /** iframe を置く場所を渡す。返す関数で片づける */
  attach(container: HTMLElement): () => void {
    this.container = container;
    void this.create();
    return () => {
      this.destroy();
      this.container = null;
    };
  }

  open(youtubeId: string, options: { start?: number; duration?: number } = {}): void {
    if (this.state.youtubeId === youtubeId || !youtubeIdSchema.safeParse(youtubeId).success) return;
    this.persist();
    const saved = readSaved(youtubeId);
    const { position = options.start ?? 0, ...rest } = saved ?? {};
    this.starting = this.upNext === youtubeId;
    this.upNext = null;
    this.store.set({
      ...INITIAL,
      ...rest,
      youtubeId,
      status: 'loading',
      duration: options.duration ?? 0,
      // 最後まで聴いた曲に戻ったときは、頭から。連続再生では、前に残したループも止めて通しで流す
      currentTime: this.starting ? 0 : resumeAt(position, options.duration),
      ...(this.starting && { loop: false }),
    });
    if (this.ytReady) this.cue();
    else void this.create();
  }

  /** 次に open する動画を、連続再生として頭から再生する */
  playNext(youtubeId: string): void {
    this.upNext = youtubeId;
  }

  close(): void {
    this.upNext = null;
    this.persist();
    this.destroy();
    this.store.set(INITIAL);
  }

  retry(): void {
    this.destroy();
    this.store.set({ status: 'loading' });
    void this.create();
  }

  /** プレイヤーの画面を出しているか。隠すときは一時停止する（見えないまま再生しない） */
  setActive(active: boolean): void {
    this.active = active;
    clearInterval(this.timer);
    if (active) this.timer = setInterval(() => this.tick(), TICK_MS);
    else {
      this.pause();
      this.persist();
    }
  }

  // ---- 再生 ----

  play(): void {
    if (!this.usable()) return;
    if (this.coldSeek !== null) {
      this.startSeek(this.coldSeek);
      this.coldSeek = null;
    }
    this.yt!.playVideo();
  }

  pause(): void {
    if (this.usable() && (!this.cold || this.starting)) this.yt!.pauseVideo();
  }

  toggle(): void {
    if (this.state.playing) this.pause();
    else this.play();
  }

  seek(sec: number): void {
    if (!this.usable()) return;
    const { duration } = this.state;
    const target = Math.max(0, duration > 0 ? Math.min(sec, duration) : sec);
    if (this.cold) this.coldSeek = target;
    else {
      this.startSeek(target);
      // 最後まで再生したあとの seekTo は再生を始めてしまう
      if (this.ended) this.yt!.pauseVideo();
    }
    this.store.set({ currentTime: target });
  }

  /** ゲージで選んだ位置へ。ループの範囲の外なら、A点へ引き戻さないようループを止める */
  jump(sec: number): void {
    const { a, b, loop } = this.state;
    if (loop && a !== null && b !== null && (sec < a || sec >= b)) this.store.set({ loop: false });
    this.seek(sec);
    this.persist();
  }

  seekBy(delta: number): void {
    this.seek(this.now() + delta);
  }

  /** 最初から。ループ中は A点から */
  restart(): void {
    const { loop, a } = this.state;
    this.seek(loop && a !== null ? a : 0);
  }

  /** 今の位置。表示用の currentTime より細かい */
  now(): number {
    if (!this.usable() || this.cold || this.seeking) return this.state.currentTime;
    return this.yt!.getCurrentTime();
  }

  // ---- 速度 ----

  setRate(rate: number): void {
    if (!this.usable()) return;
    this.yt!.setPlaybackRate(rate);
    this.rateCheckAt = Date.now() + RATE_SETTLE_MS;
    this.store.set({ rate });
    this.persist();
  }

  /**
   * 一時的な確認用（#67、dev だけ）。一覧にない速度を YouTube にそのまま渡し、
   * 返ってくる値と、3秒間の再生位置の進みから測った実際の速度を返す
   */
  async probeRate(
    rate: number,
  ): Promise<{ reported: number; measured: number | null; available: number[] } | null> {
    if (!this.usable()) return null;
    const yt = this.yt!;
    yt.setPlaybackRate(rate);
    this.rateCheckAt = Date.now() + 5000;
    await new Promise((r) => setTimeout(r, 1000));
    const playing = this.state.playing && !this.state.loop;
    const t0 = yt.getCurrentTime();
    const w0 = performance.now();
    await new Promise((r) => setTimeout(r, 3000));
    const measured = playing
      ? (yt.getCurrentTime() - t0) / ((performance.now() - w0) / 1000)
      : null;
    return {
      reported: yt.getPlaybackRate(),
      measured,
      available: yt.getAvailablePlaybackRates(),
    };
  }

  stepRate(direction: -1 | 1): void {
    const next = nextRate(this.state.availableRates, this.state.rate, direction);
    if (next !== null) this.setRate(next);
  }

  // ---- A-Bループ ----

  /** 入れられないとき（AがB以降、BがA以前）は false */
  setPoint(point: Point, sec: number): boolean {
    const value = resolvePoint(this.state, point, sec, this.state.duration);
    if (value === null) return false;
    this.applyPoint(point, value);
    return true;
  }

  /**
   * 「A点を設定」「B点を設定」。保存した区間を開いているときは、それを変えずに新しい区間を始める。
   * 2点とも決めたあとで順番が逆になる位置を選んだときも、そこから決め直す。
   */
  markPoint(point: Point, sec: number): boolean {
    const { a, b, loopId, duration } = this.state;
    const fresh =
      loopId !== null ||
      (a !== null && b !== null && resolvePoint({ a, b }, point, sec, duration) === null);
    if (fresh) this.clearLoop();
    return this.setPoint(point, sec);
  }

  /** ドラッグ用。越えそうなときはぎりぎりで止める */
  movePoint(point: Point, sec: number): void {
    this.applyPoint(point, clampPoint(this.state, point, sec, this.state.duration));
  }

  nudge(point: Point, delta: number): boolean {
    const value = this.state[point];
    return value !== null && this.setPoint(point, value + delta);
  }

  toggleLoop(): void {
    const { a, b, loop } = this.state;
    if (a === null || b === null) return;
    this.store.set({ loop: !loop });
    this.persist();
  }

  clearLoop(): void {
    this.store.set({ a: null, b: null, loop: false, loopId: null });
    this.persist();
  }

  /** 保存した区間を呼び出す。止まっていれば止まったまま */
  loadLoop(section: { loopId: string | null; startSec: number; endSec: number }): void {
    const { loopId, startSec, endSec } = section;
    this.store.set({ a: startSec, b: endSec, loop: true, loopId });
    this.seek(startSec);
    this.persist();
  }

  /** ログインから戻ったとき。動画をまだ開いていなければ、開いたときに使われるよう残しておく */
  restoreLoop(youtubeId: string, a: number, b: number): void {
    if (this.state.youtubeId === youtubeId) {
      this.store.set({ a, b, loop: true, loopId: null });
      this.persist();
      return;
    }
    const { rate = 1, position = 0 } = readSaved(youtubeId) ?? {};
    writeSaved(youtubeId, { a, b, loop: true, loopId: null, rate, position });
  }

  setLoopId(loopId: string | null): void {
    this.store.set({ loopId });
    this.persist();
  }

  /** 同じタブで戻ったときのために残す（URL には入れない） */
  persist(): void {
    const { youtubeId, a, b, loop, loopId, rate, currentTime } = this.state;
    if (!youtubeId) return;
    writeSaved(youtubeId, { a, b, loop, loopId, rate, position: currentTime });
  }

  // ---- 内部 ----

  private get state(): PlayerState {
    return this.store.get();
  }

  private usable(): boolean {
    return this.ytReady && this.state.status === 'ready';
  }

  private applyPoint(point: Point, value: number): void {
    const { a, b } = this.state;
    const other = point === 'a' ? b : a;
    // 2点がそろった瞬間にループを始める。そのあとのオン・オフは変えない
    const completed = this.state[point] === null && other !== null;
    this.store.set({ [point]: value, ...(completed && { loop: true }) });
    this.persist();
  }

  private startSeek(target: number): void {
    this.seeking = { target, until: Date.now() + SEEK_SETTLE_MS };
    this.yt!.seekTo(target, true);
  }

  private async create(): Promise<void> {
    const { youtubeId } = this.state;
    if (!this.container || !youtubeId || this.yt) return;
    const generation = ++this.generation;
    let api: YouTubeApi;
    try {
      api = await this.loadApi();
    } catch {
      if (generation === this.generation) this.store.set({ status: 'offline' });
      return;
    }
    const videoId = this.state.youtubeId;
    if (generation !== this.generation || !this.container || !videoId) return;
    const mount = document.createElement('div');
    this.container.replaceChildren(mount);
    const current = () => generation === this.generation;
    this.yt = new api.Player(mount, {
      width: '100%',
      height: '100%',
      videoId,
      playerVars: {
        autoplay: 0,
        playsinline: 1,
        rel: 0,
        modestbranding: 1,
        enablejsapi: 1,
        origin: window.location.origin,
      },
      events: {
        onReady: () => {
          if (!current()) return;
          this.ytReady = true;
          // 準備を待つ間に別の曲へ変わったか、途中から始めるとき
          if (this.state.youtubeId !== videoId || this.state.currentTime > 0) this.cue();
          else this.prepare();
        },
        onStateChange: (e) => current() && this.onState(e.data),
        onPlaybackRateChange: (e) => {
          // 曲の読み込みで1倍に戻る通知は無視する（再生を始めるときに入れ直す）
          if (current() && !this.cold) this.store.set({ rate: e.data });
        },
        onError: () => {
          if (current()) this.store.set({ status: 'unavailable', playing: false });
        },
      },
    });
  }

  private destroy(): void {
    this.generation += 1;
    this.starting = false;
    this.ytReady = false;
    try {
      this.yt?.destroy();
    } catch {
      // 読み込みの途中で閉じると例外になることがある
    }
    this.yt = null;
    this.container?.replaceChildren();
  }

  private cue(): void {
    const { youtubeId, currentTime } = this.state;
    if (!youtubeId) return;
    this.prepare();
    const options = { videoId: youtubeId, startSeconds: currentTime };
    if (this.starting && this.active) this.yt!.loadVideoById(options);
    else {
      this.starting = false;
      this.yt!.cueVideoById(options);
    }
  }

  private prepare(): void {
    this.cold = true;
    this.coldSeek = null;
    this.seeking = null;
    this.ended = false;
    this.store.set({ status: 'ready', playing: false });
  }

  private onState(code: number): void {
    if (code === YT_STATE.buffering || this.state.status !== 'ready') return;
    const { loop, a, rate } = this.state;
    if (code === YT_STATE.playing) {
      this.starting = false;
      if (this.cold) {
        this.cold = false;
        if (this.yt!.getPlaybackRate() !== rate) this.yt!.setPlaybackRate(rate);
        this.rateCheckAt = Date.now() + RATE_SETTLE_MS;
        // 動画の再生ボタンを直接押されたとき
        if (this.coldSeek !== null) this.startSeek(this.coldSeek);
        this.coldSeek = null;
      }
      this.ended = false;
      this.store.set({ playing: true });
      // 次の曲を読み込む間に、別の画面へ移ったときなど。見えないまま再生しない
      if (!this.active) this.pause();
      return;
    }
    this.ended = code === YT_STATE.ended;
    if (this.ended && loop && a !== null) {
      // B点が動画の終わりにあるとき
      this.startSeek(a);
      this.yt!.playVideo();
      this.onLoopRestart?.();
      return;
    }
    this.store.set({ playing: false });
    if (code === YT_STATE.paused) {
      this.starting = false;
      this.persist();
    }
    if (this.ended) this.onEnded?.();
  }

  private tick(): void {
    if (!this.usable()) return;
    const yt = this.yt!;
    const duration = yt.getDuration();
    if (duration > 0) this.store.set({ duration });
    if (this.cold) return;

    const rates = yt.getAvailablePlaybackRates();
    if (rates.length > 0 && rates.join() !== this.state.availableRates.join()) {
      this.store.set({ availableRates: rates });
    }
    // 指定どおりの速度にならない動画がある。実際の値に合わせる
    if (Date.now() > this.rateCheckAt) this.store.set({ rate: yt.getPlaybackRate() });

    let time = yt.getCurrentTime();
    if (this.seeking) {
      const { target, until } = this.seeking;
      if (Date.now() < until && Math.abs(time - target) > 0.75) time = target;
      else this.seeking = null;
    }
    const { playing, loop, a, b, currentTime } = this.state;
    if (playing && loop && a !== null && b !== null && time >= b) {
      this.startSeek(a);
      time = a;
      this.onLoopRestart?.();
    }
    // 表示は0.1秒単位なので、その桁が変わったときだけ知らせる
    if (Math.floor(time * 10) !== Math.floor(currentTime * 10)) {
      this.store.set({ currentTime: time });
    }
  }
}

/** 一覧の中で1段階上・下の速度。端なら null */
export function nextRate(rates: readonly number[], rate: number, direction: -1 | 1): number | null {
  const sorted = [...rates].sort((x, y) => x - y);
  const next = direction === 1 ? sorted.find((r) => r > rate) : sorted.findLast((r) => r < rate);
  return next ?? null;
}

/** アプリに1つだけ */
export const player = new PlayerController();

export function usePlayer<R>(select: (state: PlayerState) => R): R {
  return useStore(player.store, select);
}
