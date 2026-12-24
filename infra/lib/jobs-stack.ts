import { Duration, Stack, TimeZone, type StackProps } from 'aws-cdk-lib';
import * as cloudwatch from 'aws-cdk-lib/aws-cloudwatch';
import * as actions from 'aws-cdk-lib/aws-cloudwatch-actions';
import type * as dynamodb from 'aws-cdk-lib/aws-dynamodb';
import * as events from 'aws-cdk-lib/aws-events';
import * as iam from 'aws-cdk-lib/aws-iam';
import * as targets from 'aws-cdk-lib/aws-events-targets';
import * as lambda from 'aws-cdk-lib/aws-lambda';
import { DynamoEventSource } from 'aws-cdk-lib/aws-lambda-event-sources';
import type * as s3 from 'aws-cdk-lib/aws-s3';
import * as scheduler from 'aws-cdk-lib/aws-scheduler';
import * as schedulerTargets from 'aws-cdk-lib/aws-scheduler-targets';
import type * as sns from 'aws-cdk-lib/aws-sns';
import type { Construct } from 'constructs';
import { youtubeKeyParamName, type Stage } from './config';
import { createNodeFunction } from './node-function';

export interface JobsStackProps extends StackProps {
  stage: Stage;
  table: dynamodb.ITable;
  catalogBucket: s3.IBucket;
  alertTopic: sns.ITopic;
}

/** 11-backend-spec.md §7 の定期ジョブ（カタログ生成、YouTube の再取得、チャンネルからの取り込み） */
export class JobsStack extends Stack {
  constructor(scope: Construct, id: string, props: JobsStackProps) {
    super(scope, id, props);
    const { stage } = props;

    const catalogFn = createNodeFunction(this, 'CatalogFunction', {
      functionName: `tabtube-${stage}-catalog`,
      entry: 'apps/api/src/jobs/catalog-handler.ts',
      memorySize: 1024,
      timeout: Duration.minutes(2),
      environment: {
        TABLE_NAME: props.table.tableName,
        CATALOG_BUCKET: props.catalogBucket.bucketName,
      },
    });
    props.table.grantReadData(catalogFn);
    props.catalogBucket.grantReadWrite(catalogFn, 'catalog/*');
    catalogFn.addToRolePolicy(
      new iam.PolicyStatement({
        actions: ['s3:PutObjectTagging'],
        resources: [props.catalogBucket.arnForObjects('catalog/*')],
      }),
    );

    // 動画・アーティストの META が変わったら、30秒まとめてから作り直す（お気に入り数は毎時で反映）
    catalogFn.addEventSource(
      new DynamoEventSource(props.table, {
        startingPosition: lambda.StartingPosition.LATEST,
        batchSize: 100,
        maxBatchingWindow: Duration.seconds(30),
        retryAttempts: 2,
        bisectBatchOnError: false,
        filters: [
          lambda.FilterCriteria.filter({
            dynamodb: {
              Keys: {
                PK: { S: lambda.FilterRule.beginsWith('VIDEO#') },
                SK: { S: lambda.FilterRule.isEqual('META') },
              },
            },
          }),
          lambda.FilterCriteria.filter({
            dynamodb: {
              Keys: {
                PK: { S: lambda.FilterRule.beginsWith('ARTIST#') },
                SK: { S: lambda.FilterRule.isEqual('META') },
              },
            },
          }),
        ],
      }),
    );

    new events.Rule(this, 'CatalogHourly', {
      ruleName: `tabtube-${stage}-catalog-hourly`,
      schedule: events.Schedule.rate(Duration.hours(1)),
      targets: [new targets.LambdaFunction(catalogFn, { retryAttempts: 2 })],
    });

    new cloudwatch.Alarm(this, 'CatalogErrors', {
      alarmName: `tabtube-${stage}-catalog-errors`,
      metric: catalogFn.metricErrors({ period: Duration.minutes(5), statistic: 'Sum' }),
      threshold: 1,
      evaluationPeriods: 1,
      treatMissingData: cloudwatch.TreatMissingData.NOT_BREACHING,
    }).addAlarmAction(new actions.SnsAction(props.alertTopic));

    // ---- YouTube の再取得（毎日 4:00 JST） ----
    const youtubeKeyParam = youtubeKeyParamName(stage);
    const refreshFn = createNodeFunction(this, 'RefreshFunction', {
      functionName: `tabtube-${stage}-refresh`,
      entry: 'apps/api/src/jobs/refresh-handler.ts',
      timeout: Duration.minutes(10),
      environment: {
        TABLE_NAME: props.table.tableName,
        YOUTUBE_API_KEY_PARAM: youtubeKeyParam,
      },
    });
    props.table.grantReadWriteData(refreshFn);
    this.grantYouTubeKey(refreshFn, youtubeKeyParam);

    new scheduler.Schedule(this, 'RefreshDaily', {
      scheduleName: `tabtube-${stage}-refresh-daily`,
      schedule: scheduler.ScheduleExpression.cron({
        minute: '0',
        hour: '4',
        timeZone: TimeZone.ASIA_TOKYO,
      }),
      target: new schedulerTargets.LambdaInvoke(refreshFn, { retryAttempts: 1 }),
    });

    new cloudwatch.Alarm(this, 'RefreshErrors', {
      alarmName: `tabtube-${stage}-refresh-errors`,
      metric: refreshFn.metricErrors({ period: Duration.hours(1), statistic: 'Sum' }),
      threshold: 1,
      evaluationPeriods: 1,
      treatMissingData: cloudwatch.TreatMissingData.NOT_BREACHING,
    }).addAlarmAction(new actions.SnsAction(props.alertTopic));

    // ---- チャンネルからの取り込み（毎日 6:00 JST。ADR 0004） ----
    const ingestFn = createNodeFunction(this, 'IngestFunction', {
      functionName: `tabtube-${stage}-ingest`,
      entry: 'apps/api/src/jobs/ingest-handler.ts',
      // リリース前に手動で数千本を入れるときに、書き込みの速さを抑えて流すため
      timeout: Duration.minutes(15),
      environment: {
        TABLE_NAME: props.table.tableName,
        YOUTUBE_API_KEY_PARAM: youtubeKeyParam,
        INGEST_DAILY_LIMIT: '30',
        // prod はテーブルの上限（毎秒50。A-15）、dev はプロビジョンドの 5 WCU に収める
        INGEST_WRITE_UNITS: stage === 'prod' ? '40' : '4',
      },
    });
    // Lambda の非同期の呼び出しは、失敗すると既定で2回やり直す。途中まで登録してから失敗すると、
    // やり直しで1日の上限を超えて登録してしまうので、やり直さない（翌日に続きから進む）
    ingestFn.configureAsyncInvoke({ retryAttempts: 0 });
    props.table.grantReadWriteData(ingestFn);
    this.grantYouTubeKey(ingestFn, youtubeKeyParam);

    new scheduler.Schedule(this, 'IngestDaily', {
      scheduleName: `tabtube-${stage}-ingest-daily`,
      schedule: scheduler.ScheduleExpression.cron({
        minute: '0',
        hour: '6',
        timeZone: TimeZone.ASIA_TOKYO,
      }),
      // 失敗しても翌日に続きから進むので、やり直さない
      target: new schedulerTargets.LambdaInvoke(ingestFn, { retryAttempts: 0 }),
    });

    new cloudwatch.Alarm(this, 'IngestErrors', {
      alarmName: `tabtube-${stage}-ingest-errors`,
      metric: ingestFn.metricErrors({ period: Duration.hours(1), statistic: 'Sum' }),
      threshold: 1,
      evaluationPeriods: 1,
      treatMissingData: cloudwatch.TreatMissingData.NOT_BREACHING,
    }).addAlarmAction(new actions.SnsAction(props.alertTopic));
  }

  /** SSM の YouTube の API キー（SecureString）を読めるようにする */
  private grantYouTubeKey(fn: lambda.IFunction, param: string) {
    fn.addToRolePolicy(
      new iam.PolicyStatement({
        actions: ['ssm:GetParameter'],
        resources: [`arn:${this.partition}:ssm:${this.region}:${this.account}:parameter${param}`],
      }),
    );
    fn.addToRolePolicy(
      new iam.PolicyStatement({
        actions: ['kms:Decrypt'],
        resources: ['*'],
        conditions: { StringEquals: { 'kms:ViaService': `ssm.${this.region}.amazonaws.com` } },
      }),
    );
  }
}
