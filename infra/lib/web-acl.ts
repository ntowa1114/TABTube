import * as path from 'node:path';
import { CustomResource, Duration, Stack } from 'aws-cdk-lib';
import * as iam from 'aws-cdk-lib/aws-iam';
import * as lambda from 'aws-cdk-lib/aws-lambda';
import * as logs from 'aws-cdk-lib/aws-logs';
import * as cr from 'aws-cdk-lib/custom-resources';
import { Construct } from 'constructs';
import type { Stage } from './config';
import { repoRoot } from './node-function';

/** IP ごとの回数制限（5分あたり）。11-backend-spec.md §2 の WAF */
export const RATE_LIMITS = { all: 1000, youtubeSearch: 50 } as const;

/**
 * CloudFront 用の WAF のルール。定額プランの無料は5つまで（管理画面の IP 制限 #57 の分を空けておく）。
 * 形は WAFv2 の API（CreateWebACL の Rules）そのまま
 */
export function webAclRules(stage: Stage) {
  const visibility = (name: string) => ({
    SampledRequestsEnabled: true,
    CloudWatchMetricsEnabled: true,
    MetricName: `tabtube-${stage}-${name}`,
  });
  return [
    {
      Name: 'rate-all',
      Priority: 0,
      Action: { Block: {} },
      Statement: {
        RateBasedStatement: {
          Limit: RATE_LIMITS.all,
          AggregateKeyType: 'IP',
          EvaluationWindowSec: 300,
        },
      },
      VisibilityConfig: visibility('rate-all'),
    },
    {
      Name: 'rate-youtube-search',
      Priority: 1,
      Action: { Block: {} },
      Statement: {
        RateBasedStatement: {
          Limit: RATE_LIMITS.youtubeSearch,
          AggregateKeyType: 'IP',
          EvaluationWindowSec: 300,
          ScopeDownStatement: {
            ByteMatchStatement: {
              SearchString: '/api/v1/youtube/',
              FieldToMatch: { UriPath: {} },
              TextTransformations: [{ Priority: 0, Type: 'NONE' }],
              PositionalConstraint: 'STARTS_WITH',
            },
          },
        },
      },
      VisibilityConfig: visibility('rate-youtube-search'),
    },
  ];
}

/**
 * CloudFront 用の Web ACL（us-east-1）。このアカウントは東京以外で CloudFormation を使えないので、
 * 東京のスタックのカスタムリソースから WAF の API を呼んで作る（infra/lambda/web-acl）
 */
export class CloudFrontWebAcl extends Construct {
  readonly arn: string;

  constructor(scope: Construct, id: string, props: { stage: Stage }) {
    super(scope, id);
    const name = `tabtube-${props.stage}`;
    const account = Stack.of(this).account;

    const onEvent = new lambda.Function(this, 'Handler', {
      functionName: `tabtube-${props.stage}-web-acl`,
      runtime: lambda.Runtime.NODEJS_22_X,
      architecture: lambda.Architecture.ARM_64,
      handler: 'index.handler',
      code: lambda.Code.fromAsset(path.join(repoRoot, 'infra/lambda/web-acl')),
      timeout: Duration.minutes(1),
      logGroup: new logs.LogGroup(this, 'HandlerLogs', {
        logGroupName: `/aws/lambda/tabtube-${props.stage}-web-acl`,
        retention: logs.RetentionDays.ONE_MONTH,
      }),
    });
    onEvent.addToRolePolicy(
      new iam.PolicyStatement({
        actions: [
          'wafv2:CreateWebACL',
          'wafv2:GetWebACL',
          'wafv2:UpdateWebACL',
          'wafv2:DeleteWebACL',
        ],
        resources: [`arn:aws:wafv2:us-east-1:${account}:global/webacl/${name}/*`],
      }),
    );
    // 作った直後の応答に失敗したとき、名前で探し直す。一覧は対象を絞れない
    onEvent.addToRolePolicy(
      new iam.PolicyStatement({ actions: ['wafv2:ListWebACLs'], resources: ['*'] }),
    );

    const provider = new cr.Provider(this, 'Provider', { onEventHandler: onEvent });
    const acl = new CustomResource(this, 'Resource', {
      serviceToken: provider.serviceToken,
      resourceType: 'Custom::CloudFrontWebAcl',
      properties: {
        Config: JSON.stringify({
          name,
          // WAF の説明は英数字と一部の記号だけ使える
          description: `TABTube ${props.stage} rate limits per IP`,
          rules: webAclRules(props.stage),
        }),
      },
    });
    this.arn = acl.getAttString('Arn');
  }
}
