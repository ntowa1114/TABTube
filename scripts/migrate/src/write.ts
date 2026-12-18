import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { BatchGetCommand, BatchWriteCommand, DynamoDBDocumentClient } from '@aws-sdk/lib-dynamodb';

type Item = Record<string, unknown> & { PK: string; SK: string };

export interface Writer {
  table: string;
  getExisting(keys: { PK: string; SK: string }[], projection: string): Promise<Map<string, Item>>;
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
    async getExisting(keys, projection) {
      const found = new Map<string, Item>();
      for (let i = 0; i < keys.length; i += 100) {
        let pending: Record<string, unknown>[] = keys.slice(i, i + 100);
        for (let attempt = 0; pending.length; attempt++) {
          const res = await doc.send(
            new BatchGetCommand({
              RequestItems: {
                [table]: {
                  Keys: pending,
                  ProjectionExpression: projection,
                  ExpressionAttributeNames: projection.includes('#')
                    ? Object.fromEntries(
                        projection
                          .split(',')
                          .map((p) => p.trim())
                          .filter((p) => p.startsWith('#'))
                          .map((p) => [p, p.slice(1)]),
                      )
                    : undefined,
                },
              },
            }),
          );
          for (const item of (res.Responses?.[table] ?? []) as Item[]) found.set(keyOf(item), item);
          pending = (res.UnprocessedKeys?.[table]?.Keys ?? []) as Record<string, unknown>[];
          if (pending.length) await sleep(200 * 2 ** Math.min(attempt, 5));
        }
      }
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
