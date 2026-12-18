# @tabtube/api

`/api/v1` の API です。Hono で書き、Lambda（`src/lambda.ts`）とローカルの Node サーバー（`src/local.ts`）の両方で動かします。仕様は [`decide_docs/11-backend-spec.md`](../../decide_docs/11-backend-spec.md) の §5 です。

## 認証

- Lambda では、API Gateway の JWT オーソライザーが検証したクレームを使います（`src/auth.ts` の `identify`）
- オーソライザーを付けないルート（認証が任意のもの）とローカルでは、`Authorization: Bearer <アクセストークン>` を `aws-jwt-verify` で検証します
- 利用者の識別には必ずトークンの `sub` を使い、リクエストの値は信じません

## ローカルで動かす

```bash
cp apps/api/.env.example apps/api/.env   # dev の値を入れる
pnpm --filter @tabtube/api dev           # http://localhost:8787/api/v1/health
```

DynamoDB は dev のテーブルを使います（`AWS_PROFILE=tabtube` で `aws login` 済みであること）。

## テスト

DynamoDB を使うテストは、本物と同じ動き（トランザクション・条件付き書き込み）を確かめるため、自作の偽物ではなく本物の DynamoDB に一時テーブルを作って行います。

```bash
pnpm --filter @tabtube/api test                        # DB を使うテストは飛ばす
AWS_PROFILE=tabtube pnpm --filter @tabtube/api test:aws # dev のアカウントに一時テーブルを作って実行し、最後に消す
DYNAMODB_ENDPOINT=http://localhost:8000 pnpm --filter @tabtube/api test  # DynamoDB Local（CI はこれ）
```
