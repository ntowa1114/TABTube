import type { Settings } from '@tabtube/shared';
import { api, unwrap } from './api/client';
import { onLocalWrite, readItem, writeItem } from './storage';
import { MOTION_KEY, THEME_KEY } from './theme-script';

/**
 * アカウントに置く設定（#72、04 S-07）。ゲストのときはブラウザ（localStorage）だけに置き、
 * ログイン中は同じ値をアカウントにも置いて、別の端末でも同じ設定にする。
 * 端末に覚える設定を増やしたら、ここにキーを足す
 */
export const SYNCED_KEYS: readonly string[] = [
  THEME_KEY,
  MOTION_KEY,
  'tabtube.speeds.v1',
  'tabtube.speedhint.v1',
  'tabtube.ramp.every.v1',
  'tabtube.ramp.target.v1',
  'tabtube.autoplay.v1',
  'tabtube.preroll.v1',
  'tabtube.preroll.sec.v1',
];

/** 今の端末の設定。初期値のままのものは入らない */
export function snapshot(): Settings {
  const settings: Settings = {};
  for (const key of SYNCED_KEYS) {
    const value = readItem('local', key);
    if (value !== null) settings[key] = value;
  }
  return settings;
}

export interface SettingsApi {
  get(): Promise<{ settings: Settings; updatedAt: string | null }>;
  put(settings: Settings): Promise<unknown>;
}

const settingsApi: SettingsApi = {
  get: () => unwrap(api.me.settings.$get()),
  put: (settings) => unwrap(api.me.settings.$put({ json: { settings } })),
};

/** 書き込みをまとめて送るまでの待ち */
const DEBOUNCE_MS = 800;

/**
 * ログイン中だけ動かす。始めたときにアカウントの設定を読み、
 * - アカウントに保存があれば、それを端末に写す（別の端末で変えた分を反映する）
 * - なければ、端末の設定をアカウントに上げる（ゲストのときの設定を引き継ぐ）
 * そのあとは、端末で設定を変えるたびに、まとめてアカウントへ送る
 */
export function startSettingsSync(client: SettingsApi = settingsApi): () => void {
  let stopped = false;
  let ready = false;
  /** 読み込みを待つ間に、端末で変えた */
  let changed = false;
  let applying = false;
  let timer: ReturnType<typeof setTimeout> | undefined;

  const upload = () => {
    clearTimeout(timer);
    timer = undefined;
    void client.put(snapshot()).catch(() => undefined); // 送れなくても、次に変えたときに送る
  };
  const schedule = () => {
    clearTimeout(timer);
    timer = setTimeout(upload, DEBOUNCE_MS);
  };

  const offWrite = onLocalWrite((key) => {
    if (stopped || applying || !SYNCED_KEYS.includes(key)) return;
    changed = true;
    if (ready) schedule();
  });
  // 閉じる直前に、まだ送っていない分を送る
  const onHide = () => timer !== undefined && upload();
  window.addEventListener('pagehide', onHide);

  void client
    .get()
    .then(({ settings, updatedAt }) => {
      if (stopped) return;
      ready = true;
      if (changed || !updatedAt) upload();
      else apply(settings ?? {});
    })
    .catch(() => {
      // 読めなければ端末の設定のまま使い、変えたときに送る
      if (!stopped) ready = true;
    });

  function apply(settings: Settings) {
    applying = true;
    try {
      for (const key of SYNCED_KEYS) writeItem('local', key, settings[key] ?? null);
    } finally {
      applying = false;
    }
    // 設定を読んでいる部品に、別のタブで変わったときと同じ合図を送る
    window.dispatchEvent(new StorageEvent('storage', { key: null }));
  }

  return () => {
    stopped = true;
    offWrite();
    window.removeEventListener('pagehide', onHide);
    if (timer !== undefined) upload();
  };
}
