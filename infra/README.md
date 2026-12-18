# infra（AWS CDK）

仕様は [`decide_docs/11-backend-spec.md`](../decide_docs/11-backend-spec.md) の §2 です。

| スタック | 作る単位 | 中身 |
| --- | --- | --- |
| `tabtube-account` | アカウントに1つ | GitHub Actions 用の OIDC プロバイダーとデプロイ用ロール（`tabtube-github-deploy`）、予算アラート（月 $10。$5・$10 の実績と $10 の予測で通知） |
| `tabtube-{stage}-ops` | dev・prod ごと | 通知用の SNS トピック（`tabtube-{stage}-alerts`） |
| `tabtube-{stage}-data` | dev・prod ごと | DynamoDB テーブル `tabtube-{stage}`（GSI1、Streams、TTL、PITR）、カタログ用 S3 バケット |
| `tabtube-{stage}-auth` | dev・prod ごと | Cognito ユーザープール（Essentials、Google ログインのみ）、マネージドログイン `tabtube-{stage}.auth.ap-northeast-1.amazoncognito.com`、`admin` グループ |
| `tabtube-{stage}-api` | dev・prod ごと | HTTP API（`/api/v1/health` 以外は Cognito の JWT 必須、dev だけ localhost:3000 の CORS）、Lambda `tabtube-{stage}-api`（`apps/api`、Node 22、arm64）、アラーム2つ（Lambda のエラー、5xx） |
| `tabtube-{stage}-web` | dev・prod ごと | CloudFront（`/api/*` → HTTP API、`/catalog/*` → カタログのバケット、それ以外 → Web のバケット）、URL 書き換えの Function、セキュリティヘッダー（CSP など）、`apps/web/out` の配置（`_next/static` は1年、それ以外は60秒） |

予算はアカウント全体で数えるので、ステージごとではなく `tabtube-account` に入れています。

## はじめて使うとき（1回だけ）

AWS アカウントは Builder ID でサインインする「プロジェクト」形式です。IAM Identity Center もアクセスキーも使わず、`aws login` の一時的な認証情報で操作します（AWS CLI 2.32 以上）。

```bash
# 1. ログイン（WSL ではブラウザからの戻りが失敗しやすいので --remote でコードを貼る）
aws configure set region ap-northeast-1 --profile tabtube
aws login --profile tabtube --remote
aws sts get-caller-identity --profile tabtube   # AccountFullAccessRole になっていれば OK

# 2. CDK が使う S3 バケットとロールを作る（済み）
export AWS_PROFILE=tabtube
pnpm --filter @tabtube/infra cdk bootstrap aws://<アカウントID>/ap-northeast-1
```

認証情報は12時間有効で、90日までは自動で更新されます。切れたら `aws login --profile tabtube --remote` をやり直します。

## 事前に SSM に入れておく値（ステージごと）

秘密の値はリポジトリにもチャットにも書かず、各自のターミナルで登録します。

```bash
aws ssm put-parameter --name /tabtube/<stage>/google-client-id     --type String       --value '<クライアントID>'
aws ssm put-parameter --name /tabtube/<stage>/google-client-secret --type String       --value '<クライアントシークレット>'
aws ssm put-parameter --name /tabtube/<stage>/youtube-api-key      --type SecureString --value '<APIキー>'
```

Google のクライアントシークレットは `String` 型です。CloudFormation の動的参照で Cognito に渡すためで、テンプレートには値が入りません。

Google Cloud の OAuth クライアントには、次を登録します。
- 承認済みの JavaScript 生成元：`https://tabtube-<stage>.auth.ap-northeast-1.amazoncognito.com`
- 承認済みのリダイレクト URI：`https://tabtube-<stage>.auth.ap-northeast-1.amazoncognito.com/oauth2/idpresponse`

## デプロイ

通知先のメールアドレスは公開リポジトリに書かず、環境変数で渡します。

```bash
export AWS_PROFILE=tabtube
export TABTUBE_ALERT_EMAIL=<通知を受け取るアドレス>

pnpm --filter @tabtube/infra cdk deploy tabtube-account
pnpm --filter @tabtube/web build   # WebStack が apps/web/out を配置する
pnpm --filter @tabtube/infra cdk deploy -c stage=dev 'tabtube-dev-*'

# Web の配信元（CloudFront の URL）ができたら、cdk.json の context "webOrigins:{stage}" に足して
# Cognito のログイン後の戻り先に入れる（dev は https://d240ihcm29k1dn.cloudfront.net）
```

デプロイ後、AWS から「Subscription Confirmation」のメールが届くので、リンクを押して購読を有効にします。

## 自動デプロイ（GitHub Actions）

`main` にマージすると `.github/workflows/deploy.yml` が dev にデプロイします（lint・型チェック・テスト → Web の書き出し → `cdk deploy 'tabtube-dev-*'` → 動作確認）。

- AWS へは OIDC で `tabtube-github-deploy` ロールを引き受ける（アクセスキーは保存しない）。ロールの ARN はリポジトリの変数 `AWS_DEPLOY_ROLE_ARN`
- 通知先のメールアドレスはリポジトリのシークレット `TABTUBE_ALERT_EMAIL`
- GitHub Environments の `dev` を使う。`tabtube-account` は自動デプロイしない（変更したら手元から）

## 確認

```bash
pnpm --filter @tabtube/infra synth      # テンプレートを作るだけ（AWS には触らない）
pnpm --filter @tabtube/infra test       # テンプレートの中身のテスト
pnpm --filter @tabtube/infra cdk diff -c stage=dev
```
