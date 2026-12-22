import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { snapshot, startSettingsSync, type SettingsApi } from '@/lib/settings-sync';
import { speedList } from '@/lib/player/speed-list';
import { themeSetting } from '@/lib/theme';

function fakeApi(remote: { settings: Record<string, string>; updatedAt: string | null }) {
  let resolve!: () => void;
  const loaded = new Promise<void>((r) => (resolve = r));
  const puts: Record<string, string>[] = [];
  const client: SettingsApi = {
    get: async () => {
      await loaded;
      return remote;
    },
    put: async (settings) => void puts.push(settings),
  };
  return { client, puts, load: async () => (resolve(), vi.advanceTimersByTimeAsync(0)) };
}

beforeEach(() => {
  vi.useFakeTimers();
  localStorage.clear();
});
afterEach(() => vi.useRealTimers());

describe('設定をアカウントと合わせる', () => {
  it('アカウントに保存があれば端末に写し、読んでいる部品に知らせる', async () => {
    themeSetting.set('light');
    speedList.set([0.5, 1]);
    const { client, puts, load } = fakeApi({
      settings: { 'tabtube.theme.v1': 'dark' },
      updatedAt: '2026-12-22T00:00:00.000Z',
    });
    const seen = vi.fn();
    const off = themeSetting.subscribe(seen);
    const stop = startSettingsSync(client);
    await load();
    expect(themeSetting.get()).toBe('dark');
    expect(localStorage.getItem('tabtube.speeds.v1')).toBeNull(); // アカウントにないものは初期値へ
    expect(seen).toHaveBeenCalled();
    expect(puts).toEqual([]); // 写しただけでは送り返さない
    off();
    stop();
  });

  it('アカウントに保存がなければ、端末の設定を上げる', async () => {
    themeSetting.set('dark');
    const { client, puts, load } = fakeApi({ settings: {}, updatedAt: null });
    const stop = startSettingsSync(client);
    await load();
    expect(puts).toEqual([{ 'tabtube.theme.v1': 'dark' }]);
    stop();
  });

  it('読み込みを待つ間に変えたら、端末の設定を優先して送る', async () => {
    const { client, puts, load } = fakeApi({
      settings: { 'tabtube.theme.v1': 'light' },
      updatedAt: '2026-12-22T00:00:00.000Z',
    });
    const stop = startSettingsSync(client);
    themeSetting.set('dark');
    await load();
    expect(themeSetting.get()).toBe('dark');
    expect(puts).toEqual([{ 'tabtube.theme.v1': 'dark' }]);
    stop();
  });

  it('そのあとの変更はまとめて送る。対象外のキーでは送らない', async () => {
    const { client, puts, load } = fakeApi({ settings: {}, updatedAt: '2026-12-22T00:00:00.000Z' });
    const stop = startSettingsSync(client);
    await load();
    themeSetting.set('dark');
    speedList.set([0.5, 0.9, 1]);
    localStorage.setItem('tabtube.other.v1', 'x');
    expect(puts).toEqual([]);
    await vi.advanceTimersByTimeAsync(900);
    expect(puts).toEqual([{ 'tabtube.theme.v1': 'dark', 'tabtube.speeds.v1': '0.5,0.9,1' }]);
    expect(snapshot()).toEqual(puts[0]);
    stop();
  });

  it('止めたら、まだ送っていない分を送って終わる', async () => {
    const { client, puts, load } = fakeApi({ settings: {}, updatedAt: '2026-12-22T00:00:00.000Z' });
    const stop = startSettingsSync(client);
    await load();
    themeSetting.set('dark');
    stop();
    expect(puts).toEqual([{ 'tabtube.theme.v1': 'dark' }]);
    themeSetting.set('light');
    await vi.advanceTimersByTimeAsync(900);
    expect(puts).toHaveLength(1);
  });
});
