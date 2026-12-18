# 旧構成の取り込みスクリプト

YouTube Data API でチャンネルの全動画を取得し、タイトルを解析して `videos` テーブルに一括登録する対話式スクリプトです。
旧アプリ（`client/`）のデータ用で、新構成（DynamoDB）への移行が終わったら削除します。

| ファイル | 対応するタイトル形式 | 接続先 |
| --- | --- | --- |
| `import_videos.js` | `【TAB譜】曲名/アーティスト名【楽器】` | `LOCAL_DATABASE_URL`（ローカルの Postgres） |
| `import_videos_flex.js` | `曲名/アーティスト`、`アーティスト「曲名」` | `DATABASE_URL`（Neon） |
| `import_videos_flex_rev.js` | `アーティスト/曲名`、`アーティスト - 曲名` | `DATABASE_URL`（Neon） |

## 使い方

```bash
cd scripts/legacy
npm install
cp .env.example .env   # 値を入れる（.env はコミットしない）
node --env-file=.env import_videos_flex.js
```
