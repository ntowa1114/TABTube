# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Language
- ユーザーへの回答、コードの解説、修正内容の説明はすべて日本語で行うこと。
- 日本語で親しみやすく、かつプロフェッショナルなトーンで回答すること。

## Project

TABTube — YouTube上のギター/ベースTAB譜動画を検索・再生・管理するアプリ。本番: https://tab-tube.vercel.app/ （Vercel）

**旧アプリ `client/` は 2026-12-19 に停止し、終了のお知らせだけを残している。新アプリは `apps/` にある。この下の `client/` の説明は停止前の記録。** クライアントは同一オリジンの `/api/*` Route Handler を叩く。旧構成の Express（`server/`）は削除し、取り込みスクリプトだけ `scripts/legacy/` に移した。

## Commands

すべて `client/` で実行:
```bash
npm run dev     # http://localhost:3000
npm run build
npm run lint    # ESLint 9 (eslint-config-next)
```
新構成（`apps/`・`packages/`・`infra/`）は pnpm ワークスペース（Node 22、`corepack enable` で pnpm を使う）。ルートで実行:
```bash
pnpm install
pnpm lint          # ESLint（client/ と scripts/legacy/ は対象外）
pnpm format:check  # Prettier
pnpm typecheck     # 各パッケージの tsc --noEmit
pnpm test          # 各パッケージの Vitest
pnpm --filter @tabtube/web dev   # 新しい Web（localhost:3000）。/api と /catalog は dev 環境へ転送
pnpm --filter @tabtube/admin dev # 管理画面。ログインは Web と共用なので、Web でログインしたあと止めて、同じポートで起動する
pnpm --filter @tabtube/e2e build:web && pnpm --filter @tabtube/e2e flows # ブラウザでの通し確認（API と YouTube は偽物）
SMOKE_BASE_URL=https://… pnpm --filter @tabtube/e2e smoke # 実際の環境を、未ログインで読むだけの確認
```
`client/` は npm のままでワークスペースに含めない。TypeScript は typescript-eslint の対応範囲に合わせて 6.0 系に固定している。

必要な環境変数（`client/.env.local`、gitignore済み）: `DATABASE_URL`（Neon）, `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`

## Next.js version caveat

`client/AGENTS.md`（`client/CLAUDE.md` から参照）より: Next.js 16 は学習データと API・規約が異なる可能性がある。コードを書く前に `client/node_modules/next/dist/docs/` の該当ガイドを読み、非推奨の警告に従うこと。例: Route Handler の `params` は `Promise` で `await params` が必要。

## Architecture

**データベースが2つに分かれている** のが最大のポイント:

| データ | 保存先 | アクセス方法 |
| --- | --- | --- |
| `videos`（動画メタデータ） | Neon (PostgreSQL) | `client/app/api/videos/route.ts` で `pg` Pool を直接使用（`DATABASE_URL`） |
| `favorites`, `playlists`, `playlist_videos` | Supabase | `@/lib/supabase/server` の `createClient()` 経由。RLSで本人のデータのみに制限 |

- 2つのDB間に外部キーはない。`favorites` は `youtube_id` 単位、`playlist_videos` は `title`/`artist_name`/`instrument` を複製して保持している。
- `videos` は1本の動画がギター・ベース両対応なら **同じ `youtube_id` で2行** 持つ。`instrument` の値は `"ギター"` / `"ベース"`。
- `playlist_videos` は `order_index` で順序を管理。並び替えは `PATCH /api/playlist_videos/[id]`（`{direction: 'up'|'down'}`）で隣と入れ替え。`(playlist_id, youtube_id)` の重複は Postgres の `23505` を 409 に変換。

**認証**: Supabase Auth（Google OAuth）+ `@supabase/ssr`
- `client/middleware.ts` が全リクエストで `auth.getUser()` を呼びセッションCookieをリフレッシュ
- `client/app/auth/callback/route.ts` で code をセッションに交換
- クライアント側は `components/AuthProvider.tsx` の `useAuth()` でユーザー状態を参照。未ログイン時にお気に入り/プレイリスト操作をすると `LoginModal` を出す
- Supabase を使う Route Handler は冒頭で `getUser()` → 未ログインなら 401、というパターンで統一

**画面**（すべて `"use client"`、データ取得は `fetch('/api/...')`）
- `app/page.tsx`: ホーム。全動画を一括取得し、並び替え・表示件数（ページング）はクライアント側。検索は `/api/videos?search=&type=title|artist&instrument=`。動画登録フォームとYouTube URL→ID抽出 (`extractYoutubeId`) もここ
- `app/video/[id]/page.jsx`: プレイヤー（唯一の JS ファイル）。react-player ではなく YouTube IFrame API (`window.YT.Player`) を直接使用し、再生速度変更などを行う
- `app/mypage/page.tsx`, `app/playlist/[id]/page.tsx`: お気に入り・プレイリスト管理

パスエイリアス `@/*` → `client/*`。

## Import scripts (`scripts/legacy/`)

YouTube Data API でチャンネルの全動画を取得し、タイトルを解析して `videos` に一括登録する対話式スクリプト（`YOUTUBE_API_KEY` が必要）。
- `import_videos.js`: `【TAB譜】曲名/アーティスト名【楽器】` 形式専用。**ローカルDBに接続**（`LOCAL_DATABASE_URL`）
- `import_videos_flex.js`: 複数のタイトル形式に対応（`曲名/アーティスト`、`アーティスト「曲名」`）。`DATABASE_URL` に接続
- `import_videos_flex_rev.js`: flex の「アーティスト/曲名」「アーティスト - 曲名」順版

## Planned redesign

AWS サーバーレス（CloudFront＋S3＋API Gateway＋Lambda＋DynamoDB＋Cognito）への移行と、UI の全面刷新を進めている。

- **実装の仕様は `decide_docs/`**。UI・API・インフラを実装するときは、まず `decide_docs/README.md` を読む。進め方（フェーズとPR）は `decide_docs/10-migration-plan.md`、決定事項は `decide_docs/90-open-decisions.md`
- **設計判断の理由は `docs/adr/`**。判断を変えるときは新しい ADR を追加する
- 背景資料（刷新設計書・UI仕様書）はリポジトリの外にある。`decide_docs/` と食い違うときは `decide_docs/` を優先する
- 新アプリは `apps/` 以下に新しく作り、`client/` は切り替えまでそのまま動かす
