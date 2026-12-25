# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Language
- ユーザーへの回答、コードの解説、修正内容の説明はすべて日本語で行うこと。
- 日本語で親しみやすく、かつプロフェッショナルなトーンで回答すること。

## Writing

README・`docs/`・`decide_docs/`・PR の説明などは次の決まりで書く。読む人の負担を減らすため。

- 読点（「、」）は1文に2つまで。3つ以上になるときは文を分けるか、並列の区切りを「・」にする
- 文頭の接続詞（「また」「さらに」「したがって」など）はなるべく使わない
- 助詞（「〜は」「〜が」「〜を」）の直後に読点を打たない
- 意味や主語を読み違えそうなときは例外として読点を打ってよい

README 以外の既存の文書は内容を直すときに合わせて直す。

## Project

TABTube — YouTube上のギター/ベースTAB譜動画を検索・再生し、区間ループなどで練習するアプリ。AWS サーバーレス（CloudFront＋S3＋API Gateway＋Lambda＋DynamoDB＋Cognito）で動いている。検索結果に出すのは本番の独自ドメイン（tab-tube.com）だけ（`decide_docs/90-open-decisions.md` の A-18）。

旧アプリ（Next.js＋Neon＋Supabase、Vercel）は 2026-12-19 に停止し、コードもリポジトリから削除した（A-19）。必要なら git の履歴を見る。

| 場所 | 内容 |
| --- | --- |
| `apps/web` | 利用者向けの Web（Next.js の静的書き出し、Tailwind v4、TanStack Query） |
| `apps/admin` | 管理画面（URL は公開しない。リポジトリ・PR・issue に書かない） |
| `apps/api` | API と定期処理（カタログの書き出し、YouTube の情報の更新、チャンネルからの動画の取り込み）の Lambda |
| `apps/e2e` | Playwright。`flows`（API と YouTube は偽物）と `smoke`（実際の環境を読むだけ） |
| `packages/shared` | 型・zod のスキーマ・タイトルの解析など、Web と API で共有するもの |
| `infra` | AWS CDK。環境は dev と prod |
| `scripts/migrate` | 旧データの移行スクリプト（完了済み。記録として残している） |

## Commands

pnpm ワークスペース（Node 22、`corepack enable` で pnpm を使う）。ルートで実行:
```bash
pnpm install
pnpm lint          # ESLint
pnpm format:check  # Prettier（decide_docs と docs は対象外。手で整形しない）
pnpm typecheck     # 各パッケージの tsc --noEmit
pnpm test          # 各パッケージの Vitest（DynamoDB を使う API のテストは CI で動く）
pnpm --filter @tabtube/web dev   # 新しい Web（localhost:3000）。/api と /catalog は dev 環境へ転送
pnpm --filter @tabtube/admin dev # 管理画面。ログインは Web と共用なので、Web でログインしたあと止めて、同じポートで起動する
pnpm --filter @tabtube/e2e build:web && pnpm --filter @tabtube/e2e flows # ブラウザでの通し確認（API と YouTube は偽物）
SMOKE_BASE_URL=https://… pnpm --filter @tabtube/e2e smoke # 実際の環境を、未ログインで読むだけの確認
```
TypeScript は typescript-eslint の対応範囲に合わせて 6.0 系に固定している。

## Deploy

- main に push すると `deploy.yml` が dev に配置し、動作確認（smoke）のあと、prod は GitHub Environment `prod` の承認を待つ。承認はユーザーが行う
- 秘密の値（Google のクライアントシークレット、YouTube の API キーなど）は SSM と GitHub の secrets にだけ置く

## Specs

- **実装の仕様は `decide_docs/`**。UI・API・インフラを実装するときは、まず `decide_docs/README.md` を読む。進め方は `decide_docs/10-migration-plan.md`、決定事項は `decide_docs/90-open-decisions.md`
- **設計判断の理由は `docs/adr/`**。判断を変えるときは新しい ADR を追加する
- 背景資料（刷新設計書・UI仕様書）はリポジトリの外にある。`decide_docs/` と食い違うときは `decide_docs/` を優先する
- **YouTube の規約**：埋め込みプレイヤーの上に何も重ねない。自動再生しない（連続再生の例外は A-17）。詳しくは `decide_docs/README.md`
