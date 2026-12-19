import type { Instrument } from '@tabtube/shared';
import { createStore, useStore } from '../store';

/** 開いている動画。別のタブへ移っても残り、練習中バーの×で消える */
export interface PlayerTarget {
  youtubeId: string;
  instrument: Instrument | null;
  playlistId: string | null;
  /** 続きから（?t=） */
  start: number;
}

export interface Practicing {
  youtubeId: string;
  songTitle: string;
  artistName: string;
  instrument: Instrument;
  href: string;
}

interface PlayerUi {
  target: PlayerTarget | null;
  practicing: Practicing | null;
  /** 隠しているナビゲーションを出しているか */
  nav: boolean;
  /** 動画（iframe）にフォーカスがあり、ショートカットが効かない */
  keysBlocked: boolean;
  /** M-09 */
  help: boolean;
}

export const playerUi = createStore<PlayerUi>({
  target: null,
  practicing: null,
  nav: false,
  keysBlocked: false,
  help: false,
});

export function usePlayerUi<R>(select: (state: PlayerUi) => R): R {
  return useStore(playerUi, select);
}
