# 0001 AWS サーバーレス構成に移行する

- 状態：採用（2026-12）
- 出典：リポジトリ外の設計書（背景資料）「TABTube 刷新設計書（AWS移行・登録フロー再設計）」

## 背景

旧構成は Vercel（Next.js）＋ Neon（動画）＋ Supabase（認証・お気に入り・プレイリスト）でした。次の問題がありました。

- Supabase の無料プランは、7日間アクセスが少ないとプロジェクトが一時停止し、再開は手動です。停止中はログイン・お気に入り・プレイリストがすべて使えません
- Neon の無料プランは5分アイドルで停止し、初回アクセスが遅れます
- `middleware.ts` が全リクエストで Supabase を呼ぶので、Supabase が遅いと全ページが遅れます

選ぶときの基準は3つです。

1. 放置しても止まらない
2. 個人開発の利用量で月数ドル以内に収まる
3. フロント・API・インフラを TypeScript だけで書ける

## 決定

AWS のサーバーレス構成にそろえます。

| 役割 | 採用 |
| --- | --- |
| 配信 | CloudFront ＋ S3 |
| API | API Gateway HTTP API ＋ Lambda（Node.js 22、arm64、Hono） |
| DB | DynamoDB（[0002](0002-dynamodb-single-table.md)） |
| 認証 | Cognito ユーザープール（Google ログイン） |
| 秘密情報 | SSM Parameter Store |
| 定期実行 | EventBridge Scheduler ＋ Lambda |
| IaC | AWS CDK（TypeScript） |
| CI/CD | GitHub Actions（OIDC で AWS に接続） |

リージョンは東京（ap-northeast-1）です。AWS アカウントは「有料プラン」にして、Always Free 枠の内側で使います。無料プランは6か月でアカウントが閉じ、CloudFront の定額制プランも使えないためです。

## 検討した他の案

- **ECS Fargate**：待機中も課金が続く
- **RDS for PostgreSQL**：最小構成でも月額課金が続く
- **Aurora Serverless v2**：ゼロまで縮小すると再開待ちが出て、今の問題を繰り返す
- **Supabase・Neon の有料化**：止まらなくはなるが、月額の固定費がかかり、DB も2つのまま
- **Terraform・SAM**：アプリと同じ言語で書ける CDK を優先した

## 結果

- 止まりうるのは Lambda の初回起動（数百ミリ秒）だけになります。ページと検索用のカタログは CloudFront から返るので、閲覧には影響しません
- 費用の見込みは月 $0.5 前後で、主に API Gateway です
- AWS の知識（IAM、CDK、CloudWatch）が必要になり、構成要素が増えます
