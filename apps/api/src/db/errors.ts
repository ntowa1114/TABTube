import { TransactionCanceledException } from '@aws-sdk/client-dynamodb';
import { ConditionalCheckFailedException } from '@aws-sdk/client-dynamodb';

/** TransactWrite が条件で失敗したとき、失敗した項目の位置を返す。他の理由なら null */
export function failedConditionIndexes(err: unknown): number[] | null {
  if (!(err instanceof TransactionCanceledException)) return null;
  const reasons = err.CancellationReasons ?? [];
  const failed = reasons
    .map((r, i) => (r.Code === 'ConditionalCheckFailed' ? i : -1))
    .filter((i) => i >= 0);
  return failed.length > 0 ? failed : null;
}

/** 読み書きの容量を使い切った。少し待てば回復する */
export function isThrottled(err: unknown): boolean {
  return (
    err instanceof Error &&
    ['ProvisionedThroughputExceededException', 'ThrottlingException'].includes(err.name)
  );
}

export function isConditionalCheckFailed(err: unknown): boolean {
  return err instanceof ConditionalCheckFailedException;
}
