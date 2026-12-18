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

export function isConditionalCheckFailed(err: unknown): boolean {
  return err instanceof ConditionalCheckFailedException;
}
