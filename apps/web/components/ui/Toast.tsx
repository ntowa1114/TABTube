'use client';

import { CircleAlert, CircleCheck, CircleMinus } from 'lucide-react';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { copy } from '@/lib/copy';
import { cx } from '@/lib/cx';
import { buttonClass } from './Button';

interface ToastInput {
  message: string;
  /** removed は「外しました」「削除しました」 */
  tone?: 'success' | 'removed' | 'error';
  /** 渡すと「元に戻す」を出し、表示を5秒にのばす */
  onUndo?: () => void;
}

type ShowToast = (toast: ToastInput) => void;

const ToastContext = createContext<ShowToast | null>(null);

export function ToastProvider({ children }: { children: ReactNode }) {
  // 同時に出すのは1つだけ。新しいものが来たら入れ替える
  const [toast, setToast] = useState<(ToastInput & { id: number }) | null>(null);
  const nextId = useRef(0);
  const show = useCallback<ShowToast>((input) => {
    nextId.current += 1;
    setToast({ ...input, id: nextId.current });
  }, []);
  const close = useCallback(() => setToast(null), []);

  return (
    <ToastContext.Provider value={show}>
      {children}
      {/* 読み上げに気づかせるため、枠は先に置いておき、中身だけを入れ替える */}
      <div role="status">{toast && <ToastBody key={toast.id} toast={toast} onClose={close} />}</div>
    </ToastContext.Provider>
  );
}

function ToastBody({ toast, onClose }: { toast: ToastInput; onClose: () => void }) {
  const { message, tone = 'success', onUndo } = toast;
  const ref = useRef<HTMLDivElement>(null);
  const Icon = { success: CircleCheck, removed: CircleMinus, error: CircleAlert }[tone];

  // モーダルを開いたままでも見えるよう、トップレイヤーに出す
  useLayoutEffect(() => ref.current?.showPopover(), []);
  useEffect(() => {
    const timer = window.setTimeout(onClose, onUndo ? 5000 : 3000);
    return () => window.clearTimeout(timer);
  }, [onClose, onUndo]);

  return (
    <div
      ref={ref}
      popover="manual"
      className="tt-toast fixed inset-x-4 top-auto bottom-[calc(4.5rem+env(safe-area-inset-bottom))] m-0 mx-auto w-fit max-w-[min(360px,calc(100vw-2rem))] rounded-control border border-border bg-bg py-2 pr-2 pl-4 text-fg shadow-overlay lg:bottom-6"
    >
      <div className="flex min-h-8 items-center gap-2 pr-2">
        <Icon
          size={18}
          aria-hidden
          className={cx('shrink-0', tone === 'success' ? 'text-success' : 'text-danger')}
        />
        <p className="text-body font-bold">{message}</p>
        {onUndo && (
          <button
            type="button"
            className={buttonClass('ghost', 'sm', '-mr-2 ml-2')}
            onClick={() => {
              onUndo();
              onClose();
            }}
          >
            {copy.undo}
          </button>
        )}
      </div>
    </div>
  );
}

export function useToast(): ShowToast {
  const show = useContext(ToastContext);
  if (!show) throw new Error('useToast は ToastProvider の中で使います');
  return show;
}
