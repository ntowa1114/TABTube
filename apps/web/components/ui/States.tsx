import type { ReactNode } from 'react';
import { copy } from '@/lib/copy';
import { cx } from '@/lib/cx';
import { Button } from './Button';

/** 中身と同じ形の灰色の面。大きさは className で渡す */
export function Skeleton({ className }: { className?: string }) {
  return <div aria-hidden className={cx('tt-skeleton rounded-control bg-surface', className)} />;
}

/** 空の状態：なぜ空なのかと、次に何をすればよいか */
export function EmptyState({
  title,
  children,
  action,
}: {
  title: string;
  children?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="rounded-control border border-border bg-surface p-5">
      <p className="text-item font-bold">{title}</p>
      {children && <div className="mt-1 text-body text-muted">{children}</div>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

/** 失敗した場所のすぐ下に出すエラー。入力した内容は消さないこと */
export function InlineError({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div role="alert" className="flex flex-wrap items-center gap-x-3 gap-y-2 text-body text-danger">
      <p>{message}</p>
      {onRetry && (
        <Button variant="secondary" size="sm" onClick={onRetry}>
          {copy.errors.retry}
        </Button>
      )}
    </div>
  );
}
