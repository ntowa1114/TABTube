# 11 基盤の技術仕様（AWS・データ・API）

刷新設計書（リポジトリ外の設計書（背景資料）「TABTube 刷新設計書（AWS移行・登録フロー再設計）」）の方針を、実装できる粒度に落としたもの。進め方は [10-migration-plan.md](10-migration-plan.md)、未決定事項は [90-open-decisions.md](90-open-decisions.md)。

## 1. リポジトリ構成（移行後）

```
TABTube/
├─ apps/
│  ├─ web/          Next.js（output: 'export'）。利用者向けアプリ
│  ├─ admin/        管理画面（別の静的アプリ。Vite＋React で小さく作る）
│  └─ api/          Hono（Lambda用ハンドラ＋ローカル用 Node サーバー）
├─ packages/
│  └─ shared/       型、zod スキーマ、正規化、parseTitle、formatTime/parseTime、APIの型
├─ infra/           AWS CDK（TypeScript）
├─ scripts/
│  ├─ migrate/      Neon → DynamoDB の移行スクリプト
│  └─ legacy/       旧構成の取り込みスクリプト（P4 の後に削除）
├─ decide_docs/     実装仕様の確定版（このファイルを含む）
├─ docs/
│  └─ adr/          設計判断の記録（ADR）
├─ client/          旧アプリ（Vercel）。切り替えが終わるまで触らない → 切り替え1か月後に削除
├─ .github/workflows/
├─ pnpm-workspace.yaml   （client/ は含めない）
├─ package.json          （ルートのスクリプト：lint / typecheck / test / build）
└─ tsconfig.base.json
```

- パッケージ管理は pnpm（ワークスペース）。Node.js 22（`.nvmrc` と `engines` で固定）
- ルートの `tsconfig.base.json` で `strict: true`、各パッケージはそれを継承する
- 共通の lint は ESLint 9（flat config）＋ Prettier

## 2. AWS構成

リージョンは東京（`ap-northeast-1`）。CloudFront 用の ACM 証明書だけ `us-east-1`。
同じAWSアカウントに `dev` と `prod` の2環境（CDK の stage）を作る。リソース名はすべて `tabtube-{stage}-*`。

### CDKスタック

| スタック | 中身 | 依存 |
| --- | --- | --- |
| `DataStack` | DynamoDB テーブル1つ（PITR有効、容量は dev がプロビジョンド 5RCU/5WCU、prod がオンデマンド（上限は毎秒 300 読み取り・50 書き込み。A-15）、Streams：NEW_AND_OLD_IMAGES、TTL属性 `ttl`）、カタログ用S3バケット | なし |
| `AuthStack` | Cognito ユーザープール、Google IdP、マネージドログイン（ドメイン接頭辞 `tabtube-{stage}`）、アプリクライアント（パブリック、認可コード＋PKCE）、`admin` グループ | なし |
| `ApiStack` | HTTP API、JWTオーソライザー（Cognito）、Lambda（Node.js 22、arm64、512MB、esbuildでまとめる、VPCに入れない）、スロットリング | Data, Auth |
| `JobsStack` | カタログ生成 Lambda（DynamoDB Streams＋1時間ごと）、YouTube再取得 Lambda（EventBridge Scheduler 毎日4:00 JST） | Data |
| `WebStack` | Web用S3（非公開、OAC）、CloudFront（`/api/*` → HTTP API、`/catalog/*` → カタログS3、それ以外 → Web S3）、CloudFront Functions（URL書き換え・セキュリティヘッダー）、管理画面用のパス | Api, Data |
| `OpsStack` | CloudWatch アラーム（Lambda エラー、API 5xx）、SNS トピック（通知メール） | すべて |
| `AccountStack`（`tabtube-account`、アカウントに1つ） | GitHub Actions 用 OIDC プロバイダーとデプロイ用ロール（`main` と GitHub Environments の dev/prod だけ許可）、AWS Budgets（月$10。$5・$10 の実績と予測で通知）。予算はアカウント全体で数えるので、ステージごとには作らない | なし |

### 秘密情報

| 値 | 置き場所 |
| --- | --- |
| YouTube Data API キー | SSM Parameter Store（SecureString）`/tabtube/{stage}/youtube-api-key`。Lambda起動時に1回読み、メモリに保持 |
| Google OAuth クライアントID・シークレット | SSM（SecureString）。CDK から Cognito の Google IdP に渡す |
| 移行用の Neon 接続文字列 | ローカルの `.env`（コミットしない）。移行が終われば不要 |

`.env*` はすべて `.gitignore`。各アプリに `.env.example` を置く。

### CloudFront

- **独自ドメイン**（#52）：prod は `tab-tube.com`（Route 53 で取得。プライバシー保護・自動更新はオン）。`www.tab-tube.com` は同じ関数で `tab-tube.com` へ301で転送する。dev は CloudFront の URL のまま。`cdk.json` の context `domain:{stage}`（`name` と `hostedZoneId`）があれば、証明書（us-east-1。東京から ACM の API を呼ぶ `DnsValidatedCertificate`）、CloudFront の別名、Route 53 の A・AAAA を作る。Google の OAuth の戻り先は Cognito のドメインなので、ドメインを変えても Google 側の設定は要らない。Cognito の戻り先には `webOrigins:prod` に足す
- **URL書き換え（CloudFront Function、viewer-request）**：`/home` → `/home/index.html` のように、拡張子のないパスに `/index.html` を足す（Next.js は `trailingSlash: true` で書き出す）。`/api/*` と `/catalog/*` は対象外
- **存在しないパス**：S3 の 403/404 を `/404/index.html`（ステータス404）で返す
- **セキュリティヘッダー**：CloudFront の定額プラン（無料・Pro）は自分で作るレスポンスヘッダーポリシーを使えないので（#56）、AWS が用意した `SecurityHeadersPolicy`（HSTS、`X-Content-Type-Options`、`X-Frame-Options: SAMEORIGIN`、`Referrer-Policy: strict-origin-when-cross-origin`。エラーの応答にも付く）と、応答時の CloudFront Function（`tabtube-{stage}-headers`。CSP と、`tab-tube.com` 以外で開いたときの `X-Robots-Tag: noindex`）で付ける。関数はオリジンが400以上を返したときは動かないので、404 ページと API のエラーには CSP が付かない。CSP：`Content-Security-Policy`（`frame-src https://www.youtube.com https://www.youtube-nocookie.com`、`img-src 'self' https://i.ytimg.com https://*.googleusercontent.com data:`、`connect-src 'self' https://{cognito-domain}`、`script-src 'self' https://www.youtube.com https://s.ytimg.com`。prod はアクセス解析のために `script-src` へ `https://static.cloudflareinsights.com/beacon.min.js`、`connect-src` へ `https://cloudflareinsights.com/cdn-cgi/rum` を足す）
- **キャッシュ**：AWS が用意した `CachingOptimized`（オブジェクトの `Cache-Control` に従う）と、`/api/*` は `CachingDisabled`。自分で作るキャッシュポリシーは定額プランで使えない。HTML は短く（60秒）、`/_next/static/*` は1年（immutable）、`/catalog/catalog.*.json` は1年、`/catalog/manifest.json` は60秒、`/api/*` はキャッシュしない
- **管理画面**：`apps/admin` を Web と同じバケットの `/{TABTUBE_ADMIN_PATH}/` に置く。パスは GitHub のシークレットで渡し、リポジトリには書かない。なければ配置しない
- **WAF**（Web ACL `tabtube-{stage}`、us-east-1）：IPごとのレート制限（5分で1,000回。超えたら403）。定額プランの無料ではバイトマッチ（パスでの絞り込み）が使えないので、`/api/v1/youtube/*` だけの制限は付けない（ログイン必須・1人1日10回・API Gateway の流量制限で守る）。管理画面パスのIP制限は任意（[90](90-open-decisions.md)、#57）。定額プランの無料はルール5つまで。このアカウント（プロジェクト）は東京以外で CloudFormation・Lambda を使えないので、WebStack のカスタムリソース（`infra/lambda/web-acl`）が東京から WAF の API を呼んで作る。ルールを変えるときは `infra/lib/web-acl.ts` を直してデプロイする（コンソールで直すと、次のデプロイで上書きされる）

## 3. DynamoDB（シングルテーブル）

テーブル名 `tabtube-{stage}`。キーは `PK`・`SK`（文字列）。GSI は1つ（`GSI1PK`・`GSI1SK`）。

### エンティティ

| エンティティ | PK | SK | 主な属性 | GSI1PK / GSI1SK |
| --- | --- | --- | --- | --- |
| 動画 | `VIDEO#{youtubeId}` | `META` | songTitle, songTitleNorm, artistId, instruments[], status(`active`/`unavailable`/`hidden`), ytTitle, ytChannel, ytDurationSec, ytFetchedAt, createdBy(sub または `migration`), createdAt, updatedAt | `CREATOR#{sub}` / `{createdAt}`（登録した動画の一覧用） |
| 動画の集計 | `VIDEO#{youtubeId}` | `STATS` | favoriteCount | — |
| アーティスト | `ARTIST#{artistId}` | `META` | name, kana, aliases[], nameNorm, createdAt | — |
| アーティスト名の索引 | `ARTISTNAME#{正規化した名前}` | `META` | artistId（名前・別名ごとに1件。重複登録を防ぎ、登録時の照合に使う） | — |
| お気に入り | `USER#{sub}` | `FAV#{youtubeId}` | createdAt | — |
| プレイリスト（本人の一覧） | `USER#{sub}` | `PL#{playlistId}` | name, visibility, itemCount, firstYoutubeId, createdAt, updatedAt | — |
| プレイリスト（本体） | `PL#{playlistId}` | `META` | ownerSub, name, visibility(`private`/`link`), createdAt, updatedAt | — |
| プレイリストの曲 | `PL#{playlistId}` | `ITEM#{itemId}` | youtubeId, instrument, pos（並び順の文字列キー） | — |
| 区間 | `USER#{sub}` | `LOOP#{youtubeId}#{loopId}` | name, startSec, endSec, memo, pos, createdAt | — |
| 再生履歴 | `USER#{sub}` | `HIST#{youtubeId}` | instrument, openedAt, positionSec | — |
| 練習ログ（フェーズ3） | `USER#{sub}` | `LOG#{yyyy-mm-dd}#{youtubeId}` | seconds, maxRate | — |
| 通報（1人1件） | `REPORT#{youtubeId}` | `BY#{sub}` | reason, note, createdAt | — |
| 通報のまとめ | `REPORT#{youtubeId}` | `SUMMARY` | count, `r_{理由}`（理由ごとの件数。API では `reasons{理由: 件数}` で返す）, firstAt, lastAt, state(`open`/`closed`), closedAt | `REPORTS#open` / `{lastAt}`（未処理の一覧用。閉じたら属性を消す） |
| YouTube検索キャッシュ | `YTQ#{正規化した検索語}#{tab:0/1}` | `RESULT` | items[], ttl（24時間） | — |
| 検索回数 | `USER#{sub}` | `QUOTA#{yyyy-mm-dd}` | count, ttl（2日） | — |
| 設定 | `USER#{sub}` | `SETTINGS` | settings（localStorage のキーと値。40個まで、値は500文字まで）, updatedAt | — |
| 取り込むチャンネル | `CHANNEL#{channelId}` | `META` | title, uploadsPlaylistId, slashOrder(`song-artist`/`artist-song`), defaultInstruments[], tabOnly, enabled, backfilled, seenUntil（ここまでの公開日時は読んだ）, lastCheckedAt, createdAt, updatedAt | `CHANNELS` / `{channelId}`（一覧用） |
| 取り込み待ち | `INGESTQ#{channelId}` | `{publishedAt}#{youtubeId}` | youtubeId, channelId, title, publishedAt | — |
| 取り込みの要確認 | `INGEST#REVIEW` | `VIDEO#{youtubeId}` | channelId, channelTitle, ytTitle, reason(`parse_failed`/`no_instrument`/`short`/`conflict`), createdAt | — |
| 取り込みの状態 | `INGEST#STATE` | `META` | lastChannelId, lastArtistNorm（前回最後に登録した動画）, lastRunAt | — |

ID は ULID（`playlistId`、`loopId`、`itemId`、`artistId`）。並び順の `pos` は fractional indexing（`fractional-indexing` パッケージ）の文字列。

### 設計書からの変更点（理由）

| 項目 | 設計書 | この仕様 | 理由 |
| --- | --- | --- | --- |
| プレイリストの曲 | SK `ITEM#{position}` | SK `ITEM#{itemId}`＋属性 `pos` | キーに順番を入れると、並べ替えのたびに削除と作成が必要になる。100曲以下なので全件取得して `pos` で並べる |
| 再生履歴 | SK `HIST#{日時}#{youtubeId}` | SK `HIST#{youtubeId}`＋属性 `openedAt` | 「同じ動画は最新1件」を上書き1回で実現できる。最大50件なので全件取得して並べ替える。51件目以降は書き込み時に古い順に消す |
| お気に入り数 | 動画の属性 | 別項目 `STATS` | 動画の `META` が変わるたびにカタログを作り直すので、頻繁に変わる数を分ける（カタログへの反映は1時間ごと） |
| アーティスト名の索引・GSI1・通報・positionSec・ytDurationSec | なし | 追加 | 登録時の照合、マイページの「登録した動画」、通報処理、UI仕様の「前回 1:23」と動画の長さ表示に必要 |

### 書き込みの決まり

- **お気に入りの追加**：`TransactWriteItems` で「`FAV#` を作る（`attribute_not_exists` 条件付き）」と「`STATS` の `favoriteCount` を+1」を同時に。削除は逆
- **動画の登録**：`TransactWriteItems` で「`VIDEO#` の `META` を作る（`attribute_not_exists` 条件付き。既にあれば409）」「新しいアーティストなら `ARTIST#` と `ARTISTNAME#` を作る」「`STATS` を0で作る」
- **プレイリストの曲の追加**：`PL#` の `META` の所有者を確かめ、100曲未満なら `ITEM#` を作り、本人の一覧項目の `itemCount` を更新
- **区間**：1動画あたり最大50件（UIは9件までキーで呼べる）
- **アカウント削除**：`USER#{sub}` の全項目、本人の `PL#` の全項目を消す。GSI1 の `CREATOR#{sub}` で本人が登録した動画を引き、`createdBy` を `deleted` に書き換える。Cognito のユーザーも削除する。7日以内に完了すればよいが、同期で実行する

## 4. カタログ（ライブラリ検索のデータ）

- 生成：DynamoDB Streams（イベントフィルターで `SK = META` かつ `PK` が `VIDEO#` か `ARTIST#` のものだけ）と、1時間ごとのスケジュールで Lambda を起動。バッチの待ち時間は30秒にし、連続した変更を1回にまとめる
- 処理：`VIDEO#` の `META`・`STATS` と `ARTIST#` の `META` を読み（Scan。1万件規模なら数秒・無料枠内）、`status = 'active'` の動画だけを出す
- 出力：`catalog/catalog.{内容のハッシュ8桁}.json`（gzip、長期キャッシュ）と `catalog/manifest.json`（`{ "url": "/catalog/catalog.ab12cd34.json", "count": 1234, "generatedAt": "…" }`、60秒キャッシュ）。古いファイルは7日後に消すライフサイクルルール
- 形式（`packages/shared` に zod スキーマ）：

```ts
interface Catalog {
  v: 1;
  generatedAt: string;
  artists: { id: string; name: string; kana?: string; aliases?: string[]; norm: string }[];
  videos: {
    id: string;          // youtubeId
    t: string;           // songTitle
    a: string;           // artistId
    i: Instrument[];
    f: number;           // favoriteCount
    d?: number;          // durationSec
    c: string;           // createdAt
    n: string;           // 曲名とアーティストの正規化済み検索文字列
  }[];
}
```

- 端末側の検索：`packages/shared` の `normalize()`（NFKC → 小文字 → カタカナをひらがなへ → 空白・記号を削除）で検索語を正規化し、単語に分けて全て含むものを出す。楽器名の単語（ギター、ベース、guitar…）は楽器フィルターとして扱う。並び順は「曲名の前方一致 → アーティストの前方一致 → 部分一致」。2万件を超えたらサーバー検索を検討する

## 5. API（`/api/v1`、Hono）

- フロントからは同じオリジンの `/api/v1/...` を呼ぶ（CloudFront が API Gateway に振り分ける。CORS不要）
- 入出力は `packages/shared` の zod スキーマで検証し、Hono RPC（`hc<AppType>`）で型付きで呼ぶ
- 認証：API Gateway の JWT オーソライザーで検証済みのクレーム（`sub`、`cognito:groups`）を使う。**`sub` は必ずトークンから取り、リクエストの値は信じない**
- 認証が「任意」のルート（共有プレイリストの取得）はオーソライザーを付けず、Lambda 内で `aws-jwt-verify` によりヘッダーがあれば検証する
- エラーは `{ error: { code: string, message: string } }`。主なコード：`unauthorized`(401)、`not_found`(404)、`conflict`(409)、`limit_reached`(409/429)、`validation`(400)、`youtube_unavailable`(422)
- 管理用（`/admin/*`）は `admin` グループでなければ **404** を返す

| メソッド・パス | 認証 | 内容 |
| --- | --- | --- |
| `GET /me` | 必須 | `{ sub, isAdmin }`。名前とアイコンはアクセストークンに入らないので、フロントが IDトークンから読む（A-04） |
| `DELETE /me` | 必須 | アカウント削除 |
| `GET /me/favorites` | 必須 | お気に入りの youtubeId 一覧（新しい順） |
| `PUT /me/favorites/{youtubeId}` / `DELETE …` | 必須 | 追加・削除（冪等） |
| `GET /me/history` | 必須 | 最大50件、新しい順 |
| `PUT /me/history/{youtubeId}` | 必須 | `{ instrument, positionSec }` を記録（上書き） |
| `POST /me/history/import` | 必須 | 未ログイン時の localStorage の履歴を一括で取り込む（最大50件。新しい方を残す） |
| `DELETE /me/history/{youtubeId}` / `DELETE /me/history` | 必須 | 1件削除・全削除 |
| `GET /me/loops?v={youtubeId}` | 必須 | その動画の区間 |
| `POST /me/loops` / `PATCH /me/loops/{loopId}` / `DELETE …` | 必須 | 作成・編集（名前、時刻、メモ、pos）・削除 |
| `GET /me/playlists` | 必須 | 本人のプレイリスト一覧 |
| `GET /me/playlists/with/{youtubeId}` | 必須 | その動画が入っている本人のプレイリストと、曲の itemId（M-04 のチェック用） |
| `GET /me/uploads` | 必須 | 本人が登録した動画（GSI1） |
| `GET /me/settings` / `PUT /me/settings` | 必須 | 設定の読み出し（`{ settings, updatedAt }`。未保存なら `updatedAt: null`）と、まるごとの置き換え（`{ settings }`。キーは `tabtube.` で始まる形だけ）。#72 |
| `POST /playlists` | 必須 | 作成（50個まで） |
| `GET /playlists/{id}` | 任意 | 本人のもの、または `visibility = link` のものだけ返す。それ以外は404 |
| `PATCH /playlists/{id}` / `DELETE …` | 必須（作成者） | 名前・公開状態の変更、削除 |
| `POST /playlists/{id}/items` | 必須（作成者） | `{ youtubeId, instrument }` を末尾に追加（100曲まで）。同じ動画がすでに入っていれば409（D-09：1つのプレイリストに同じ動画は1回まで。楽器は曲ごとに切り替える） |
| `PATCH /playlists/{id}/items/{itemId}` / `DELETE …` | 必須（作成者） | `{ pos?, instrument? }` の変更、削除 |
| `POST /playlists/{id}/copy` | 必須 | 共有リストを自分のプレイリストとして複製 |
| `GET /youtube/search?q=&tab=1` | 必須 | `search.list`（`type=video`, `videoEmbeddable=true`, `maxResults=20`）。キャッシュ優先、1人1日10回まで。結果に「登録済み」フラグを付ける |
| `GET /youtube/quota` | 必須 | `{ remaining: 7, limit: 10 }` |
| `GET /youtube/videos/{youtubeId}` | 必須 | `videos.list`（snippet, contentDetails, status）。URL登録用。登録可否（埋め込み不可・非公開・削除・ライブ中）と parseTitle の結果を返す |
| `POST /videos` | 必須 | 登録。サーバー側でも `videos.list` で可否を確かめる |
| `PATCH /videos/{youtubeId}` | 必須（登録者 or 管理者） | 曲名・アーティスト・楽器の編集 |
| `POST /videos/{youtubeId}/instruments` | 必須 | まだない楽器だけを追加 |
| `GET /videos/{youtubeId}/reports/mine` | 必須 | 自分が通報済みか（M-05 の表示用） |
| `POST /videos/{youtubeId}/reports` | 必須 | 通報（1人1回。重複は409）。管理者へ SNS でメール通知 |
| `GET /admin/reports` | 管理者 | 未処理の通報（GSI1 `REPORTS#open`） |
| `POST /admin/reports/{youtubeId}/close` | 管理者 | 問題なしとして閉じる |
| `PATCH /admin/videos/{youtubeId}` | 管理者 | 状態（`active`/`hidden`）と内容の変更 |
| `DELETE /admin/videos/{youtubeId}` | 管理者 | 削除（関連する `STATS`・通報も） |
| `GET /admin/videos?q=&status=` | 管理者 | 一覧（動画とアーティストを1回の Scan で読んで絞り込み。件数が小さい前提） |
| `GET /admin/artists` | 管理者 | 全員の名前・読み・別名・動画の件数（Scan） |
| `PATCH /admin/artists/{artistId}` / `POST /admin/artists/merge` | 管理者 | 編集、統合（動画の artistId を付け替え、索引を移す） |
| `GET /admin/channels` | 管理者 | 取り込むチャンネルと、取り込み待ちの本数（GSI1 `CHANNELS`） |
| `POST /admin/channels` | 管理者 | `{ channel, slashOrder?, defaultInstruments?, tabOnly? }`。`channel` は @ハンドル・URL・チャンネルID。`channels.list`（1ユニット）で確かめる。登録済みなら409 |
| `PATCH /admin/channels/{channelId}` | 管理者 | `{ enabled?, slashOrder?, defaultInstruments?, tabOnly? }` |
| `GET /admin/ingest/review` / `DELETE /admin/ingest/review/{youtubeId}` | 管理者 | 自動では登録しなかった動画の一覧と、確認済みにする（登録は Web の URL からの登録で行う） |

`packages/shared` の zod スキーマで共通化する入力の制約：曲名・アーティスト名1〜100文字、楽器1〜5個（重複なし）、プレイリスト名1〜50文字、区間名0〜30文字、メモ0〜200文字、`startSec < endSec`（差0.1以上）、youtubeId は `/^[A-Za-z0-9_-]{11}$/`。

## 6. 認証（フロント）

- Amplify JS v6 の `Auth` だけを使う（`aws-amplify` のうち `auth` と `core`）。`signInWithRedirect({ provider: 'Google' })`
- Cognito の属性マッピング：Google の `name` → `name`、`picture` → `picture`、`email` → `email`
- コールバックURL：`http://localhost:3000/auth/callback/`、`https://{dev-cloudfront}/auth/callback/`、`https://{prod-cloudfront}/auth/callback/`（独自ドメイン取得後に追加）
- API 呼び出しでは `fetchAuthSession()` の**アクセストークン**を `Authorization: Bearer` で送る（JWTオーソライザーは `client_id` を検証）。名前とアイコンは IDトークンから端末側で読む。401 を受けたら M-08
- Cognito は Essentials プラン（マネージドログインのロゴ・色の設定に必要。1万MAUまで無料）
- ログイン前の操作の続き（`PendingAction`）は [02-app-shell.md](02-app-shell.md#4-ログインの有無による出し分け)

## 7. 定期ジョブ

| ジョブ | タイミング | 内容 |
| --- | --- | --- |
| カタログ生成 | 変更時（30秒まとめ）＋毎時 | 上記4 |
| YouTube 再取得 | 毎日 4:00 JST | `ytFetchedAt` が25日より古い動画を50件ずつ `videos.list` で取り直し、ytTitle・ytChannel・ytDurationSec を更新。消えた・非公開・埋め込み不可・子ども向けになった動画は `status = 'unavailable'` にする（再び見られるようになったら `active` に戻す）。1日のユニット消費をログに出す |
| チャンネルからの取り込み | 毎日 6:00 JST | [ADR 0004](../docs/adr/0004-channel-ingest.md)。下記 |

### チャンネルからの取り込み（`tabtube-{stage}-ingest`）

1. **見つける**：有効なチャンネルのアップロード一覧を `playlistItems.list` で新しい順に読む。初回（`backfilled = false`）は最後のページまで、2回目からは `seenUntil` 以前の動画が出たページで止める。`tabOnly` ならタイトルに【TAB】などがあるものだけ。`VIDEO#` を BatchGet して、登録済みのものは除き、`INGESTQ#` に入れる
2. **選ぶ**：各チャンネルの待ち行列を新しい順に読み、前回最後のチャンネルの次からチャンネルを順番に回して並べる。`videos.list` で登録できるか確かめ、`parseTitle`（チャンネルの `slashOrder` を「A / B」と「A - B」の両方に使う）で曲名・アーティスト・楽器を出す。楽器がなければ `defaultInstruments`
   - 見られない（`unavailableReason`）・登録済み → 待ち行列から消す
   - 解析できない・楽器がない・ショート（60秒以下か、タイトルに `#shorts`）・アーティスト名の重複 → `INGEST#REVIEW` に移す
3. **並べる**：直前と同じチャンネルは置かない。同じアーティストも、ほかに置けるものがあれば続けない。置けなくなったら、残りは次の回へ
4. **登録する**：1本ずつ、利用者の登録と同じ書き込み（`createdBy = 'ingest'`、GSI1 は `CREATOR#ingest`）。書き込みは環境変数 `INGEST_WRITE_UNITS`（prod 40、dev 4。1本10ユニットとみなす）の速さに抑える。最後に登録したチャンネルとアーティストを `INGEST#STATE` に書く

- 1回の上限は `INGEST_DAILY_LIMIT`（30本）。手動で `{"limit": n}` を渡すと、その本数まで（リリース前に昔の動画をまとめて入れる用。1回2,000本・10分ほど）。Lambda の残り時間が1分を切ったら止めて状態を保存する
- 書き込みの速さは、待ち行列への書き込み（25件ずつ、1件1ユニット）・要確認への移動（2ユニット）・登録（10ユニット）のすべてで `INGEST_WRITE_UNITS` に収める。Lambda の非同期の呼び出しのやり直しは0回（途中まで登録してから失敗したときに、1日の上限を超えて登録しないため。翌日に続きから進む）
- ログに `discovered`・`registered`・`review`・`dropped`・`deferred`・`remaining`・`unitsUsed` を出す
- `quotaExceeded` のときはその日の処理をやめる（エラーとして通知）。それ以外のチャンネルごとのエラーはログに残して次のチャンネルへ

## 8. ローカル開発

- **Web**：`pnpm --filter @tabtube/web dev`（`localhost:3000`）。`/api` と `/catalog` は `next.config.ts` の rewrites で dev 環境の CloudFront（`TABTUBE_DEV_ORIGIN`）へ転送するので、ブラウザからは本番と同じ「同じドメイン」に見える。Cognito の公開値は `apps/web/.env.development` に書き、デプロイでは `tabtube-{stage}-auth` の出力から渡す
- **API**：`pnpm --filter api dev` で Hono を Node サーバーとして起動（`localhost:8787`）。DynamoDB は dev のテーブルを使う（[90](90-open-decisions.md) で DynamoDB Local にするか決める）。認証はローカル用に dev の Cognito のトークンを使う
- **カタログ**：`pnpm --filter api catalog:build` で dev のテーブルからローカルにJSONを書き出せるようにする

## 9. テストとCI/CD

| 対象 | ツール | 中身 |
| --- | --- | --- |
| `packages/shared` | Vitest | normalize、parseTitle（既存スクリプトの形式を網羅）、formatTime/parseTime、zod スキーマ |
| `apps/api` | Vitest ＋ DynamoDB Local（Docker）または `aws-sdk-client-mock` | 各ルートの正常系・権限（他人のデータに触れない、管理者以外は404）・上限 |
| `apps/web` | Vitest（フック）＋ Playwright | 検索 → プレイヤー → A-Bループ、未ログインで保存 → M-10、登録シート。`apps/e2e` にある。PR では偽の API と YouTube で、デプロイ後は実際の dev を未ログインで確かめる |
| `infra` | `cdk synth` ＋ スナップショットテスト | 意図しないリソース変更の検知 |

GitHub Actions：

- **PR**：`pnpm install --frozen-lockfile` → lint → typecheck → test → `cdk synth`（＋差分をPRにコメント）
- **main へのマージ**：dev にデプロイ（`cdk deploy` → Web を S3 に同期 → CloudFront を無効化）→ dev でスモークテスト（Playwright の数本）→ prod にデプロイ（GitHub Environments の承認付き）
- AWS への接続は OIDC（アクセスキーを保存しない）
