# @tabtube/shared

Web（`apps/web`）・API（`apps/api`）・移行スクリプト（`scripts/migrate`）で共通に使うコードです。ビルドはせず、TypeScript のソースをそのまま読み込みます。

| ファイル | 中身 |
| --- | --- |
| `src/instruments.ts` | 楽器の値（`guitar` など5種）、表示名、表示順、単語から楽器への変換（`toInstrument`） |
| `src/normalize.ts` | 検索用の正規化（`normalize`）と単語分け（`tokenize`） |
| `src/parseTitle.ts` | 動画タイトルから曲名・アーティスト・楽器を推定（旧取り込みスクリプト3本の規則を統合） |
| `src/time.ts` | `formatTime`（`1:23.4`、切り捨て）と `parseTime` |
| `src/youtube.ts` | `extractYoutubeId`、`thumbnailUrl` |
| `src/schemas.ts` | API の入力の zod スキーマ、上限値、エラーの形 |
| `src/catalog.ts` | カタログ JSON とマニフェストの zod スキーマ |

`parseTitle` の「A / B」はどちらが曲名かタイトルだけでは決まりません。既定は「曲名 / アーティスト」です。`isKnownArtist` を渡すと、既存のアーティストに一致した側をアーティストにします。

```bash
pnpm --filter @tabtube/shared test
pnpm --filter @tabtube/shared typecheck
```
