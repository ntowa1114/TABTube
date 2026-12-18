import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { BatchWriteCommand, DynamoDBDocumentClient, ScanCommand } from '@aws-sdk/lib-dynamodb';

type Item = Record<string, unknown> & { PK: string; SK: string };

export interface Writer {
  table: string;
  /** 既存の動画（META・STATS）と名前の索引 */
  scanExisting(): Promise<Map<string, Item>>;
  putAll(items: Item[], onProgress?: (done: number) => void): Promise<void>;
}

const keyOf = (k: { PK: string; SK: string }) => `${k.PK}\n${k.SK}`;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * 6. BatchWriteItem で25件ずつ書く。未処理分は待ってから再試行。
 * テーブルの書き込み容量（WCU）に合わせて間隔を空ける（1項目1KB未満＝1WCU）
 */
export function createWriter(
  table: string,
  options: { endpoint?: string; writesPerSecond: number },
): Writer {
  const doc = DynamoDBDocumentClient.from(
    new DynamoDBClient({ endpoint: options.endpoint, retryMode: 'adaptive', maxAttempts: 10 }),
    { marshallOptions: { removeUndefinedValues: true } },
  );
  return {
    table,
    async scanExisting() {
      // 1件ずつ調べると読み取り容量を使い切るので、テーブルを1回 Scan する（容量はデータの大きさで決まる）
      const found = new Map<string, Item>();
      let startKey: Record<string, unknown> | undefined;
      do {
        const res = await doc.send(
          new ScanCommand({
            TableName: table,
            FilterExpression: 'begins_with(PK, :video) OR begins_with(PK, :name)',
            ProjectionExpression: 'PK, SK, createdBy, artistId',
            ExpressionAttributeValues: { ':video': 'VIDEO#', ':name': 'ARTISTNAME#' },
            ExclusiveStartKey: startKey,
          }),
        );
        for (const item of (res.Items ?? []) as Item[]) found.set(keyOf(item), item);
        startKey = res.LastEvaluatedKey;
      } while (startKey);
      return found;
    },
    async putAll(items, onProgress) {
      let done = 0;
      for (let i = 0; i < items.length; i += 25) {
        const started = Date.now();
        let pending = items.slice(i, i + 25).map((Item) => ({ PutRequest: { Item } }));
        const size = pending.length;
        for (let attempt = 0; pending.length; attempt++) {
          if (attempt > 12) throw new Error('BatchWrite が終わりませんでした');
          const res = await doc.send(new BatchWriteCommand({ RequestItems: { [table]: pending } }));
          pending = (res.UnprocessedItems?.[table] ?? []) as typeof pending;
          if (pending.length) await sleep(250 * 2 ** Math.min(attempt, 5));
        }
        done += size;
        onProgress?.(done);
        const wait = (size / options.writesPerSecond) * 1000 - (Date.now() - started);
        if (wait > 0) await sleep(wait);
      }
    },
  };
}

export const existingKey = keyOf;
