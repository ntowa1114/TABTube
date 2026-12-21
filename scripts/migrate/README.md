# scripts/migrate

旧アプリ（Neon の `public.videos`）の動画を、新しい DynamoDB に移すスクリプト（移行計画 P4）。

> 移行は完了し、Neon は 2026-12 に削除した。もう実行できない。タイトルの解析と名前の正規化の記録として残している。

## 準備

- `scripts/migrate/.env` に `NEON_DATABASE_URL=...`（`.env.example` を参照。gitignore 済み）
- YouTube の API キーは SSM の `/tabtube/dev/youtube-api-key` から読む（`AWS_PROFILE=tabtube`）。`YOUTUBE_API_KEY` があればそちらを使う

## 流れ

```bash
# 1. お試し実行：Neon と YouTube を読み、out/ に結果を出す（DynamoDB には書かない。YouTube は約56ユニット）
AWS_PROFILE=tabtube pnpm --filter @tabtube/migrate migrate --dry-run

# 2. out/ の CSV を確認して、判断の列を書き込む（下の表）→ もう一度 --dry-run

# 3. 書き込む（直前の --dry-run の out/migration.json を使う）
AWS_PROFILE=tabtube pnpm --filter @tabtube/migrate migrate --apply --stage dev
```

## out/ のファイル

`out/` は Neon のデータを含むので gitignore している。CSV は BOM 付き UTF-8（Excel でも開ける）。

| ファイル | 内容 | 書き込む列 |
| --- | --- | --- |
| `artist-name-fixes.csv` | アーティスト名の付け足し（「ベース弾いてみた」「(Guitar cover)」など）を取る案。`Gt1` などのパートは曲名の後ろへ移す | `fixedName`：空なら案のとおり。直さないなら元の名前、別の名前ならその名前 |
| `swap-candidates.csv` | 曲名とアーティスト名が逆になっている動画の案。`basis=channel` は決めきれずチャンネルの多数派に合わせたもの（**先頭に並ぶ。ここを中心に確認**） | `swap`：空なら案（`suggested`）のとおり。`yes` / `no` で上書き |
| `artist-merge-candidates.csv` | 正規化しても違うが、似ているアーティスト名の組 | `merge`：`yes` ならまとめる（動画の多い方に）。空はまとめない |
| `title-conflicts.csv` | 同じ動画で行ごとに曲名・アーティストが違うもの（最も新しい行を使った） | なし（確認だけ） |
| `unavailable.csv` | YouTube で見られない動画（`unavailable` で移す） | なし |
| `artists.csv` | 移行後のアーティストの一覧 | なし |
| `migration.json` | `--apply` が使うデータ | — |

再実行しても、書き込んだ判断の列は引き継ぐ。

## 変換の規則（10-migration-plan.md P4-1 に追加したものを含む）

1. アーティスト名の付け足しを取る（追加）
2. `youtube_id` でまとめる。曲名・アーティスト名は最も新しい行、登録日時は最も古い行
3. 曲名とアーティスト名の入れ替え（追加）：組み合わせの相手（曲名側・アーティスト名側に一緒に出てくる名前）の数が多い方をアーティストとみなす。同じ数なら、同じチャンネルで多かった向きに合わせる
4. 楽器：`ギター`・`Guitar` → `guitar`、`ベース`・`Bass` → `bass`、それ以外は `other`
5. アーティスト：`normalize()` して同じものを1人に。表記は使われている数が多いもの。似ている名前は CSV で判断。アーティスト ID は名前から決めるので、何度実行しても同じ
6. `videos.list` で取り直し、見られない動画は `unavailable`
7. `createdBy = 'migration'`（「登録した動画」の一覧には出さない）

## 書き込み

- テーブルの書き込み容量（5 WCU）に合わせて、1秒5件ずつ書く（`--wcu` で変えられる）。約8,000件で30分ほど
- 何度実行しても同じ結果になる（上書き）。ただし、新アプリで登録された動画（`createdBy` が `migration` 以外）は上書きしない。お気に入り数（`STATS`）はすでにあれば残す
- 名前の索引が、移行しないアーティストを指していたら止まる
