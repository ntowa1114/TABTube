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

## チャンネルからの取り込み

`src/jobs/ingest.ts`。管理画面の「取り込み」タブで足したチャンネルを毎日 6:00（日本時間）に読み、新しい動画を登録します（[ADR 0004](../../docs/adr/0004-channel-ingest.md)）。

- 1回に登録するのは `INGEST_DAILY_LIMIT` 本（30本）まで。同じチャンネルが続かないように、チャンネルを順番に回して並べます
- 直前と同じチャンネルしか残っていなければ、残りは次の回に回します（ほかのチャンネルに新しい動画が出るたびに、少しずつ進みます）
- 書き込みの速さは `INGEST_WRITE_UNITS`（prod は毎秒40、dev は4）に抑えます

リリース前に昔の動画をまとめて入れるときは、件数を指定して手動で呼びます。1回で約2,000本、10分ほどかかります。同時に2つ動かすと同じ動画を2回読むので、6:00 の定期実行と重ねないでください。

```bash
aws lambda invoke --function-name tabtube-prod-ingest \
  --cli-binary-format raw-in-base64-out --payload '{"limit":2000}' \
  --cli-read-timeout 0 out.json && cat out.json
```

返り値（CloudWatch Logs にも同じ内容を出します）の `remaining` が待ち行列の残りの本数、`unitsUsed` が YouTube API の消費ユニットです。
