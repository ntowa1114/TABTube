import { z } from 'zod';
import { INSTRUMENTS } from './instruments';
import { YOUTUBE_ID_RE } from './youtube';

// ---- 共通の部品 -------------------------------------------------------------

export const youtubeIdSchema = z
  .string()
  .regex(YOUTUBE_ID_RE, 'YouTube の動画IDが正しくありません');
export const ulidSchema = z
  .string()
  .regex(/^[0-9A-HJKMNP-TV-Z]{26}$/, 'ID の形式が正しくありません');

export const instrumentSchema = z.enum(INSTRUMENTS);
export const instrumentsSchema = z
  .array(instrumentSchema)
  .min(1, '楽器を1つ以上選んでください')
  .max(INSTRUMENTS.length)
  .refine((list) => new Set(list).size === list.length, '楽器が重複しています');

const text = (min: number, max: number) => z.string().trim().min(min).max(max);

export const songTitleSchema = text(1, 100);
export const artistNameSchema = text(1, 100);
export const playlistNameSchema = text(1, 50);
export const loopNameSchema = text(0, 30);
export const memoSchema = text(0, 200);
/** 秒。小数第1位まで使う。上限は12時間 */
export const secondsSchema = z
  .number()
  .min(0)
  .max(12 * 3600);
export const isoDateTimeSchema = z.iso.datetime({ offset: true });

export const playlistVisibilitySchema = z.enum(['private', 'link']);
export type PlaylistVisibility = z.infer<typeof playlistVisibilitySchema>;

export const videoStatusSchema = z.enum(['active', 'unavailable', 'hidden']);
export type VideoStatus = z.infer<typeof videoStatusSchema>;

// ---- 動画の登録・編集 -------------------------------------------------------

/** 既存のアーティストは id、新しいアーティストは name（読み・別名は任意） */
export const artistRefSchema = z.union([
  z.object({ id: ulidSchema }),
  z.object({
    name: artistNameSchema,
    kana: text(0, 100).optional(),
    aliases: z.array(artistNameSchema).max(10).optional(),
  }),
]);

export const createVideoSchema = z.object({
  youtubeId: youtubeIdSchema,
  songTitle: songTitleSchema,
  artist: artistRefSchema,
  instruments: instrumentsSchema,
});
export type CreateVideoInput = z.infer<typeof createVideoSchema>;

export const updateVideoSchema = z
  .object({
    songTitle: songTitleSchema,
    artist: artistRefSchema,
    instruments: instrumentsSchema,
  })
  .partial()
  .refine((v) => Object.keys(v).length > 0, '変更する項目がありません');
export type UpdateVideoInput = z.infer<typeof updateVideoSchema>;

export const addInstrumentsSchema = z.object({ instruments: instrumentsSchema });

// ---- 通報 -------------------------------------------------------------------

export const REPORT_REASONS = [
  'unavailable', // 動画が見られない
  'wrong_info', // 曲名・アーティストが違う
  'wrong_instrument', // 楽器が違う
  'inappropriate', // 不適切な内容
  'other', // その他
] as const;
export const reportReasonSchema = z.enum(REPORT_REASONS);
export type ReportReason = z.infer<typeof reportReasonSchema>;

export const createReportSchema = z.object({
  reason: reportReasonSchema,
  note: memoSchema.optional(),
});

// ---- 管理 -------------------------------------------------------------------

/** 管理者だけが変えられる状態（unavailable は再取得ジョブが決める） */
export const adminVideoStatusSchema = z.enum(['active', 'hidden']);

export const adminUpdateVideoSchema = z
  .object({
    songTitle: songTitleSchema,
    artist: artistRefSchema,
    instruments: instrumentsSchema,
    status: adminVideoStatusSchema,
  })
  .partial()
  .refine((v) => Object.keys(v).length > 0, '変更する項目がありません');
export type AdminUpdateVideoInput = z.infer<typeof adminUpdateVideoSchema>;

export const adminVideosQuerySchema = z.object({
  q: text(0, 100).optional(),
  status: videoStatusSchema.optional(),
});

export const updateArtistSchema = z
  .object({
    name: artistNameSchema,
    kana: text(0, 100),
    aliases: z.array(artistNameSchema).max(10),
  })
  .partial()
  .refine((v) => Object.keys(v).length > 0, '変更する項目がありません');
export type UpdateArtistInput = z.infer<typeof updateArtistSchema>;

/** from を into にまとめる（from は消える） */
export const mergeArtistsSchema = z
  .object({ fromId: ulidSchema, intoId: ulidSchema })
  .refine((v) => v.fromId !== v.intoId, '同じアーティストはまとめられません');

// ---- プレイリスト -----------------------------------------------------------

export const PLAYLIST_LIMIT = 50;
export const PLAYLIST_ITEM_LIMIT = 100;

export const createPlaylistSchema = z.object({
  name: playlistNameSchema,
  visibility: playlistVisibilitySchema.default('private'),
});

export const updatePlaylistSchema = z
  .object({ name: playlistNameSchema, visibility: playlistVisibilitySchema })
  .partial()
  .refine((v) => Object.keys(v).length > 0, '変更する項目がありません');

export const addPlaylistItemSchema = z.object({
  youtubeId: youtubeIdSchema,
  instrument: instrumentSchema,
});

export const updatePlaylistItemSchema = z
  .object({ pos: z.string().min(1).max(64), instrument: instrumentSchema })
  .partial()
  .refine((v) => Object.keys(v).length > 0, '変更する項目がありません');

// ---- 区間（A-Bループ） ------------------------------------------------------

export const LOOP_LIMIT_PER_VIDEO = 50;
export const MIN_LOOP_LENGTH_SEC = 0.1;

const loopRangeOk = (v: { startSec?: number; endSec?: number }) =>
  v.startSec === undefined ||
  v.endSec === undefined ||
  v.endSec - v.startSec >= MIN_LOOP_LENGTH_SEC - 1e-9;
const loopRangeMessage = 'B点はA点より0.1秒以上後にしてください';

export const createLoopSchema = z
  .object({
    youtubeId: youtubeIdSchema,
    name: loopNameSchema.default(''),
    startSec: secondsSchema,
    endSec: secondsSchema,
    memo: memoSchema.default(''),
  })
  .refine(loopRangeOk, { message: loopRangeMessage, path: ['endSec'] });

export const updateLoopSchema = z
  .object({
    name: loopNameSchema,
    startSec: secondsSchema,
    endSec: secondsSchema,
    memo: memoSchema,
    pos: z.string().min(1).max(64),
  })
  .partial()
  .refine((v) => Object.keys(v).length > 0, '変更する項目がありません')
  .refine(loopRangeOk, { message: loopRangeMessage, path: ['endSec'] });

// ---- 再生履歴 ---------------------------------------------------------------

export const HISTORY_LIMIT = 50;
/** 未ログイン時に localStorage に保存するキー */
export const GUEST_HISTORY_STORAGE_KEY = 'tabtube.history.v1';

export const putHistorySchema = z.object({
  instrument: instrumentSchema,
  positionSec: secondsSchema,
});

export const historyEntrySchema = z.object({
  youtubeId: youtubeIdSchema,
  instrument: instrumentSchema,
  openedAt: isoDateTimeSchema,
  positionSec: secondsSchema,
});
export type HistoryEntry = z.infer<typeof historyEntrySchema>;

/** localStorage の履歴（そのまま取り込み API にも送る） */
export const guestHistorySchema = z.array(historyEntrySchema).max(HISTORY_LIMIT);
export const importHistorySchema = z.object({ items: guestHistorySchema });

// ---- YouTube 検索 -----------------------------------------------------------

export const YOUTUBE_SEARCH_DAILY_LIMIT = 10;

/** 検索結果のキャッシュ（24時間） */
export const YOUTUBE_SEARCH_CACHE_SEC = 24 * 60 * 60;

export const youtubeSearchQuerySchema = z.object({
  q: text(1, 100),
  tab: z.enum(['0', '1']).default('1'),
});

// ---- エラー -----------------------------------------------------------------

export const ERROR_CODES = [
  'unauthorized',
  'not_found',
  'conflict',
  'limit_reached',
  'validation',
  'youtube_unavailable',
  'service_unavailable',
  'internal',
] as const;
export type ErrorCode = (typeof ERROR_CODES)[number];

export const apiErrorSchema = z.object({
  error: z.object({ code: z.enum(ERROR_CODES), message: z.string() }),
});
export type ApiError = z.infer<typeof apiErrorSchema>;

// ---- 設定（#72） ----

/** 端末の設定（localStorage のキーと値）をそのまま持つ。値の中身は Web が検証する */
export const SETTINGS_LIMIT = 40;
export const settingsSchema = z
  .record(
    z
      .string()
      .max(64)
      .regex(/^tabtube\.[a-z0-9.]+$/),
    z.string().max(500),
  )
  .refine((settings) => Object.keys(settings).length <= SETTINGS_LIMIT, '設定が多すぎます');
export const putSettingsSchema = z.object({ settings: settingsSchema });
export type Settings = z.infer<typeof settingsSchema>;

// ---- チャンネルからの取り込み（管理者） ----

/** YouTube のチャンネルID（UC で始まる24文字） */
export const channelIdSchema = z
  .string()
  .regex(/^UC[A-Za-z0-9_-]{22}$/, 'チャンネルIDが正しくありません');

/** タイトルの「A / B」と「A - B」の順番。チャンネルごとに決まっている */
export const SLASH_ORDERS = ['song-artist', 'artist-song'] as const;
export const slashOrderSchema = z.enum(SLASH_ORDERS);

const channelSettings = {
  slashOrder: slashOrderSchema,
  /** タイトルに楽器がないときに使う楽器（空ならタイトルにないものは要確認に回す） */
  defaultInstruments: z
    .array(instrumentSchema)
    .max(INSTRUMENTS.length)
    .refine((list) => new Set(list).size === list.length, '楽器が重複しています'),
  /** タイトルに【TAB】などがある動画だけを取り込む */
  tabOnly: z.boolean(),
};

export const addChannelSchema = z.object({
  /** @ハンドル、チャンネルの URL、チャンネルID のどれか */
  channel: text(1, 200),
  slashOrder: channelSettings.slashOrder.default('song-artist'),
  defaultInstruments: channelSettings.defaultInstruments.default([]),
  tabOnly: channelSettings.tabOnly.default(true),
});
export type AddChannelInput = z.infer<typeof addChannelSchema>;

export const updateChannelSchema = z
  .object({ ...channelSettings, enabled: z.boolean() })
  .partial()
  .refine((v) => Object.keys(v).length > 0, '変更する項目がありません');
export type UpdateChannelInput = z.infer<typeof updateChannelSchema>;
