import { X } from 'lucide-react';
import type { ReactNode } from 'react';
import { copy } from '@/lib/copy';

interface NoticeBarProps {
  children: ReactNode;
  action?: ReactNode;
  onClose?: () => void;
}

export function NoticeBar({ children, action, onClose }: NoticeBarProps) {
  return (
    <div className="flex min-h-10 items-center justify-center gap-3 border-b border-border bg-surface px-4 py-1 text-meta">
      <p>{children}</p>
      {action}
      {onClose && (
        <button
          type="button"
          aria-label={copy.close}
          onClick={onClose}
          className="inline-flex size-8 shrink-0 items-center justify-center rounded-control text-muted hover:bg-bg pointer-coarse:size-11"
        >
          <X size={16} aria-hidden />
        </button>
      )}
    </div>
  );
}
