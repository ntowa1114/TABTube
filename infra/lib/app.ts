import { App, Tags } from 'aws-cdk-lib';
import { AccountStack } from './account-stack';
import { isStage, REGION } from './config';
import { OpsStack } from './ops-stack';

export interface BuildAppOptions {
  /** テストから渡す。省略時はコマンドラインの -c から読む */
  context?: Record<string, unknown>;
  /** キーがあれば環境変数 TABTUBE_ALERT_EMAIL より優先する（undefined なら通知先なし） */
  alertEmail?: string;
}

/**
 * スタックの組み立て。
 *   pnpm --filter @tabtube/infra cdk deploy tabtube-account
 *   pnpm --filter @tabtube/infra cdk deploy -c stage=dev 'tabtube-dev-*'
 * 通知先のメールアドレスは公開リポジトリに書かず、環境変数 TABTUBE_ALERT_EMAIL で渡す。
 */
export function buildApp(options: BuildAppOptions = {}): App {
  const app = new App({ context: options.context });

  const stage = app.node.tryGetContext('stage') ?? 'dev';
  if (!isStage(stage)) throw new Error(`stage は dev か prod です（指定：${String(stage)}）`);

  const githubRepo = app.node.tryGetContext('githubRepo') as string | undefined;
  if (!githubRepo) throw new Error('cdk.json の context に githubRepo がありません');

  // テストでは options で明示し、環境変数の値を混ぜない
  const alertEmail = 'alertEmail' in options ? options.alertEmail : process.env.TABTUBE_ALERT_EMAIL;
  const env = { account: process.env.CDK_DEFAULT_ACCOUNT, region: REGION };

  new AccountStack(app, 'tabtube-account', {
    env,
    githubRepo,
    alertEmail,
    description: 'TABTube account-wide resources (GitHub OIDC, budget alerts)',
  });

  const ops = new OpsStack(app, `tabtube-${stage}-ops`, {
    env,
    stage,
    alertEmail,
    description: `TABTube ${stage}: notifications`,
  });

  Tags.of(app).add('app', 'tabtube');
  for (const stack of [ops]) Tags.of(stack).add('stage', stage);
  return app;
}
