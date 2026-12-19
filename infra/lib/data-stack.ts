import { CfnOutput, Duration, RemovalPolicy, Stack, type StackProps } from 'aws-cdk-lib';
import * as dynamodb from 'aws-cdk-lib/aws-dynamodb';
import * as iam from 'aws-cdk-lib/aws-iam';
import * as s3 from 'aws-cdk-lib/aws-s3';
import type { Construct } from 'constructs';
import type { Stage } from './config';

export interface DataStackProps extends StackProps {
  stage: Stage;
}

/** 11-backend-spec.md §3（DynamoDB）と §4（カタログのバケット） */
export class DataStack extends Stack {
  readonly table: dynamodb.Table;
  readonly catalogBucket: s3.Bucket;

  constructor(scope: Construct, id: string, props: DataStackProps) {
    super(scope, id, props);
    const isProd = props.stage === 'prod';
    const removalPolicy = isProd ? RemovalPolicy.RETAIN : RemovalPolicy.DESTROY;

    // dev は無料枠（25 RCU / 25 WCU）に収まるプロビジョンド。
    // prod はオンデマンド。管理画面とカタログ作成がテーブル全体を読む（1回 約175 RCU）ので、
    // プロビジョンドの 5〜10 では続けて使うと失敗する。大量アクセスで料金が膨らまないよう、毎秒の上限を付ける
    const capacity = isProd
      ? { maxReadRequestUnits: 300, maxWriteRequestUnits: 50 }
      : { readCapacity: 5, writeCapacity: 5 };
    this.table = new dynamodb.Table(this, 'Table', {
      tableName: `tabtube-${props.stage}`,
      partitionKey: { name: 'PK', type: dynamodb.AttributeType.STRING },
      sortKey: { name: 'SK', type: dynamodb.AttributeType.STRING },
      billingMode: isProd ? dynamodb.BillingMode.PAY_PER_REQUEST : dynamodb.BillingMode.PROVISIONED,
      ...capacity,
      stream: dynamodb.StreamViewType.NEW_AND_OLD_IMAGES,
      timeToLiveAttribute: 'ttl',
      pointInTimeRecoverySpecification: { pointInTimeRecoveryEnabled: true },
      deletionProtection: isProd,
      removalPolicy,
    });
    this.table.addGlobalSecondaryIndex({
      indexName: 'GSI1',
      partitionKey: { name: 'GSI1PK', type: dynamodb.AttributeType.STRING },
      sortKey: { name: 'GSI1SK', type: dynamodb.AttributeType.STRING },
      ...capacity,
    });

    this.catalogBucket = new s3.Bucket(this, 'CatalogBucket', {
      blockPublicAccess: s3.BlockPublicAccess.BLOCK_ALL,
      encryption: s3.BucketEncryption.S3_MANAGED,
      enforceSSL: true,
      removalPolicy,
      autoDeleteObjects: !isProd,
      lifecycleRules: [
        {
          // カタログ生成ジョブが、新しい版に置き換わった古いファイルにこのタグを付ける
          id: 'expire-superseded-catalogs',
          prefix: 'catalog/',
          tagFilters: { superseded: 'true' },
          expiration: Duration.days(7),
        },
      ],
    });

    // CloudFront（WebStack）から読めるようにする。WebStack の配信を名指しすると
    // Data ↔ Web の循環参照になるので、このアカウントの CloudFront 全体を条件にする
    this.catalogBucket.addToResourcePolicy(
      new iam.PolicyStatement({
        actions: ['s3:GetObject'],
        resources: [this.catalogBucket.arnForObjects('catalog/*')],
        principals: [new iam.ServicePrincipal('cloudfront.amazonaws.com')],
        conditions: {
          StringLike: {
            'AWS:SourceArn': `arn:${this.partition}:cloudfront::${this.account}:distribution/*`,
          },
        },
      }),
    );

    new CfnOutput(this, 'TableName', { value: this.table.tableName });
    new CfnOutput(this, 'CatalogBucketName', { value: this.catalogBucket.bucketName });
  }
}
