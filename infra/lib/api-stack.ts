import { CfnOutput, Duration, Stack, type StackProps } from 'aws-cdk-lib';
import * as apigw from 'aws-cdk-lib/aws-apigatewayv2';
import { HttpJwtAuthorizer } from 'aws-cdk-lib/aws-apigatewayv2-authorizers';
import { HttpLambdaIntegration } from 'aws-cdk-lib/aws-apigatewayv2-integrations';
import * as cloudwatch from 'aws-cdk-lib/aws-cloudwatch';
import * as iam from 'aws-cdk-lib/aws-iam';
import * as actions from 'aws-cdk-lib/aws-cloudwatch-actions';
import type * as cognito from 'aws-cdk-lib/aws-cognito';
import type * as dynamodb from 'aws-cdk-lib/aws-dynamodb';
import type * as sns from 'aws-cdk-lib/aws-sns';
import type { Construct } from 'constructs';
import { youtubeKeyParamName, type Stage } from './config';
import { createNodeFunction } from './node-function';

export interface ApiStackProps extends StackProps {
  stage: Stage;
  table: dynamodb.ITable;
  userPool: cognito.IUserPool;
  userPoolClient: cognito.IUserPoolClient;
  alertTopic: sns.ITopic;
}

/** 11-backend-spec.md §2（ApiStack）と §5 */
export class ApiStack extends Stack {
  readonly httpApi: apigw.HttpApi;

  constructor(scope: Construct, id: string, props: ApiStackProps) {
    super(scope, id, props);
    const { stage } = props;

    const youtubeKeyParam = youtubeKeyParamName(stage);

    const fn = createNodeFunction(this, 'ApiFunction', {
      functionName: `tabtube-${stage}-api`,
      entry: 'apps/api/src/lambda.ts',
      logGroupId: 'ApiLogs',
      environment: {
        STAGE: stage,
        TABLE_NAME: props.table.tableName,
        USER_POOL_ID: props.userPool.userPoolId,
        USER_POOL_CLIENT_ID: props.userPoolClient.userPoolClientId,
        YOUTUBE_API_KEY_PARAM: youtubeKeyParam,
        ALERT_TOPIC_ARN: props.alertTopic.topicArn,
      },
    });
    props.table.grantReadWriteData(fn);
    // 通報を管理者に知らせる
    props.alertTopic.grantPublish(fn);
    // アカウント削除（Cognito のユーザーを消す）
    fn.addToRolePolicy(
      new iam.PolicyStatement({
        actions: ['cognito-idp:AdminDeleteUser', 'cognito-idp:ListUsers'],
        resources: [props.userPool.userPoolArn],
      }),
    );
    // YouTube の API キー（SSM の SecureString。AWS 管理キー aws/ssm で暗号化）
    fn.addToRolePolicy(
      new iam.PolicyStatement({
        actions: ['ssm:GetParameter'],
        resources: [
          `arn:${this.partition}:ssm:${this.region}:${this.account}:parameter${youtubeKeyParam}`,
        ],
      }),
    );
    fn.addToRolePolicy(
      new iam.PolicyStatement({
        actions: ['kms:Decrypt'],
        resources: ['*'],
        conditions: { StringEquals: { 'kms:ViaService': `ssm.${this.region}.amazonaws.com` } },
      }),
    );

    const authorizer = new HttpJwtAuthorizer(
      'CognitoAuthorizer',
      `https://cognito-idp.${this.region}.amazonaws.com/${props.userPool.userPoolId}`,
      // アクセストークンには aud がなく client_id が入る。API Gateway は client_id もここで照合する
      { jwtAudience: [props.userPoolClient.userPoolClientId] },
    );
    const integration = new HttpLambdaIntegration('ApiIntegration', fn);

    this.httpApi = new apigw.HttpApi(this, 'HttpApi', {
      apiName: `tabtube-${stage}-api`,
      // dev だけ、ローカルの Web（localhost:3000）から直接呼べるようにする
      corsPreflight:
        stage === 'dev'
          ? {
              allowOrigins: ['http://localhost:3000'],
              allowMethods: [apigw.CorsHttpMethod.ANY],
              allowHeaders: ['authorization', 'content-type'],
              maxAge: Duration.hours(1),
            }
          : undefined,
    });

    // 既定はすべて JWT 必須。認証がいらない・任意のルートだけ個別に外す
    this.httpApi.addRoutes({
      path: '/api/v1/{proxy+}',
      methods: [
        apigw.HttpMethod.GET,
        apigw.HttpMethod.POST,
        apigw.HttpMethod.PUT,
        apigw.HttpMethod.PATCH,
        apigw.HttpMethod.DELETE,
      ],
      integration,
      authorizer,
    });
    // 認証が任意のルート（オーソライザーなし。トークンがあれば Lambda で検証する）
    for (const path of ['/api/v1/health', '/api/v1/playlists/{id}']) {
      this.httpApi.addRoutes({ path, methods: [apigw.HttpMethod.GET], integration });
    }

    // 流量制限（ステージ全体）
    const defaultStage = this.httpApi.defaultStage?.node.defaultChild as apigw.CfnStage;
    defaultStage.defaultRouteSettings = { throttlingRateLimit: 20, throttlingBurstLimit: 40 };

    // アラーム → 通知トピック
    const alarmAction = new actions.SnsAction(props.alertTopic);
    new cloudwatch.Alarm(this, 'LambdaErrors', {
      alarmName: `tabtube-${stage}-api-lambda-errors`,
      metric: fn.metricErrors({ period: Duration.minutes(5), statistic: 'Sum' }),
      threshold: 1,
      evaluationPeriods: 1,
      treatMissingData: cloudwatch.TreatMissingData.NOT_BREACHING,
    }).addAlarmAction(alarmAction);
    new cloudwatch.Alarm(this, 'Api5xx', {
      alarmName: `tabtube-${stage}-api-5xx`,
      metric: this.httpApi.metricServerError({ period: Duration.minutes(5), statistic: 'Sum' }),
      threshold: 1,
      evaluationPeriods: 1,
      treatMissingData: cloudwatch.TreatMissingData.NOT_BREACHING,
    }).addAlarmAction(alarmAction);

    new CfnOutput(this, 'ApiUrl', { value: this.httpApi.apiEndpoint });
  }
}
