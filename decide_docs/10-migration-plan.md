# 10 基盤改善・移行計画

現行（Vercel＋Neon＋Supabase）から、刷新設計書の構成（AWSサーバーレス）へ移るための作業計画。
**何を作るか**は [11-backend-spec.md](11-backend-spec.md)（基盤）と [01〜07](README.md)（UI）、**この文書はどの順で、どう確かめながら進めるか**を書く。

作業ルール（`../CLAUDE.md`）：フェーズ内の各項目を1つのブランチ・1つのPRにする。ブランチ名は表の「ブランチ」の列のとおり。PRは小さく保ち、各PRの「完了条件」を満たしてからマージする。

## 1. 現状の調査結果（2026-12-17、`main` = `65dfbcf`）

| # | 区分 | 見つかったこと | 対応するPR |
| --- | --- | --- | --- |
| C-01 | リポジトリ | ルートの `node_modules/`（2,927ファイル）と `server/node_modules/`（2,579ファイル）がコミットされている | P0-1 |
| C-02 | セキュリティ | `server/scripts/import_videos.js` にローカルDBのパスワードが直書きされ、履歴に残っている | P0-1（パスワード変更はユーザー作業） |
| C-03 | リポジトリ | `server/env.local` がコミットされている（中身は空） | P0-1 |
| C-04 | リポジトリ | `server/`（Express）は使われていない。`@anthropic-ai/sdk` など不要な依存もある。現役は `server/scripts/` の取り込みスクリプトだけ | P0-1 |
| C-05 | 設定 | `client/next.config.ts` に `export default` と `module.exports` が混在している | P0-2 |
| C-06 | 設定 | PostCSS の設定が2つ（`postcss.config.js` と `.mjs`）、Tailwind v4 では不要な `tailwind.config.js` がある | P0-2 |
| C-07 | 設定 | `client/tsconfig.json` が存在しないファイル（`app/auth/callback/route.js`、`app/login/page.jsx`）を含めている | P0-2 |
| C-08 | 依存 | `react-player` が依存にあるが、プレイヤーは IFrame API を直接使っている | 新アプリでは入れない |
| C-09 | 品質 | テスト・CI なし。API に入力検証なし。`POST /api/videos` は認証なしで誰でも登録できる | P1, P3 |
| C-10 | データ | 楽器の値が「ギター／ベース」（取り込みスクリプト）と「Guitar／Bass」（登録フォーム）で混在。1動画が楽器ごとに複数行 | P4（移行時に正規化） |
| C-11 | 品質 | `GET /api/favorites` がデータを `console.log` している。プレイリストの並べ替えが2回の更新で、途中失敗すると順番が壊れる | 旧アプリは直さない（新APIで解消） |
| C-12 | 設定 | `layout.tsx` が `lang="en"`、フォントが Geist（日本語なし） | 新アプリで解消 |
| C-13 | 環境 | ローカルに `pnpm`・`aws`（AWS CLI）・`gh`（GitHub CLI）が入っていない。`gh` がないとPRを作れない | P0-0 |
| C-14 | 文書 | `docs/` と `decide_docs/` がリポジトリの外にあり、変更履歴が残らない | P0-3（D-03：`decide_docs/` だけ入れる） |

## 2. 進め方の方針

- **旧アプリ（`client/`）はそのまま動かし続ける**。新アプリは `apps/web` に新しく作る（UIを全面的に作り直すので、移動して改修するより早く、Vercel の設定も変えずに済む）。`pnpm-workspace.yaml` には `client` を含めない
- **dev 環境で全部動かしてから prod を作る**。prod は切り替えの直前に作る
- **データは動画だけ移す**（お気に入り・プレイリストは移さない）
- **各フェーズの終わりに動くものを残す**。途中で止まっても、旧アプリは影響を受けない

## 3. フェーズと PR

### P0 準備（AWSに触る前）

| PR | ブランチ | 作業 | 完了条件 |
| --- | --- | --- | --- |
| P0-0 | — | （ユーザー作業）`gh`・`pnpm`（`corepack enable`）・AWS CLI v2 を入れ、`gh auth login` する | `gh auth status`、`pnpm -v`、`aws --version` が通る |
| P0-1 | `chore/cleanup-repo` | `node_modules/`・`server/node_modules/`・`server/env.local` を追跡から外す（`git rm -r --cached`）。ルートに `.gitignore`（`node_modules/`、`.env*`、`!.env.example`、`.next/`、`out/`、`cdk.out/`）。`server/` を削除し、取り込みスクリプトは `scripts/legacy/` に移す（パスワードは環境変数 `LOCAL_DATABASE_URL` に置き換え） | `git ls-files | grep node_modules` が空。旧アプリの Vercel のビルドが通る |
| P0-2 | `fix/client-config` | C-05〜C-07 を直す（旧アプリが今後も切り替えまで動くための最小限） | `client/` で `npm run build` と `npm run lint` が通る |
| P0-3 | `docs/add-decide-docs` | `decide_docs/` をリポジトリ直下の `decide_docs/` に移す（`../docs/` はリポジトリの外に残す：D-03）。`../docs/` への参照は「リポジトリ外の設計書（背景資料）」と書き換え、リンクにしない。`docs/adr/` を作り、刷新設計書の判断理由のうち必要なもの（「AWSサーバーレスへの移行」「DynamoDB シングルテーブル」「静的書き出し」）をADRとして書き起こす。ルートの `CLAUDE.md` と `TABTube/CLAUDE.md` の参照先を更新 | リポジトリだけを見て、仕様と設計理由がわかる |

ユーザー作業（P0と並行）：ローカルDBのパスワードを変更する。必要なら履歴からも消す（[90](90-open-decisions.md) D-02）。

### P1 モノレポと共通パッケージ

| PR | ブランチ | 作業 | 完了条件 |
| --- | --- | --- | --- |
| P1-1 | `chore/monorepo` | `pnpm-workspace.yaml`（`apps/*`、`packages/*`、`infra`、`scripts/*`）、ルート `package.json`、`tsconfig.base.json`、ESLint・Prettier、`.nvmrc`（22）、`.editorconfig` | `pnpm install`、`pnpm lint`、`pnpm typecheck` が空のワークスペースで通る |
| P1-2 | `feat/shared-package` | `packages/shared`：`Instrument` 型、zod スキーマ（[11 §5](11-backend-spec.md#5-apiapiv1hono)）、`normalize()`、`parseTitle()`（既存の3スクリプトの規則を統合）、`formatTime()`/`parseTime()`、`extractYoutubeId()`。Vitest のテスト | テストが通る。parseTitle は既存スクリプトが扱う全形式のテストケースを持つ |
| P1-3 | `ci/github-actions` | PR で lint・typecheck・test を回すワークフロー | PR にチェックが付く |

### P2 AWS基盤（dev）

事前のユーザー作業：AWSアカウント（無料プランのプロジェクト形式。Builder ID の MFA）、`aws login --profile tabtube`（D-05）。Google Cloud で OAuth クライアント（Web）と YouTube Data API キーを作る（[90](90-open-decisions.md) D-05〜D-07）。

| PR | ブランチ | 作業 | 完了条件 |
| --- | --- | --- | --- |
| P2-1 | `infra/bootstrap` | `infra/` に CDK アプリ。`cdk bootstrap`。`AccountStack`（OIDC とデプロイ用ロール、Budgets $5/$10）、`OpsStack`（SNS メール） | ローカルから `cdk deploy` できる。予算アラートの確認メールが届く |
| P2-2 | `infra/data-auth` | `DataStack`、`AuthStack`（Google IdP、属性マッピング、`admin` グループ）。SSM にシークレットを登録する手順を README に | dev の Cognito のマネージドログインで Google ログインできる |
| P2-3 | `infra/api-skeleton` | `apps/api`（Hono、`GET /api/v1/health` と `GET /me` だけ）、`ApiStack` | dev の API に JWT 付きで `GET /me` が返る、JWT なしは 401 |
| P2-4 | `infra/web-hosting` | `WebStack`（S3、CloudFront、Functions、ヘッダー、`/api/*` の振り分け）。`apps/web` は「Hello」と `/home` だけの静的書き出し | dev の CloudFront で `/` と `/home` が開け、`/api/v1/health` が同じドメインで返る。CSP 違反がない |
| P2-5 | `ci/deploy-dev` | main へのマージで dev に自動デプロイ（OIDC） | マージで dev が更新される |

### P3 API の実装（dev）

| PR | ブランチ | 作業 | 完了条件 |
| --- | --- | --- | --- |
| P3-1 | `feat/api-library` | 動画・アーティストの登録／編集／楽器追加（`POST /videos` など）、`GET /youtube/videos/{id}`、SSM からのキー読み込み | テストで、未ログインの登録が401、重複が409、登録不可の動画が422 |
| P3-2 | `feat/catalog-job` | `JobsStack` のカタログ生成。`/catalog/manifest.json` の配信 | 動画を登録すると1分以内にカタログに載る |
| P3-3 | `feat/api-user-data` | お気に入り、再生履歴（取り込み含む）、区間 | 他人の `sub` のデータに触れないテストが通る |
| P3-4 | `feat/api-playlists` | プレイリスト（作成、曲の追加・並べ替え・楽器、公開状態、共有の取得、コピー） | 非公開のリストを他人・未ログインが取ると404。上限で409 |
| P3-5 | `feat/api-youtube-search` | YouTube 検索プロキシ、24時間キャッシュ、1人1日10回、残り回数 | 同じ検索語の2回目はクォータを消費しない |
| P3-6 | `feat/api-reports-admin` | 通報、管理API、SNS 通知、アカウント削除 | 管理者以外は `/admin/*` で404。アカウント削除で本人の項目が全部消える |
| P3-7 | `feat/refresh-job` | YouTube 再取得ジョブ | dev で手動実行し、`unavailable` の判定と更新が確認できる |

### P4 動画データの移行（dev で練習 → prod で本番）

| PR | ブランチ | 作業 | 完了条件 |
| --- | --- | --- | --- |
| P4-1 | `feat/migrate-videos` | `scripts/migrate`：Neon の `videos` を読み、下の規則で変換し、`--dry-run`（JSONとCSVを出すだけ）と `--apply --stage dev|prod` を持つ | dry-run の結果をユーザーが確認できる |

変換の規則：

1. `youtube_id` でまとめる。曲名・アーティスト名は、まとめた中で最も新しい行の値を使う（行ごとに違ったら CSV に出して確認）
2. 楽器：`ギター`・`Guitar`・`guitar` → `guitar`、`ベース`・`Bass`・`bass` → `bass`、それ以外は `other` として CSV に出す
3. アーティスト：`normalize()` した名前が同じものを1人にまとめる。似ている名前（正規化後の編集距離が2以下、英字とカナの表記違いなど）は `artist-merge-candidates.csv` に出し、ユーザーが「まとめる／まとめない」を書き込んでから再実行する。読み（kana）は空で作る（[90](90-open-decisions.md) D-10）
4. `videos.list` で全動画を取り直し、ytTitle・ytChannel・ytDurationSec を入れる。見られない動画は `status = 'unavailable'`
5. `createdBy = 'migration'`、`createdAt` は元の値を使う
6. 書き込みは `BatchWriteItem`（25件ずつ、未処理分は再試行）。何度実行しても同じ結果になるようにする（既存は上書き）
7. 結果の件数（元の行数、まとめた後の動画数、アーティスト数、unavailable の数）を出力する
8. （追加：旧データの崩れ）アーティスト名に付いた「ベース弾いてみた」「(Guitar cover)」などを取る。`Gt1` などのパートは曲名の後ろへ移す。曲名とアーティスト名が逆の動画（『曲 - アーティスト』の形を逆に取り込んだもの）は、組み合わせの相手の数で判定して入れ替える。どちらも案を CSV に出し、ユーザーが確認してから反映する。詳しくは `scripts/migrate/README.md`

### P5 新しいフロント（dev）

UI の仕様は [README](README.md) の 01〜07。

| PR | ブランチ | 作業 |
| --- | --- | --- |
| P5-1 | `feat/web-foundation` | トークン（`globals.css`）、フォント、テーマ切り替え、`AppShell`（ヘッダー・サイドバー・タブバー）、ルーティング、TanStack Query、API クライアント、Amplify 認証、`useRequireAuth`、M-08・M-10 |
| P5-2 | `feat/web-ui-kit` | 03 の共通部品 |
| P5-3 | `feat/web-library` | カタログ取得・端末内検索、S-00・S-01・S-02（ライブラリ部分）・S-03 |
| P5-4 | `feat/web-player` | `useYouTubePlayer`・`useAbLoop`・S-04（PC → スマホ）・ショートカット・M-09・練習中バー・`PlayerHost` |
| P5-5 | `feat/web-register` | YouTube 検索・URL 登録・M-01・M-02・M-03 |
| P5-6 | `feat/web-me` | S-05・S-06・S-07・M-04・M-05・M-06・M-07、未ログイン履歴の取り込み |
| P5-7 | `feat/admin-app` | `apps/admin`（S-08）、別パスへの配置 |
| P5-8 | `feat/web-static-pages` | S-09・S-10・S-11、紹介動画の差し込み |
| P5-9 | `test/e2e` | Playwright（主要フロー）、CI に dev へのスモークテストを追加 |

各PRの完了条件：該当画面が dev で PC・スマホ・ライト・ダークで崩れず、[05 §7](05-player.md#7-youtube規約のチェックリスト実装後に確認) と 01 のアクセシビリティの項目を満たす。

### P6 公開と切り替え

| PR / 作業 | ブランチ | 内容 |
| --- | --- | --- |
| P6-1 | `infra/prod` | prod スタックを作成。prod 用の Google OAuth のコールバックURLを追加 |
| P6-2 | — | （本番データ移行）P4 のスクリプトを `--apply --stage prod` で実行。件数を確認 |
| P6-3 | `ci/deploy-prod` | main → dev → スモーク → 承認 → prod のパイプラインを有効化 |
| P6-4 | `chore/legacy-notice` | 旧アプリ（`client/`）を「新しいURLに移りました」の案内ページだけにする（お気に入り・プレイリストは移行しないことを明記）。Vercel に反映 |
| P6-5 | — | （ユーザー作業）独自ドメイン：Route 53 で取得 → ACM（us-east-1）→ CloudFront に追加 → Cognito と Google OAuth のコールバックURLを追加（ポートフォリオで見せる前） |

### P7 後片付け（切り替えから1か月後）

| PR / 作業 | ブランチ | 内容 |
| --- | --- | --- |
| P7-1 | — | （ユーザー作業）Neon のダンプを保管し、Neon・Supabase・Vercel を停止 |
| P7-2 | `chore/remove-legacy` | `client/`・`scripts/legacy/` を削除。README を新構成に書き直す。`TABTube/CLAUDE.md` を新構成に更新 |

### P8 以降

練習機能のフェーズ2（プリロール、カウントイン、段階的テンポアップ、チューナー、メトロノーム、フットペダル）を、プレイヤーに追加していく。段階的テンポアップは区間パネルの下端の欄（[05 §2-9](05-player.md#2-9-区間パネルの下端段階的テンポアップ)）、一時的に使うもの（プリロールなど）は「ツール」タブ（[05 §2-10](05-player.md#2-10-ツールタブ)、A-21）に置く。カウントインは一度外した（#46）。

## 4. 切り替えの判断基準と戻し方

**prod に切り替えてよい条件**

- [ ] P5 のすべての画面が dev で動き、E2E が通る
- [ ] 移行後の動画数が、Neon の `youtube_id` の種類数と一致する（`unavailable` を含む）
- [ ] 未ログインで検索・再生・A-B ループができ、保存しようとすると M-10 が出る
- [ ] Budgets とアラームの通知が届くことを確認した
- [ ] プライバシーポリシー・利用規約の本文が入っている

**戻し方**：旧アプリ（Vercel）は P6-4 まで元のまま動いている。prod で問題があれば、P6-4 の案内ページを出さずに旧URLを使い続け、新URLは非公開に戻す（CloudFront を無効化）。P6-4 の後なら、案内ページのコミットを revert すれば旧アプリに戻る。

## 5. ユーザーにお願いする作業の一覧

| いつ | 作業 |
| --- | --- |
| P0 | `gh`・`pnpm`・AWS CLI のインストールと `gh auth login`。ローカルDBのパスワード変更 |
| P2 の前 | AWSアカウント（有料プラン、MFA、IAM Identity Center）。Google Cloud で OAuth クライアントと YouTube API キー。SSM への登録（コマンドは用意する） |
| P4 | `artist-merge-candidates.csv` の確認。Neon の接続文字列をローカルの `.env` に |
| P5-8 の前 | 紹介動画のアップロードと動画ID。利用規約・プライバシーポリシーの本文（下書きは用意できる） |
| P6 | 本番移行の実行の立ち会い。独自ドメインの取得 |
| P7 | 旧環境の停止 |
