import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient } from '@aws-sdk/lib-dynamodb';

export interface Db {
  doc: DynamoDBDocumentClient;
  table: string;
}

/** endpoint を渡すと DynamoDB Local などに向ける（テスト用） */
export function createDb(table: string, endpoint?: string): Db {
  const client = new DynamoDBClient(
    endpoint
      ? {
          endpoint,
          region: 'ap-northeast-1',
          credentials: { accessKeyId: 'local', secretAccessKey: 'local' },
        }
      : {},
  );
  const doc = DynamoDBDocumentClient.from(client, {
    marshallOptions: { removeUndefinedValues: true },
  });
  return { doc, table };
}
