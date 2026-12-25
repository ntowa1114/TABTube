# TABTube

**YouTube のギター・ベースの TAB 譜動画で、区間ループと段階的テンポアップを使って練習できる Web アプリ**

サービス URL：https://tab-tube.com

<!-- TODO: 実際に使っている様子の写真（手元と画面。顔は写さない） -->

- 弾けないフレーズを A-B ループで切り出し、**ループするたびに少しずつ速度を上げて**、目標のテンポまで練習できます
- 曲名・アーティスト・楽器で TAB 譜動画を探せます。ライブラリになければ、その場で YouTube から探して登録できます
- AWS のサーバーレス構成（TypeScript・CDK）で、「放置しても止まらない・月数ドル以内・一人で保守できる」を基準に作っています

> 開発の経緯（v1 からの作り直し）・苦労した点・AI と協働した開発の進め方は [ポートフォリオ](https://ntowa1114.github.io/works/tabtube/) にまとめています。この README では機能と技術仕様を説明します。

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
  - [技術仕様メモ](#技術仕様メモ)

## 説明動画

<!-- TODO: ポートフォリオ用の短い版（1〜2分）。YouTube の限定公開にして、サムネ画像からリンクする -->

（準備中）

## 主な機能

### 1. 練習プレイヤー

<img width="1000" height="476" alt="再生" src="https://github.com/user-attachments/assets/6013f7e1-e71d-4705-933a-dd33980be808" />


通常のYouTubeページと同じく再生・停止・スキップなどができ、そのうえで楽器練習に特化した機能が詰まっています。

#### A-B ループと区間の保存

<!-- TODO: G1 A点・B点を決める → ループ → 区間として保存（色分け） -->

「ギターソロなど同じフレーズを繰り返し練習したい」
そんなときに使うのがこの機能です。
A 点と B 点で区間を決めてその間をループ再生します。名前とメモを付けて区間として保存でき（1動画50件まで）、保存した区間は色分けしてタイムラインに表示します。数字キーで呼び出せます。


#### 段階的テンポアップ

<!-- TODO: G2 テンポアップをオン → 2回ループするごとに 0.85 → 0.9 → 0.95× と上がる（区間パネルの「今の速度」が読めるように） -->

楽器は遅いテンポから少しずつ速くしていくと弾けなかったフレーズが弾けるようになります。
A-B 区間を決めた回数（1〜5回）くり返すたびに、速度を1段階ずつ上げ、目標の速度で止まります。今の速度と「あと何回で速度倍率が上がるか」を表示します。

#### 速度・プリロール・チューナー

<!-- TODO: G3 速度の選択肢を変える、チューナーを開く -->
<img width="433" height="201" alt="image" src="https://github.com/user-attachments/assets/60ac8460-77e8-4082-bc53-8d44733d3ac5" />
<img width="1155" height="563" alt="image" src="https://github.com/user-attachments/assets/f57be105-242a-4143-98eb-e39e4b539966" />

- 速度の選択肢は 0.25〜2× の範囲で、0.05 刻みで自分で決められます（初期値は 0.25, 0.5, 0.75, 0.85, 0.9, 0.95, 1, 1.25, 1.5）
- ループの頭の少し前から再生するプリロール
- ブラウザのマイクを使うチューナー機能
- キーボードショートカット

### 2. 曲を探す

<img width="1000" height="478" alt="検索" src="https://github.com/user-attachments/assets/109e2c42-73c5-4949-8e9c-681df29f838b" />

<!-- TODO: G4 検索窓で曲を探し楽器で絞り込む -->

検索窓は1つです。曲名とアーティスト名で検索でき、全角と半角・カタカナとひらがなの違いは区別しません。「ギター」「ベース」などの語は楽器の絞り込みとして扱います。アーティストごとのページもあります。

### 3. 動画を登録する

<!-- TODO: G5 ライブラリにない曲 → YouTube 検索 → 自動入力 → 登録 -->
<img width="988" height="433" alt="image" src="https://github.com/user-attachments/assets/44e68b55-b7b7-4b40-b49a-d93f5acba061" />

ライブラリに見つからなければ、同じ検索窓から YouTube を検索し、選んだ動画をそのまま登録できます。TAB 譜動画によくあるタイトルの形式（`【TAB譜】曲名/アーティスト【ギター】` など）から、曲名・アーティスト・楽器を自動で入力します。登録は Google ログインが必要です。

利用者が登録しなくても、決めておいたチャンネルの新しい TAB 譜動画を毎日自動で取り込みます（[仕組み](#新着動画の自動取り込み)）。

### 4. プレイリストと連続再生

<!-- TODO: G6 プレイリストから連続再生 -->
<img width="996" height="597" alt="image" src="https://github.com/user-attachments/assets/b83387d1-8f04-4314-9f8a-61ae264578b8" />


ライブの曲目などをプレイリストにまとめ、順番に練習できます。連続再生は最初はオフで、オンにしても動画が画面に半分以上見えているときだけ次の曲へ進みます（YouTube の規約に合わせています）。リンクで共有したり、共有されたリストを自分用に複製したりできます。

### 5. その他<img width="1000" height="476" alt="再生" src="https://github.com/user-attachments/assets/492116c6-cfd0-4b96-9bd9-862bd57dbcb1" />
<img width="1000" height="476" alt="再生" src="https://github.com/user-attachments/assets/20f785cb-f70d-4729-b75c-5960cd8d4b39" />



- お気に入り、再生履歴（前回の位置から再開）、自分が登録した動画の一覧
- 設定の保存（ゲストはブラウザ、ログイン中はアカウントにも保存）
- ダークテーマ、スマホ対応（再生の操作は親指が届く動画の直下に残す）
- ログインしなくても使える検索・再生・ループ・テンポアップ

---

## 技術仕様

### 設計の前提

技術は次の3つの基準で選びました。

1. **放置しても止まらない**：旧構成（Vercel＋Neon＋Supabase）では無料プランの自動停止により、ログインや保存が使えなくなることがありました
2. **個人開発の利用量で月数ドル以内**：常時課金のサービスを使わず、AWS の Always Free 枠の内側で動かします
3. **TypeScript だけで一人でも保守できる**：フロント・API・インフラ・テストを同じ言語でそろえ、型を Web と API で共有します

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
  sched --> ingest[Lambda<br/>新着動画の取り込み]
  catalog --> s3cat
  refresh --> ddb
  refresh --> yt
  ingest --> ddb
  ingest --> yt
```

- ページと検索用のカタログは CloudFront から返るので、閲覧に Lambda の起動待ちは発生しません。Lambda は主にログイン後の操作と YouTube の検索・登録で動きます
- `/api/*` を同じドメインで API Gateway に振り分けるので、CORS の設定が要りません
- リージョンは東京（ap-northeast-1）。環境は dev と prod の2つで、どちらも CDK で作ります

| 役割 | 採用 | 比較した候補 | 決め手 |
| --- | --- | --- | --- |
| フロント | Next.js 16（静的書き出し）＋ S3 ＋ CloudFront | Amplify Hosting（SSR）、Vite ＋ React | 画面は SSR を使わないので、静的配信なら起動待ちがない（[ADR 0003](docs/adr/0003-static-export.md)） |
| API | API Gateway HTTP API ＋ Lambda（Node.js 22、arm64、Hono） | ECS Fargate、Lambda Function URL | 待機中に課金されない。JWT の検証を API Gateway に任せられる |
| DB | DynamoDB（シングルテーブル） | RDS for PostgreSQL、Aurora Serverless v2 | 常時稼働で停止がなく、無料枠に収まる。Aurora はゼロまで縮むと再開待ちが出る（[ADR 0002](docs/adr/0002-dynamodb-single-table.md)） |
| 検索 | カタログ JSON の配信 ＋ 端末側の検索 | OpenSearch Serverless | 数千件規模なら全件を配って手元で探すのが速く、無料 |
| 認証 | Cognito（Google ログイン） | Auth.js、Supabase Auth | 1万 MAU まで無料。API Gateway の JWT 認証とそのままつながる |
| 定期処理 | EventBridge Scheduler ＋ Lambda | GitHub Actions の cron | YouTube 情報の再取得と新着動画の取り込みを AWS の中で完結させる |
| IaC | AWS CDK（TypeScript） | Terraform、SAM | アプリと同じ言語で書け、型とテストが効く |
| CI/CD | GitHub Actions（OIDC） | CodePipeline | アクセスキーを保存せずにデプロイできる |

全体の判断は [ADR 0001](docs/adr/0001-aws-serverless.md) にあります。

#### CDK のスタック

| スタック | 中身 |
| --- | --- |
| `DataStack` | DynamoDB テーブル（PITR 有効、Streams）、カタログ用 S3 |
| `AuthStack` | Cognito ユーザープール、Google IdP、マネージドログイン（認可コード＋PKCE） |
| `ApiStack` | HTTP API・JWT オーソライザー・API の Lambda・スロットリング |
| `JobsStack` | カタログ生成・YouTube 情報の再取得・新着動画の取り込みを行う Lambda とスケジュール |
| `WebStack` | Web 用 S3（OAC）・CloudFront・CloudFront Functions・WAF・独自ドメイン |
| `OpsStack` | CloudWatch アラーム（Lambda のエラー、API の 5xx）、SNS の通知 |
| `AccountStack` | GitHub Actions 用の OIDC とデプロイ用ロール、AWS Budgets |

### データモデル

DynamoDB のテーブルは1つで、`PK`（データの大きなまとまり・グループ）と `SK`（グループ内の並び順・データの種類）の組み合わせで全データを持ちます。どの画面も1回の `Query` で必要なデータがそろうようにキーを決めています（GSI は1つ）。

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
| 取り込むチャンネル | `CHANNEL#{channelId}` | `META` |
| 取り込みの待ち行列（チャンネルごと） | `INGESTQ#{channelId}` | `{公開日時}#{youtubeId}` |
| 取り込みの要確認・前回の状態 | `INGEST#REVIEW` / `INGEST#STATE` | `VIDEO#{youtubeId}` / `META` |
| YouTube 検索のキャッシュ・回数 | `YTQ#…` / `USER#{sub}` | `RESULT` / `QUOTA#{日付}`（TTL で消す） |

旧構成から変えた主な点です。

- **楽器別のデータの重複をなくした**：旧構成ではギターとベースの両方に対応する動画が2行ありました。今は1件にまとめ、楽器は `instruments` 配列で持ちます
- **曲の情報を複製せずID管理**：旧構成ではプレイリストの曲が曲名などを複製して持っていたため、動画の情報を直しても反映されませんでした。今は動画 ID だけを持ち、曲名は動画から引きます
- **並べ替えは1件の書き換え**：並び順は fractional indexing の文字列キー（`pos`）で持ちます。間に入れるときは前後のキーの間の値を作るので、ほかの曲を書き換えません
- **他人のデータに触れない仕組み**：キーの `{sub}` は API Gateway が検証した JWT から取り出します。リクエストの値は使わないので、他人のデータは読み書きできません（旧構成の Supabase の RLS に代わる仕組み）
- **整合性の必要な書き込みはトランザクション**：お気に入りの追加と件数の加算や、動画とアーティストの同時登録には `TransactWriteItems` と条件付き書き込みを使います

全項目の属性と書き込みの決まりは [decide_docs/11-backend-spec.md](decide_docs/11-backend-spec.md#3-dynamodbシングルテーブル) にあります。

### 主な仕組み

#### 検索：カタログ JSON と端末側の検索

1. 動画やアーティストが変わると、DynamoDB Streams がカタログ生成の Lambda を起動します（30秒の変更をまとめて1回。お気に入り数を反映するため、1時間ごとにも動きます）
2. 公開中の動画をまとめた `catalog.{内容のハッシュ}.json` と、それを指す `manifest.json` を S3 に書き出します
3. ブラウザは `manifest.json`（60秒キャッシュ）を読み、カタログ本体（1年キャッシュ。内容が変わればファイル名が変わる）を取得して、手元で検索します

検索語と曲名は `packages/shared` の同じ `normalize()`（NFKC → 小文字 → カタカナをひらがなに → 空白・記号を除く）で正規化して比べます。並び順は「曲名の前方一致 → アーティストの前方一致 → 部分一致」です。

#### 新着動画の自動取り込み

管理画面で登録したチャンネルから、毎朝6時（日本時間）に TAB 譜動画を取り込みます。

1. チャンネルのアップロード一覧を `playlistItems.list`（50件で1ユニット）で読みます。2回目からは前回より新しい分だけを読みます。1回100ユニットかかる `search.list` は使いません
2. 見つけた動画を DynamoDB のチャンネルごとの待ち行列に入れます
3. チャンネルを順番に回して1本ずつ取り出し、1日30本まで登録します。同じチャンネルは続けて登録しないので、新着が1つのチャンネルで埋まりません
4. 曲名や楽器がタイトルからわからない動画とショートは登録せず、管理画面の「要確認」に回します

書き込みは DynamoDB の上限に収まる速さに抑えています。判断の詳細は [ADR 0004](docs/adr/0004-channel-ingest.md) にあります。

#### 認証

- Cognito のマネージドログインで Google ログインし、Amplify の `Auth` だけを使ってトークンを扱います
- API にはアクセストークンを送り、API Gateway の JWT オーソライザーが検証します。API のコードには認証の処理をほとんど書いていません
- 共有プレイリストのようにログインなしでも読めるルートだけは Lambda の中で `aws-jwt-verify` を使って検証します

#### API

- Hono で書き、Lambda では `@hono/aws-lambda`、ローカルでは Node のサーバーとして動かします
- 入出力は `packages/shared` の zod スキーマで検証し、フロントは Hono RPC（`hc<AppType>`）で型付きで呼びます。API の型を変えると、フロントの型チェックで呼び出し側の誤りが見つかります
- エラーは `{ error: { code, message } }` の形にそろえています
- 一覧は [decide_docs/11-backend-spec.md](decide_docs/11-backend-spec.md#5-apiapiv1hono) にあります

#### 管理画面

利用者向けの Web とは別のアプリ（`apps/admin`）で、運営者だけが使います。

| 区分 | できること |
| --- | --- |
| 通報 | 通報された動画を確かめ、編集・非表示・削除する |
| 動画 | 登録された動画を検索し、曲名などの編集や公開状態の変更をする |
| アーティスト | 名前・読み・別名を編集し、重複したアーティストを1人にまとめる |
| 取り込み | 自動取り込みの対象チャンネルを登録し、「要確認」の動画を処理する |

- 画面の URL は公開していません。URL を知られても操作できないように、権限は API 側で毎回確かめます
- 管理者以外が開くと、存在しないページと同じ表示になります

#### プレイヤー

- YouTube IFrame Player API をフック（`useYouTubePlayer`）で包み、再生位置の監視・A-B ループ・速度の変更をまとめています
- 段階的テンポアップではループが B 点から A 点へ戻るたびに1周と数えます。決めた回数に達したら「速度の選択肢」の中で1段階上げます。A 点・B 点・速度を手で変えたら数え直します
- 速度の選択肢は 0.05 刻みにしました。dev 環境の実際のプレイヤーに 0.8〜1.1× を 0.05 刻みで渡し、返る値と再生位置の進みがどちらも指定どおりになることを確かめています（[A-20](decide_docs/90-open-decisions.md)）

#### YouTube の規約への対応

外部の動画を埋め込んで使うサービスなので、規約を仕様に組み込んでいます。

- 埋め込みプレイヤーの上に何も重ねません。操作の部品もメニューも動画の外に置きます
- 自動で再生を始めません。連続再生は利用者がオンにしたときだけで、動画が半分以上見えている場合に限ります
- 保存するのは動画 ID と TABTube 独自の曲情報です。YouTube 由来のタイトルなどは毎日のジョブで25日より古いものを取り直します（規約の30日以内に余裕を持たせています）
- 消えた・非公開・埋め込み不可・子ども向けになった動画は再取得のときに一覧から外します
- YouTube の検索は API の無料枠（1日1万ユニット）を超えないよう1人1日10回までにしています。検索は1回100ユニットかかるため、結果を24時間キャッシュします

### セキュリティ

| 対象 | 対策 |
| --- | --- |
| 他人のデータ | `sub` は JWT からだけ取る。管理用の API は管理者でなければ 404 を返して存在を知らせない |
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
| API | Vitest ＋ DynamoDB Local | 各ルートの正常系・権限・上限。他人のデータに触れないことと、管理者以外には 404 を返すことも確かめる。トランザクションと条件付き書き込みを本物と同じ動きで確かめる |
| ブラウザ（flows） | Playwright | 静的書き出しした Web を偽の API と偽の YouTube につなぎ、通しで操作する（未ログイン・ログイン中） |
| ブラウザ（smoke） | Playwright | デプロイした実際の環境を未ログインで開き、読むだけの確認をする |

静的書き出しでしか出ないエラー（サーバー専用の機能を使ってしまうなど）を PR の段階で見つけるため、CI でビルドまで行います。

#### dev と prod の分け方

環境は dev と prod の2つで、同じ CDK のコードから `stage` の値を変えて作ります。DB・ユーザー・配信はすべて環境ごとに別なので、dev で試しても本番のデータには影響しません。

| 項目 | dev | prod |
| --- | --- | --- |
| 役割 | マージした変更を本番の前に確かめる | 利用者に公開する |
| デプロイ | main にマージすると自動 | dev の動作確認が通ったあと、承認してから |
| URL | CloudFront の URL | 独自ドメイン（tab-tube.com） |
| DynamoDB | プロビジョニング（無料枠の範囲） | 上限付きのオンデマンド |
| データの保護 | スタックを消すとデータも消える | 削除保護を付け、スタックを消してもデータを残す |
| 検索エンジン | 載せない（`noindex`） | 独自ドメインだけ載せる |
| アクセス解析 | なし | あり |

#### 監視・アクセス解析・費用

- CloudWatch アラーム（Lambda のエラー、API の 5xx）を SNS でメール通知します
- AWS Budgets で、月の実績と予測が $5・$10 を超えたら通知します
- 本番のアクセス数は Cloudflare Web Analytics で見ます。Cookie を使わず、検索語などを含む URL の `?` より後ろは送りません
- 費用の見込みは月 $0.5 前後です（主に API Gateway。DynamoDB は prod だけ上限付きのオンデマンド）

### 開発の進め方

- **仕様と判断を先に文書にする**：実装の仕様は [`decide_docs/`](decide_docs/README.md)、判断の理由は [`docs/adr/`](docs/adr/README.md) に書きます。決まっていないことと決めたことの記録は [`90-open-decisions.md`](decide_docs/90-open-decisions.md) にまとめ、判断を変えたときは理由と日付を残します
- **AI と協働して実装する**：実装には Claude Code を使っています。調査・影響範囲の洗い出し・設計の初期案は AI に任せ、理由が正しいかの確認・漏れのレビュー・最終的な判断は自分が行います。AI の出力を機械的に確かめられるように、型・テスト・E2E・デプロイ後の確認を先に整えました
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
| インフラ | AWS CDK（CloudFront / S3 / API Gateway / Lambda / DynamoDB / Cognito / EventBridge Scheduler / SSM / WAF / CloudWatch） |
| テスト | Vitest / Testing Library / Playwright / DynamoDB Local |
| CI/CD | GitHub Actions（OIDC） |

### 既知の限界と今後

- **検索の規模**：カタログは全件を配る方式なので、約2万件（gzip 後で数百 KB）を超えたらサーバー側の検索に切り替えを検討します
- **共有リンクのプレビュー**：静的書き出しなので、動画ごとの OGP を出すには別の仕組みが必要です
- **アクセスパターンの追加**：DynamoDB はキーを先に決める設計なので、新しい切り口の一覧が必要になったら GSI の追加やデータの持ち方の変更が必要です
- **今後の機能**：練習の記録（どの曲をどの速度まで弾けたか）

### 技術仕様メモ

#### 言語・フレームワーク・ライブラリ

* **TypeScript**
    * JavaScript に静的型付けを追加したプログラミング言語。
    * コンパイル時に型エラーを検出できるため保守性が高く、IDEの補完も強力。フロントエンドからバックエンド、インフラ定義（CDK）まで統一して記述できる。


* **Next.js**
    * React ベースのフルスタック Web アプリケーションフレームワーク。
    * App Router や React Server Components、SSR/SSG/PPR など柔軟なレンダリング方式を備える。
    * TABTube では静的書き出し（`output: 'export'`）で使い、S3＋CloudFront から配信する。サーバーが要る機能（SSR・Server Actions・Route Handler など）は使わず、データはブラウザから API を呼んで取得する（[ADR 0003](docs/adr/0003-static-export.md)）。


* **Hono**
    * Web 標準 API（Fetch API 等）に準拠した、超軽量・高速な Web フレームワーク。
    * 依存パッケージがゼロで起動が速く、AWS Lambda や Cloudflare Workers、Node.js などマルチランタイムで動作する。TypeScript の型定義を標準同梱し、Hono RPC による型安全な API 連携も可能。


* **Zod**
    * TypeScript ファーストのスキーマ宣言・バリデーションライブラリ。
    * 実行時のデータ検証（フォーム入力や API リクエスト等）と TypeScript の静的型推論を単一のスキーマから同時に生成でき、型の二重管理を防げる。



---

#### AWS（クラウド・インフラ）

* **Amazon S3**
    * 高い耐久性とスケーラビリティを備えたオブジェクトストレージサービス。
    * 静的ファイル（画像・HTML/CSS/JS）のホスティングやバックアップ保存などに広く利用され、使った分だけの従量課金で安価に運用可能。


* **Amazon CloudFront**
    * 世界中のエッジロケーションからコンテンツを配信する CDN（コンテンツ配信ネットワーク）。
    * S3 や API からのレスポンスをキャッシュして低レイテンシーで配信し、HTTPS 化やアクセス制御、オリジンの負荷軽減も担う。


* **AWS Lambda**
    * サーバー管理不要でコードを実行できるサーバーレスコンピューティングサービス。
    * リクエストやイベントをトリガーに自動スケールして実行され、実行時間に応じた課金となるためアイドル時のコストがゼロ。


* **Amazon API Gateway**
    * API の作成・公開・管理・保護を行うフルマネージドサービス。
    * Lambda 等をバックエンドにした REST / HTTP API の構築・認証・認可・レート制限・CORS 設定などを一元管理できる。


* **Amazon DynamoDB**
    * フルマネージドのサーバーレス NoSQL データベース（キーバリュー / ドキュメント型）。
    * 規模に関わらず一桁ミリ秒の安定した高速応答が可能。パーティションキー（PK）とソートキー（SK）の設計（シングルテーブル設計など）で効率的なデータ取得を行う。


* **Amazon Cognito**
    * Web・モバイルアプリ向けのユーザー認証・認可管理サービス。
    * サインアップ・ログイン、多要素認証（MFA）、SNS ログイン（Google 等）や JWT トークン発行を安全かつ手軽に実装できる。


* **AWS Amplify（Amplify JS の認証）**
    * Web・モバイルアプリから AWS のサービスを使うための開発プラットフォーム。ホスティングやバックエンドの構築の機能もある。
    * TABTube ではクライアントライブラリの Amplify JS のうち、ログイン（`aws-amplify` の `auth`）だけを使い、Cognito の Google ログインとトークンの更新を任せる。ホスティングやバックエンドの機能は使わない。


* **Amazon EventBridge Scheduler**
    * 大規模なスケジュール実行を管理するサーバーレスのスケジューリングサービス。
    * cron 式や単発・定期実行の定義で、Lambda の起動や SQS へのメッセージ送信など多様な AWS サービスを正確に自動実行できる。


* **Amazon CloudWatch**
    * AWS リソースやアプリケーションの監視・ログ収集サービス。
    * Lambda 等のログ集約・メトリクスの可視化・異常検知時のアラーム通知などを統合的に行い、運用・障害調査を支える。


* **AWS Budgets**
    * AWS の利用料金や使用量を監視し、予算超過や予測時に通知するコスト管理ツール。
    * 実績値・予測値のしきい値を設定してメールや SNS へアラートを送れる（更新は1日最大3回のため、80%など余裕を持った設定が推奨される）。


* **AWS SDK**
    * プログラムコードから AWS の各サービスを操作するための開発キット。
    * Lambda やアプリ内から DynamoDB への読み書き、S3 のファイル操作などを簡単・安全に行える。


* **AWS CDK (Cloud Development Kit)**
    * TypeScript などのプログラミング言語で AWS インフラを定義・構築する IaC ツール。
    * ループや条件分岐、型チェックを活用して S3・Lambda・DynamoDB 等をコード管理でき、CloudFormation 経由で安全にデプロイ・再現できる。



---

#### テスト・CI/CD

* **Vitest**
    * Vite エコシステムをベースにした高速なユニットテストフレームワーク。
    * TypeScript や ESM に標準対応し、ウォッチモードや並列実行が非常に高速。Jest 互換の API を備え、学習コストが低い。


* **Playwright**
    * Microsoft 製のモダンな E2E（End-to-End）テスト自動化フレームワーク。
    * Chromium・Firefox・WebKit を横断して実ブラウザ操作を自動検証できる。認証状態の再利用や並列実行に強く、高い安定性を持つ。


* **GitHub Actions**
    * GitHub リポジトリに組み込まれた CI/CD（継続的インテグレーション／デリバリー）プラットフォーム。
    * プッシュやプルリクエストをトリガーに、Vitest / Playwright の自動テストや CDK による AWS への自動デプロイを YAML で定義・実行できる。
