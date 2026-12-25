import { Annotations, App, Tags } from 'aws-cdk-lib';
import { AccountStack } from './account-stack';
import { ApiStack } from './api-stack';
import { AuthStack } from './auth-stack';
import { DataStack } from './data-stack';
import { JobsStack } from './jobs-stack';
import { isStage, REGION } from './config';
import { OpsStack } from './ops-stack';
import { WebStack } from './web-stack';

export interface BuildAppOptions {
  /** テストから渡す。省略時はコマンドラインの -c から読む */
  context?: Record<string, unknown>;
  /** キーがあれば環境変数 TABTUBE_ALERT_EMAIL より優先する（undefined なら通知先なし） */
  alertEmail?: string;
  /** テスト用：Web の書き出し先（存在しないパスを渡すと配置しない） */
  webOutDir?: string;
  /** 管理画面のパス。キーがあれば環境変数 TABTUBE_ADMIN_PATH より優先する */
  adminPath?: string;
  /** テスト用：管理画面の書き出し先 */
  adminOutDir?: string;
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

  const data = new DataStack(app, `tabtube-${stage}-data`, {
    env,
    stage,
    description: `TABTube ${stage}: DynamoDB table and catalog bucket`,
  });

  // Web の配信元（CloudFront）は WebStack で作るので、その URL は後から context で足す
  const webOrigins = [
    // 手元の Web からログインできるのは dev だけ
    ...(stage === 'dev' ? ['http://localhost:3000'] : []),
    ...((app.node.tryGetContext(`webOrigins:${stage}`) as string[] | undefined) ?? []),
  ];
  if (webOrigins.length === 0) {
    // 最初の1回は URL がまだ決まっていない。ログインできないだけの仮の値で作る
    webOrigins.push('https://pending.invalid');
    Annotations.of(app).addWarning(
      `cdk.json の context に webOrigins:${stage} がないので、まだログインできません`,
    );
  }
  const auth = new AuthStack(app, `tabtube-${stage}-auth`, {
    env,
    stage,
    callbackUrls: webOrigins.map((o) => `${o}/auth/callback/`),
    logoutUrls: webOrigins.map((o) => `${o}/`),
    description: `TABTube ${stage}: Cognito user pool with Google sign-in`,
  });

  const api = new ApiStack(app, `tabtube-${stage}-api`, {
    env,
    stage,
    table: data.table,
    userPool: auth.userPool,
    userPoolClient: auth.client,
    alertTopic: ops.alertTopic,
    description: `TABTube ${stage}: HTTP API and Lambda`,
  });

  const jobs = new JobsStack(app, `tabtube-${stage}-jobs`, {
    env,
    stage,
    table: data.table,
    catalogBucket: data.catalogBucket,
    alertTopic: ops.alertTopic,
    description: `TABTube ${stage}: scheduled jobs (catalog, YouTube refresh)`,
  });

  const web = new WebStack(app, `tabtube-${stage}-web`, {
    env,
    stage,
    httpApi: api.httpApi,
    catalogBucket: data.catalogBucket,
    authDomain: `tabtube-${stage}.auth.${REGION}.amazoncognito.com`,
    // 独自ドメイン。cdk.json の context の "domain:{stage}"（name と hostedZoneId）
    domain: app.node.tryGetContext(`domain:${stage}`) as
      { name: string; hostedZoneId: string } | undefined,
    // cdk.json の context の "searchable:{stage}"。true でも、検索に出すのは独自ドメインだけ
    searchable: app.node.tryGetContext(`searchable:${stage}`) === true,
    webOutDir: options.webOutDir,
    adminPath:
      'adminPath' in options ? options.adminPath : process.env.TABTUBE_ADMIN_PATH || undefined,
    adminOutDir: options.adminOutDir,
    description: `TABTube ${stage}: CloudFront and static site`,
  });

  Tags.of(app).add('app', 'tabtube');
  for (const stack of [ops, data, auth, api, jobs, web]) Tags.of(stack).add('stage', stage);
  return app;
}
