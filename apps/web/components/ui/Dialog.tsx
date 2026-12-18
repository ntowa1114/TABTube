'use client';

import { X } from 'lucide-react';
import { useLayoutEffect, useId, useRef, type ReactNode } from 'react';
import { copy } from '@/lib/copy';
import { cx } from '@/lib/cx';

interface DialogProps {
  title: string;
  /** 省略すると閉じられない（Esc も効かない） */
  onClose?: () => void;
  /** 操作行。右寄せで、キャンセル → 確定の順に並べる */
  footer?: ReactNode;
  width?: 'md' | 'sm';
  children: ReactNode;
}

/**
 * PC は中央のモーダル、スマホは下からのシート。開いている間だけ描画して使う。
 * フォーカスの閉じ込めと復帰は、ブラウザの <dialog>（showModal / close）に任せる。
 */
export function Dialog({ title, onClose, footer, width = 'md', children }: DialogProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  // 要素が外される前に close() しないと、開く前の要素にフォーカスが戻らない。useEffect では遅い
  useLayoutEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    dialog.showModal();
    return () => dialog.close();
  }, []);

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onKeyDown={(e) => {
        // cancel を止めるだけだと、Esc を続けて押したときにブラウザが閉じてしまう
        if (e.key !== 'Escape') return;
        e.preventDefault();
        onClose?.();
      }}
      onCancel={(e) => {
        // Android の「戻る」など、キー以外で閉じる操作
        e.preventDefault();
        onClose?.();
      }}
      className={cx(
        'tt-dialog mx-auto mt-auto mb-0 max-h-[90dvh] w-full max-w-none flex-col overflow-hidden border border-border bg-bg text-fg shadow-overlay open:flex',
        'rounded-t-control lg:my-auto lg:rounded-control',
        width === 'md' ? 'lg:w-[536px]' : 'lg:w-[420px]',
      )}
    >
      <div aria-hidden className="mx-auto mt-2 h-1 w-10 rounded-pill bg-border lg:hidden" />
      <div className="flex min-h-16 shrink-0 items-center justify-between gap-4 border-b border-border px-4 py-3 lg:min-h-19">
        <h2 id={titleId} className="text-[20px] leading-snug font-bold">
          {title}
        </h2>
        {onClose && (
          <button
            type="button"
            aria-label={copy.close}
            onClick={onClose}
            className="-mr-2 inline-flex size-11 shrink-0 items-center justify-center rounded-control text-muted hover:bg-surface"
          >
            <X size={18} aria-hidden />
          </button>
        )}
      </div>
      <div className="overflow-y-auto p-4">{children}</div>
      {footer && (
        <div className="flex shrink-0 justify-end gap-2 border-t border-border p-4 pb-[calc(1rem+env(safe-area-inset-bottom))]">
          {footer}
        </div>
      )}
    </dialog>
  );
}
