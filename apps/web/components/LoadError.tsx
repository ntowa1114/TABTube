import { copy } from '@/lib/copy';
import { InlineError } from './ui/States';

/** 一覧を読み込めなかったとき */
export function LoadError({ error, onRetry }: { error: Error; onRetry: () => void }) {
  return (
    <div className="rounded-control border border-border bg-surface p-5">
      <InlineError
        message={'code' in error ? error.message : copy.errors.server}
        onRetry={onRetry}
      />
    </div>
  );
}
