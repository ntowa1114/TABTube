# TABTube

**YouTube のギター・ベースの TAB 譜動画で、区間ループと段階的テンポアップを使って練習できる Web アプリ**

サービス URL：https://tab-tube.com（公開準備中）

<img width="1536" height="1024" alt="TABTubeサムネイル" src="https://github.com/user-attachments/assets/4bfe6ff0-8b8e-466e-84cd-f705d1062bd6" />

<!-- TODO: 実際に使っている様子の写真（手元と画面。顔は写さない） -->

- 弾けないフレーズを A-B ループで切り出し、**ループするたびに少しずつ速度を上げて**、目標のテンポまで練習できます
- 曲名・アーティスト・楽器で TAB 譜動画を探せます。ライブラリになければ、その場で YouTube から探して登録できます
- AWS のサーバーレス構成（TypeScript・CDK）で、「放置しても止まらない・月数ドル以内・一人で保守できる」を基準に作っています

> 開発の経緯（v1 からの作り直し）、苦労した点、AI と協働した開発の進め方は、[ポートフォリオ](https://ntowa1114.github.io/works/tabtube/) にまとめています。この README では、機能と技術仕様を説明します。

## 目次

- [説明動画](#説明動画)
- [主な機能](#主な機能)
- [技術仕様](#技術仕様)
  - [設計の前提](#設計の前提)
  - [アーキテクチャ](#アーキテクチャ)
  - [データモデル](#データモデル)
  - [主な仕組み](#主な仕組み)
  - [セキュリティ](#セキュリティ)
  - [品質と運用](#品質と運用)
  - [開発の進め方](#開発の進め方)
  - [リポジトリ構成とコマンド](#リポジトリ構成とコマンド)
  - [既知の限界と今後](#既知の限界と今後)

## 説明動画

<!-- TODO: ポートフォリオ用の短い版（1〜2分）。YouTube の限定公開にして、サムネ画像からリンクする -->

（準備中）

## 主な機能

### 1. 練習プレイヤー

#### 段階的テンポアップ

<!-- TODO: G2 テンポアップをオン → 2回ループするごとに 0.85 → 0.9 → 0.95× と上がる（区間パネルの「今の速度」が読めるように） -->

楽器は、遅いテンポから少しずつ速くしていくと、弾けなかったフレーズが弾けるようになります。A-B ループを決めた回数（1〜5回）くり返すたびに、速度を1段階ずつ上げ、目標の速度で止まります。今の速度と「あと何回で上がるか」を表示します。

#### A-B ループと区間の保存

<!-- TODO: G1 A点・B点を決める → ループ → 区間として保存（色分け） -->

A 点と B 点を決めてループします。名前とメモを付けて区間として保存でき（1動画50件まで）、保存した区間は色分けしてタイムラインに表示します。数字キーで呼び出せます。

#### 速度・プリロール・チューナー

<!-- TODO: G3 速度の選択肢を変える、チューナーを開く -->

- 速度の選択肢は 0.25〜2× の範囲で、0.05 刻みで自分で決められます（初期値は 0.25, 0.5, 0.75, 0.85, 0.9, 0.95, 1, 1.25, 1.5）
- ループの頭の少し前から再生するプリロール
- ブラウザのマイクを使うチューナー（音の高さは端末の中で求め、録音・送信はしません）
- キーボードショートカット（キーの位置で判定するので、日本語入力がオンでも効きます）

### 2. 曲を探す

<!-- TODO: G4 検索窓で曲を探し、楽器で絞り込む -->

検索窓は1つです。曲名とアーティスト名を、全角半角・カタカナとひらがなの違いを吸収して検索します。「ギター」「ベース」などの語は楽器の絞り込みとして扱います。アーティストごとのページもあります。

### 3. 動画を登録する

<!-- TODO: G5 ライブラリにない曲 → YouTube 検索 → 自動入力 → 登録 -->

ライブラリに見つからなければ、同じ検索窓から YouTube を検索し、選んだ動画をそのまま登録できます。TAB 譜動画によくあるタイトルの形式（`【TAB譜】曲名/アーティスト【ギター】` など）から、曲名・アーティスト・楽器を自動で入力します。登録は Google ログインが必要です。

### 4. プレイリストと連続再生

<!-- TODO: G6 プレイリストから連続再生 -->

ライブの曲目などをプレイリストにまとめ、順番に練習できます。連続再生は最初はオフで、オンにしても動画が画面に半分以上見えているときだけ次の曲へ進みます（YouTube の規約に合わせています）。リンクで共有したり、共有されたリストを自分用に複製したりできます。

### 5. その他

<!-- TODO: G7 スマホのプレイヤー（操作が動画の直下に残る） -->

- お気に入り、再生履歴（前回の位置から再開）、自分が登録した動画の一覧
- 設定は、ゲストのときはブラウザに、ログイン中はアカウントにも保存します
- ダークテーマ、スマホ対応（再生の操作は親指が届く動画の直下に残します）
- ログインしなくても、検索・再生・ループ・テンポアップは使えます

---

## 技術仕様

### 設計の前提

技術の選定は、次の3つの基準で行いました。

1. **放置しても止まらない**：旧構成（Vercel＋Neon＋Supabase）は、無料プランの自動停止でログインや保存が使えなくなることがありました
2. **個人開発の利用量で月数ドル以内**：常時課金のサービスを使わず、AWS の Always Free 枠の内側で動かします
3. **TypeScript だけで一人で保守できる**：フロント・API・インフラ・テストを同じ言語でそろえ、型を Web と API で共有します

それぞれの判断の詳細は [ADR](docs/adr/README.md) にあります。

### アーキテクチャ

<!-- TODO: docs/architecture.drawio から書き出した docs/architecture.drawio.svg に差し替える（そのあと下の Mermaid は消す） -->

```mermaid
flowchart LR
  user([ブラウザ])

  subgraph edge[CloudFront（WAF）]
    cf[配信の振り分け]
  end

  user --> cf
  cf -- "ページ" --> s3web[(S3<br/>Web)]
  cf -- "/catalog/*" --> s3cat[(S3<br/>カタログ JSON)]
  cf -- "/api/*" --> apigw[API Gateway<br/>HTTP API]
  apigw -- "JWT を検証" --> cognito[Cognito]
  user -- "Google でログイン" --> cognito
  apigw --> api[Lambda<br/>API（Hono）]
  api --> ddb[(DynamoDB<br/>シングルテーブル)]
  api --> yt[YouTube Data API]
  ssm[SSM Parameter Store] -. "API キー" .-> api

  ddb -- "Streams" --> catalog[Lambda<br/>カタログ生成]
  sched[EventBridge Scheduler] --> catalog
  sched --> refresh[Lambda<br/>YouTube 情報の再取得]
  catalog --> s3cat
  refresh --> ddb
  refresh --> yt
```

- ページと検索用のカタログは CloudFront から返るので、閲覧に Lambda の起動待ちは発生しません。Lambda が動くのは、主にログイン後の操作と YouTube の検索・登録です
- `/api/*` を同じドメインで API Gateway に振り分けるので、CORS の設定が要りません
- リージョンは東京（ap-northeast-1）。環境は dev と prod の2つで、どちらも CDK で作ります

| 役割 | 採用 | 比較した候補 | 決め手 |
| --- | --- | --- | --- |
| フロント | Next.js 16（静的書き出し）＋ S3 ＋ CloudFront | Amplify Hosting（SSR）、Vite ＋ React | 画面は SSR を使わないので、静的配信なら起動待ちがない（[ADR 0003](docs/adr/0003-static-export.md)） |
| API | API Gateway HTTP API ＋ Lambda（Node.js 22、arm64、Hono） | ECS Fargate、Lambda Function URL | 待機中に課金されない。JWT の検証を API Gateway に任せられる |
| DB | DynamoDB（シングルテーブル） | RDS for PostgreSQL、Aurora Serverless v2 | 常時稼働で停止がなく、無料枠に収まる。Aurora はゼロまで縮むと再開待ちが出る（[ADR 0002](docs/adr/0002-dynamodb-single-table.md)） |
| 検索 | カタログ JSON の配信 ＋ 端末側の検索 | OpenSearch Serverless | 数千件規模なら全件を配って手元で探すのが速く、無料 |
| 認証 | Cognito（Google ログイン） | Auth.js、Supabase Auth | 1万 MAU まで無料。API Gateway の JWT 認証とそのままつながる |
| 定期処理 | EventBridge Scheduler ＋ Lambda | GitHub Actions の cron | YouTube 情報の再取得を AWS の中で完結させる |
| IaC | AWS CDK（TypeScript） | Terraform、SAM | アプリと同じ言語で書け、型とテストが効く |
| CI/CD | GitHub Actions（OIDC） | CodePipeline | アクセスキーを保存せずにデプロイできる |

全体の判断は [ADR 0001](docs/adr/0001-aws-serverless.md) にあります。

#### CDK のスタック

| スタック | 中身 |
| --- | --- |
| `DataStack` | DynamoDB テーブル（PITR 有効、Streams）、カタログ用 S3 |
| `AuthStack` | Cognito ユーザープール、Google IdP、マネージドログイン（認可コード＋PKCE） |
| `ApiStack` | HTTP API、JWT オーソライザー、API の Lambda、スロットリング |
| `JobsStack` | カタログ生成と YouTube 情報の再取得の Lambda、スケジュール |
| `WebStack` | Web 用 S3（OAC）、CloudFront、CloudFront Functions、WAF、独自ドメイン |
| `OpsStack` | CloudWatch アラーム（Lambda のエラー、API の 5xx）、SNS の通知 |
| `AccountStack` | GitHub Actions 用の OIDC とデプロイ用ロール、AWS Budgets |

### データモデル

DynamoDB のテーブルは1つで、`PK`・`SK` の組み合わせで全データを持ちます。どの画面も1回の `Query` で必要なデータがそろうようにキーを決めています（GSI は1つ）。

| データ | PK | SK |
| --- | --- | --- |
| 動画 | `VIDEO#{youtubeId}` | `META` |
| 動画の集計（お気に入り数） | `VIDEO#{youtubeId}` | `STATS` |
| アーティスト | `ARTIST#{artistId}` | `META` |
| アーティスト名の索引 | `ARTISTNAME#{正規化した名前}` | `META` |
| お気に入り | `USER#{sub}` | `FAV#{youtubeId}` |
| 区間 | `USER#{sub}` | `LOOP#{youtubeId}#{loopId}` |
| 再生履歴 | `USER#{sub}` | `HIST#{youtubeId}` |
| 設定 | `USER#{sub}` | `SETTINGS` |
| プレイリスト（本人の一覧） | `USER#{sub}` | `PL#{playlistId}` |
| プレイリスト（本体・曲） | `PL#{playlistId}` | `META` / `ITEM#{itemId}` |
| 通報 | `REPORT#{youtubeId}` | `BY#{sub}` / `SUMMARY` |
| YouTube 検索のキャッシュ・回数 | `YTQ#…` / `USER#{sub}` | `RESULT` / `QUOTA#{日付}`（TTL で消す） |

旧構成から変えた主な点です。

- **楽器ごとの重複をなくした**：ギターとベースの両方に対応する動画は、旧構成では2行ありました。今は1件にまとめ、楽器は `instruments` 配列で持ちます
- **曲の情報を複製しない**：旧構成ではプレイリストの曲が曲名などを複製して持っていたため、動画の情報を直しても反映されませんでした。今は動画 ID だけを持ち、曲名は動画から引きます
- **並べ替えは1件の書き換え**：並び順は fractional indexing の文字列キー（`pos`）で持ちます。間に入れるときは前後のキーの間の値を作るので、ほかの曲を書き換えません
- **他人のデータに触れない仕組み**：キーの `{sub}` は、API Gateway が検証した JWT から取り出します。リクエストの値は使わないので、他人のデータは読めず、書けません（旧構成の Supabase の RLS に代わる仕組み）
- **整合性の必要な書き込みはトランザクション**：お気に入りの追加と件数の加算、動画とアーティストの同時登録は、`TransactWriteItems` と条件付き書き込みで行います

全項目の属性と書き込みの決まりは [decide_docs/11-backend-spec.md](decide_docs/11-backend-spec.md#3-dynamodbシングルテーブル) にあります。

### 主な仕組み

#### 検索：カタログ JSON と端末側の検索

1. 動画やアーティストが変わると、DynamoDB Streams がカタログ生成の Lambda を起動します（30秒の変更をまとめて1回。お気に入り数を反映するため、1時間ごとにも動きます）
2. 公開中の動画をまとめた `catalog.{内容のハッシュ}.json` と、それを指す `manifest.json` を S3 に書き出します
3. ブラウザは `manifest.json`（60秒キャッシュ）を読み、カタログ本体（1年キャッシュ。内容が変わればファイル名が変わる）を取得して、手元で検索します

検索語と曲名は、`packages/shared` の同じ `normalize()`（NFKC → 小文字 → カタカナをひらがなに → 空白・記号を除く）で正規化して比べます。並び順は「曲名の前方一致 → アーティストの前方一致 → 部分一致」です。

#### 認証

- Cognito のマネージドログインで Google ログインし、Amplify の `Auth` だけを使ってトークンを扱います
- API にはアクセストークンを送り、API Gateway の JWT オーソライザーが検証します。API のコードには認証の処理をほとんど書いていません
- 共有プレイリストのように、ログインしていなくても読めるルートだけは、Lambda の中で `aws-jwt-verify` で検証します

#### API

- Hono で書き、Lambda では `@hono/aws-lambda`、ローカルでは Node のサーバーとして動かします
- 入出力は `packages/shared` の zod スキーマで検証し、フロントは Hono RPC（`hc<AppType>`）で型付きで呼びます。API の型を変えると、フロントの型チェックで呼び出し側の誤りが見つかります
- エラーは `{ error: { code, message } }` の形にそろえています
- 一覧は [decide_docs/11-backend-spec.md](decide_docs/11-backend-spec.md#5-apiapiv1hono) にあります

#### プレイヤー

- YouTube IFrame Player API をフック（`useYouTubePlayer`）で包み、再生位置の監視、A-B ループ、速度の変更をまとめています
- 段階的テンポアップは、ループが B 点から A 点へ戻るたびに1周と数え、決めた回数に達したら「速度の選択肢」の中で1段階上げます。A 点・B 点・速度を手で変えたら数え直します
- 速度の選択肢を 0.05 刻みにしたのは、dev 環境の実際のプレイヤーで 0.8〜1.1× を 0.05 刻みで渡し、返る値と再生位置の進みがどちらも指定どおりだったことを確かめたからです（[A-20](decide_docs/90-open-decisions.md)）

#### YouTube の規約への対応

外部の動画を埋め込んで使うサービスなので、規約を仕様に組み込んでいます。

- 埋め込みプレイヤーの上に何も重ねません。操作の部品はすべて動画の外に置きます
- 自動で再生を始めません。連続再生は利用者がオンにしたときだけで、動画が半分以上見えている場合に限ります
- 保存するのは動画 ID と TABTube 独自の曲情報です。YouTube 由来のタイトルなどは、毎日のジョブで25日より古いものを取り直します（規約の30日以内に余裕を持たせています）
- 消えた・非公開・埋め込み不可・子ども向けになった動画は、再取得のときに一覧から外します
- YouTube の検索は API の無料枠（1日1万ユニット、検索1回100ユニット）を超えないよう、1人1日10回までにし、結果を24時間キャッシュします

### セキュリティ

| 対象 | 対策 |
| --- | --- |
| 他人のデータ | `sub` は JWT からだけ取る。管理用の API は、管理者でなければ 404 を返して存在を知らせない |
| 秘密の値 | YouTube の API キーと Google のクライアントシークレットは SSM（SecureString）と GitHub の secrets だけに置く |
| デプロイの権限 | GitHub Actions は OIDC で AWS に接続し、アクセスキーを持たない。ロールは `main` と GitHub Environments の dev・prod だけに許可 |
| 配信 | HSTS などのセキュリティヘッダー、CSP（`frame-ancestors 'none'`、`object-src 'none'` など）。S3 は非公開で、CloudFront からだけ読める（OAC） |
| 流量 | WAF で IP ごとの回数制限、API Gateway のスロットリング、DynamoDB の読み書きの上限 |
| 入力 | API の入力はすべて zod で検証する。React のエスケープに任せ、`dangerouslySetInnerHTML` は使わない |

CSP の `script-src` には `'unsafe-inline'` を入れています。Next.js の静的書き出しはページごとにインラインスクリプトを埋め込み、そのハッシュを列挙するとヘッダーの長さの上限を超えるためです。その分を上の対策で補っています（[A-10](decide_docs/90-open-decisions.md)）。

### 品質と運用

#### CI/CD

```mermaid
flowchart LR
  pr[PR] --> ci["CI<br/>lint・整形・型・単体テスト<br/>（DynamoDB Local）<br/>静的書き出しのビルド・E2E"]
  ci --> main[main にマージ]
  main --> dev[dev にデプロイ]
  dev --> smoke1[smoke で確認]
  smoke1 --> approve{{承認}}
  approve --> prod[prod にデプロイ]
  prod --> smoke2[smoke で確認]
```

| テスト | 道具 | 中身 |
| --- | --- | --- |
| 単体 | Vitest | 正規化・タイトルの解析・zod スキーマ（`packages/shared`）、フック・部品（`apps/web`）、CDK のスタック（`infra`） |
| API | Vitest ＋ DynamoDB Local | 各ルートの正常系、権限（他人のデータに触れない、管理者以外は 404）、上限。トランザクションと条件付き書き込みを本物と同じ動きで確かめる |
| ブラウザ（flows） | Playwright | 静的書き出しした Web を、偽の API と偽の YouTube で通しで操作する（未ログイン・ログイン中） |
| ブラウザ（smoke） | Playwright | デプロイした実際の環境を、未ログインで読むだけ確かめる |

静的書き出しでしか出ないエラー（サーバー専用の機能を使ってしまうなど）を PR の段階で見つけるため、CI でビルドまで行います。

#### 監視と費用

- CloudWatch アラーム（Lambda のエラー、API の 5xx）を SNS でメール通知します
- AWS Budgets で、月の実績と予測が $5・$10 を超えたら通知します
- 費用の見込みは月 $0.5 前後です（主に API Gateway。DynamoDB は prod だけ上限付きのオンデマンド）

### 開発の進め方

- **仕様と判断を先に文書にする**：実装の仕様は [`decide_docs/`](decide_docs/README.md)、判断の理由は [`docs/adr/`](docs/adr/README.md) に書きます。決まっていないことと決めたことの記録は [`90-open-decisions.md`](decide_docs/90-open-decisions.md) にまとめ、判断を変えたときは理由と日付を残します
- **AI と協働して実装する**：実装には Claude Code を使っています。調査・影響範囲の洗い出し・設計の初期案は AI に任せ、その理由が正しいかの確認、漏れのレビュー、最終的な判断は自分が行います。そのため、AI の出力を機械的に確かめられるように、型・テスト・E2E・デプロイ後の確認を先に整えました
- **1つの変更を1つの PR にする**：main に入ったものは自動で dev に出て、prod は承認してから出ます

### リポジトリ構成とコマンド

```
TABTube/
├─ apps/
│  ├─ web/       利用者向けの Web（Next.js の静的書き出し、Tailwind CSS v4、TanStack Query）
│  ├─ admin/     管理画面（Vite ＋ React。非公開）
│  ├─ api/       API（Hono）と定期処理の Lambda
│  └─ e2e/       Playwright（flows と smoke）
├─ packages/
│  └─ shared/    型・zod のスキーマ・正規化・タイトルの解析（Web と API で共有）
├─ infra/        AWS CDK（dev と prod）
├─ scripts/
│  └─ migrate/   旧データ（Neon）を DynamoDB に移したスクリプト（完了済み）
├─ decide_docs/  実装仕様の確定版
└─ docs/adr/     設計判断の記録
```

pnpm のワークスペースです（Node.js 22。`corepack enable` で pnpm を使います）。

```bash
pnpm install
pnpm lint            # ESLint
pnpm format:check    # Prettier
pnpm typecheck       # 各パッケージの型チェック
pnpm test            # 各パッケージの Vitest
pnpm --filter @tabtube/web dev   # Web（localhost:3000）。/api と /catalog は dev 環境へ転送する
pnpm --filter @tabtube/e2e build:web && pnpm --filter @tabtube/e2e flows   # ブラウザでの通しの確認
```

| 分類 | 技術 |
| --- | --- |
| 言語 | TypeScript 6.0 |
| フロント | Next.js 16 / React 19 / Tailwind CSS v4 / TanStack Query / Amplify（Auth） |
| API | Hono / zod / AWS SDK v3 |
| インフラ | AWS CDK（CloudFront、S3、API Gateway、Lambda、DynamoDB、Cognito、EventBridge Scheduler、SSM、WAF、CloudWatch） |
| テスト | Vitest / Testing Library / Playwright / DynamoDB Local |
| CI/CD | GitHub Actions（OIDC） |

### 既知の限界と今後

- **検索の規模**：カタログは全件を配る方式なので、約2万件（gzip 後で数百 KB）を超えたらサーバー側の検索に切り替えを検討します
- **共有リンクのプレビュー**：静的書き出しなので、動画ごとの OGP を出すには別の仕組みが必要です
- **アクセスパターンの追加**：DynamoDB はキーを先に決める設計なので、新しい切り口の一覧が必要になったら GSI の追加やデータの持ち方の変更が必要です
- **今後の機能**：練習の記録（どの曲をどの速度まで弾けたか）
