import { z } from 'zod';
import { instrumentSchema, isoDateTimeSchema, ulidSchema, youtubeIdSchema } from './schemas';

/** CloudFront から配信するライブラリ検索用のカタログ（decide_docs/11-backend-spec.md §4） */
export const catalogSchema = z.object({
  v: z.literal(1),
  generatedAt: isoDateTimeSchema,
  artists: z.array(
    z.object({
      id: ulidSchema,
      name: z.string(),
      kana: z.string().optional(),
      aliases: z.array(z.string()).optional(),
      /** 名前・読み・別名を正規化してつないだ検索用文字列 */
      norm: z.string(),
    }),
  ),
  videos: z.array(
    z.object({
      /** youtubeId */
      id: youtubeIdSchema,
      /** 曲名 */
      t: z.string(),
      /** artistId */
      a: ulidSchema,
      /** 楽器 */
      i: z.array(instrumentSchema),
      /** お気に入り数 */
      f: z.number().int().min(0),
      /** 動画の長さ（秒） */
      d: z.number().min(0).optional(),
      /** 登録日時 */
      c: isoDateTimeSchema,
      /** 曲名とアーティストの正規化済み検索文字列 */
      n: z.string(),
    }),
  ),
});
export type Catalog = z.infer<typeof catalogSchema>;
export type CatalogVideo = Catalog['videos'][number];
export type CatalogArtist = Catalog['artists'][number];

export const catalogManifestSchema = z.object({
  url: z.string().startsWith('/catalog/'),
  count: z.number().int().min(0),
  generatedAt: isoDateTimeSchema,
});
export type CatalogManifest = z.infer<typeof catalogManifestSchema>;
