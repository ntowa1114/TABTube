import { Duration, Stack, type StackProps } from 'aws-cdk-lib';
import * as cloudwatch from 'aws-cdk-lib/aws-cloudwatch';
import * as actions from 'aws-cdk-lib/aws-cloudwatch-actions';
import type * as dynamodb from 'aws-cdk-lib/aws-dynamodb';
import * as events from 'aws-cdk-lib/aws-events';
import * as iam from 'aws-cdk-lib/aws-iam';
import * as targets from 'aws-cdk-lib/aws-events-targets';
import * as lambda from 'aws-cdk-lib/aws-lambda';
import { DynamoEventSource } from 'aws-cdk-lib/aws-lambda-event-sources';
import type * as s3 from 'aws-cdk-lib/aws-s3';
import type * as sns from 'aws-cdk-lib/aws-sns';
import type { Construct } from 'constructs';
import type { Stage } from './config';
import { createNodeFunction } from './node-function';

export interface JobsStackProps extends StackProps {
  stage: Stage;
  table: dynamodb.ITable;
  catalogBucket: s3.IBucket;
  alertTopic: sns.ITopic;
}

/** 11-backend-spec.md §7 の定期ジョブ（カタログ生成。YouTube の再取得は P3-7 で足す） */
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
  }
}
