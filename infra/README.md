# infra（AWS CDK）

仕様は [`decide_docs/11-backend-spec.md`](../decide_docs/11-backend-spec.md) の §2 です。

| スタック | 作る単位 | 中身 |
| --- | --- | --- |
| `tabtube-account` | アカウントに1つ | GitHub Actions 用の OIDC プロバイダーとデプロイ用ロール（`tabtube-github-deploy`）、予算アラート（月 $10。$5・$10 の実績と $10 の予測で通知） |
| `tabtube-{stage}-ops` | dev・prod ごと | 通知用の SNS トピック（`tabtube-{stage}-alerts`） |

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

## デプロイ

通知先のメールアドレスは公開リポジトリに書かず、環境変数で渡します。

```bash
export AWS_PROFILE=tabtube
export TABTUBE_ALERT_EMAIL=<通知を受け取るアドレス>

pnpm --filter @tabtube/infra cdk deploy tabtube-account
pnpm --filter @tabtube/infra cdk deploy -c stage=dev 'tabtube-dev-*'
```

デプロイ後、AWS から「Subscription Confirmation」のメールが届くので、リンクを押して購読を有効にします。

## 確認

```bash
pnpm --filter @tabtube/infra synth      # テンプレートを作るだけ（AWS には触らない）
pnpm --filter @tabtube/infra test       # テンプレートの中身のテスト
pnpm --filter @tabtube/infra cdk diff -c stage=dev
```
