import { Match, Template } from 'aws-cdk-lib/assertions';
import { describe, expect, it } from 'vitest';
import { buildApp } from '../lib/app';

const REPO = 'ntowa1114/TABTube';

function synth(context: Record<string, unknown> = {}, alertEmail?: string) {
  const app = buildApp({ context: { githubRepo: REPO, ...context }, alertEmail });
  return app.synth();
}

function template(stackName: string, context?: Record<string, unknown>, alertEmail?: string) {
  const assembly = synth(context, alertEmail);
  return Template.fromJSON(assembly.getStackByName(stackName).template as object);
}

describe('AccountStack', () => {
  const t = template('tabtube-account', {}, 'alerts@example.com');

  it('GitHub の OIDC プロバイダー', () => {
    t.resourceCountIs('AWS::IAM::OIDCProvider', 1);
  });

  it('デプロイ用ロールは main と dev/prod の Environment だけが引き受けられる', () => {
    t.hasResourceProperties('AWS::IAM::Role', {
      RoleName: 'tabtube-github-deploy',
      AssumeRolePolicyDocument: {
        Statement: [
          Match.objectLike({
            Action: 'sts:AssumeRoleWithWebIdentity',
            Condition: {
              StringEquals: { 'token.actions.githubusercontent.com:aud': 'sts.amazonaws.com' },
              StringLike: {
                'token.actions.githubusercontent.com:sub': [
                  `repo:${REPO}:ref:refs/heads/main`,
                  `repo:${REPO}:environment:dev`,
                  `repo:${REPO}:environment:prod`,
                ],
              },
            },
          }),
        ],
      },
    });
  });

  it('デプロイ用ロール自体は cdk のロールを引き受けるだけ', () => {
    const policies = t.findResources('AWS::IAM::Policy');
    const actions = Object.values(policies).flatMap((p) =>
      (
        p as { Properties: { PolicyDocument: { Statement: { Action: string | string[] }[] } } }
      ).Properties.PolicyDocument.Statement.flatMap((s) => s.Action),
    );
    expect(actions.sort()).toEqual(
      ['cloudformation:DescribeStacks', 'sts:AssumeRole', 'sts:TagSession'].sort(),
    );
  });

  it('予算は月 $10、$5・$10 の実績と $10 の予測で通知', () => {
    t.hasResourceProperties('AWS::Budgets::Budget', {
      Budget: { BudgetLimit: { Amount: 10, Unit: 'USD' }, TimeUnit: 'MONTHLY' },
      NotificationsWithSubscribers: [
        Match.objectLike({
          Notification: Match.objectLike({ NotificationType: 'ACTUAL', Threshold: 50 }),
        }),
        Match.objectLike({
          Notification: Match.objectLike({ NotificationType: 'ACTUAL', Threshold: 100 }),
        }),
        Match.objectLike({
          Notification: Match.objectLike({ NotificationType: 'FORECASTED', Threshold: 100 }),
        }),
      ],
    });
  });
});

describe('OpsStack', () => {
  it('dev の通知トピックとメールの購読', () => {
    const t = template('tabtube-dev-ops', {}, 'alerts@example.com');
    t.hasResourceProperties('AWS::SNS::Topic', { TopicName: 'tabtube-dev-alerts' });
    t.hasResourceProperties('AWS::SNS::Subscription', { Protocol: 'email' });
  });

  it('prod も作れる', () => {
    const t = template('tabtube-prod-ops', { stage: 'prod' });
    t.hasResourceProperties('AWS::SNS::Topic', { TopicName: 'tabtube-prod-alerts' });
    t.resourceCountIs('AWS::SNS::Subscription', 0);
  });

  it('不正な stage はエラー', () => {
    expect(() => synth({ stage: 'staging' })).toThrow(/dev か prod/);
  });
});
