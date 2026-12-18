import {
  CreateTableCommand,
  DeleteTableCommand,
  DynamoDBClient,
  waitUntilTableExists,
} from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient } from '@aws-sdk/lib-dynamodb';
import type { Db } from '../../src/db/client';

/**
 * テスト用のテーブルを作る。本物と同じ動き（トランザクション・条件付き書き込み）を確かめるため、
 * DynamoDB をまねた自作の偽物は使わない。
 * - DYNAMODB_ENDPOINT があれば、そこ（CI の DynamoDB Local）に作る
 * - TABTUBE_IT_AWS=1 なら、AWS（AWS_PROFILE のアカウント）に一時テーブルを作って最後に消す
 * - どちらもなければ null（DB を使うテストは飛ばす）
 */
export async function setupTestDb(): Promise<{ db: Db; teardown: () => Promise<void> } | null> {
  const endpoint = process.env.DYNAMODB_ENDPOINT;
  const useAws = process.env.TABTUBE_IT_AWS === '1';
  if (!endpoint && !useAws) return null;

  const client = new DynamoDBClient(
    endpoint
      ? {
          endpoint,
          region: 'ap-northeast-1',
          credentials: { accessKeyId: 'local', secretAccessKey: 'local' },
        }
      : { region: 'ap-northeast-1' },
  );
  const table = `tabtube-it-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  await client.send(
    new CreateTableCommand({
      TableName: table,
      BillingMode: 'PAY_PER_REQUEST',
      AttributeDefinitions: [
        { AttributeName: 'PK', AttributeType: 'S' },
        { AttributeName: 'SK', AttributeType: 'S' },
        { AttributeName: 'GSI1PK', AttributeType: 'S' },
        { AttributeName: 'GSI1SK', AttributeType: 'S' },
      ],
      KeySchema: [
        { AttributeName: 'PK', KeyType: 'HASH' },
        { AttributeName: 'SK', KeyType: 'RANGE' },
      ],
      GlobalSecondaryIndexes: [
        {
          IndexName: 'GSI1',
          KeySchema: [
            { AttributeName: 'GSI1PK', KeyType: 'HASH' },
            { AttributeName: 'GSI1SK', KeyType: 'RANGE' },
          ],
          Projection: { ProjectionType: 'ALL' },
        },
      ],
      Tags: [
        { Key: 'app', Value: 'tabtube' },
        { Key: 'purpose', Value: 'test' },
      ],
    }),
  );
  await waitUntilTableExists({ client, maxWaitTime: 120 }, { TableName: table });

  const doc = DynamoDBDocumentClient.from(client, {
    marshallOptions: { removeUndefinedValues: true },
  });
  return {
    db: { doc, table },
    teardown: async () => {
      await client.send(new DeleteTableCommand({ TableName: table }));
    },
  };
}
