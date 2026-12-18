import { CfnOutput, Duration, Stack, type StackProps } from 'aws-cdk-lib';
import * as budgets from 'aws-cdk-lib/aws-budgets';
import * as iam from 'aws-cdk-lib/aws-iam';
import type { Construct } from 'constructs';

export interface AccountStackProps extends StackProps {
  /** owner/repo */
  githubRepo: string;
  /** 予算アラートの送り先。未指定なら通知先なしで作る（synth の確認用） */
  alertEmail?: string;
  /** 月の予算（USD）。半分と全額で通知する */
  monthlyBudgetUsd?: number;
}

/**
 * アカウントに1つだけ作るもの（dev・prod で共有）。
 * - GitHub Actions 用の OIDC プロバイダーとデプロイ用ロール
 * - AWS Budgets（予算はアカウント全体で数えるので、ステージごとには作らない）
 */
export class AccountStack extends Stack {
  constructor(scope: Construct, id: string, props: AccountStackProps) {
    super(scope, id, props);

    // ---- GitHub Actions（OIDC） ----
    const provider = new iam.OidcProviderNative(this, 'GitHubOidc', {
      url: 'https://token.actions.githubusercontent.com',
      clientIds: ['sts.amazonaws.com'],
    });

    // main ブランチと、GitHub Environments（dev / prod）を使うジョブだけが引き受けられる
    const deployRole = new iam.Role(this, 'GitHubDeployRole', {
      roleName: 'tabtube-github-deploy',
      description: 'Assumed by GitHub Actions to deploy TABTube with CDK',
      maxSessionDuration: Duration.hours(1),
      assumedBy: new iam.WebIdentityPrincipal(provider.oidcProviderArn, {
        StringEquals: {
          'token.actions.githubusercontent.com:aud': 'sts.amazonaws.com',
        },
        StringLike: {
          'token.actions.githubusercontent.com:sub': [
            `repo:${props.githubRepo}:ref:refs/heads/main`,
            `repo:${props.githubRepo}:environment:dev`,
            `repo:${props.githubRepo}:environment:prod`,
          ],
        },
      }),
    });

    // 実際の変更は cdk bootstrap が作るロール経由で行う（このロール自体には権限を持たせない）
    deployRole.addToPolicy(
      new iam.PolicyStatement({
        actions: ['sts:AssumeRole', 'sts:TagSession'],
        resources: [`arn:${this.partition}:iam::${this.account}:role/cdk-*`],
      }),
    );
    // デプロイ後にスタックの出力（バケット名・ディストリビューションID）を読むため
    deployRole.addToPolicy(
      new iam.PolicyStatement({
        actions: ['cloudformation:DescribeStacks'],
        resources: [`arn:${this.partition}:cloudformation:*:${this.account}:stack/tabtube-*/*`],
      }),
    );

    new CfnOutput(this, 'GitHubDeployRoleArn', { value: deployRole.roleArn });

    // ---- 予算アラート ----
    const limit = props.monthlyBudgetUsd ?? 10;
    const subscribers = props.alertEmail
      ? [{ subscriptionType: 'EMAIL', address: props.alertEmail }]
      : [];
    const notify = (
      notificationType: 'ACTUAL' | 'FORECASTED',
      threshold: number,
    ): budgets.CfnBudget.NotificationWithSubscribersProperty => ({
      notification: {
        notificationType,
        comparisonOperator: 'GREATER_THAN',
        threshold,
        thresholdType: 'PERCENTAGE',
      },
      subscribers,
    });

    new budgets.CfnBudget(this, 'MonthlyBudget', {
      budget: {
        // 名前を固定すると、通知の追加など作り直しが必要な変更で同名の衝突が起きるので付けない
        budgetType: 'COST',
        timeUnit: 'MONTHLY',
        budgetLimit: { amount: limit, unit: 'USD' },
      },
      // 実績が $5（50%）・$10（100%）を超えたとき、月末の予測が $10 を超えそうなとき
      notificationsWithSubscribers: subscribers.length
        ? [notify('ACTUAL', 50), notify('ACTUAL', 100), notify('FORECASTED', 100)]
        : undefined,
    });
  }
}
