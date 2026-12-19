import type { Instrument } from '@tabtube/shared';
import { player } from './player/controller';
import { readItem, writeItem } from './storage';
import { createStore, useStore } from './store';

/** M-01〜M-05。register で youtubeId がなければ、URL の入力から始める */
export type VideoDialog =
  | { type: 'register'; youtubeId?: string }
  | { type: 'edit'; youtubeId: string }
  | { type: 'instruments'; youtubeId: string }
  | { type: 'playlists'; youtubeId: string; instrument: Instrument }
  | { type: 'report'; youtubeId: string };

const store = createStore<{ dialog: VideoDialog | null }>({ dialog: null });

export function openVideoDialog(dialog: VideoDialog): void {
  player.pause(); // 動画に重なるので、止めてから出す
  store.set({ dialog });
}
export const closeVideoDialog = () => store.set({ dialog: null });
export const useVideoDialog = () => useStore(store, (s) => s.dialog);

// ---- 入力中の内容。再ログインで画面が読み直されても戻せるように残す（M-08） ----

export interface VideoFormValues {
  songTitle: string;
  /** id は候補から選んだとき */
  artist: { id: string | null; name: string };
  kana: string;
  aliases: string;
  instruments: Instrument[];
}

interface FormDraft {
  dialog: VideoDialog;
  values: VideoFormValues;
  savedAt: number;
}

const DRAFT_KEY = 'tabtube.videoForm.v1';
const DRAFT_MAX_AGE_MS = 30 * 60 * 1000;

export function writeFormDraft(dialog: VideoDialog, values: VideoFormValues): void {
  const draft: FormDraft = { dialog, values, savedAt: Date.now() };
  writeItem('session', DRAFT_KEY, JSON.stringify(draft));
}

export const clearFormDraft = () => writeItem('session', DRAFT_KEY, null);

export function readFormDraft(): FormDraft | null {
  try {
    const draft = JSON.parse(readItem('session', DRAFT_KEY) ?? 'null') as FormDraft | null;
    if (!draft || Date.now() - draft.savedAt > DRAFT_MAX_AGE_MS) return null;
    if (!Array.isArray(draft.values.instruments)) return null;
    if (typeof draft.values.artist.name !== 'string') return null;
    return draft;
  } catch {
    return null;
  }
}
