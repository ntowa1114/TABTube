import { useId, useLayoutEffect, useRef, type ComponentProps, type ReactNode } from 'react';
import type { Artist } from './api';

const BUTTON = {
  primary: 'bg-action text-on-action hover:bg-action-hover',
  secondary: 'border border-border bg-bg hover:bg-surface',
  danger: 'border border-border bg-bg text-danger hover:bg-surface',
};

export function Button({
  variant = 'secondary',
  ...rest
}: ComponentProps<'button'> & { variant?: keyof typeof BUTTON }) {
  return (
    <button
      type="button"
      {...rest}
      className={`inline-flex h-9 shrink-0 items-center rounded-control px-3 text-body font-bold disabled:cursor-not-allowed disabled:opacity-50 pointer-coarse:h-11 ${BUTTON[variant]}`}
    />
  );
}

export const inputClass =
  'h-10 w-full rounded-control border border-border bg-bg px-3 text-item lg:text-body pointer-coarse:h-11';

export function Field({ label, ...rest }: ComponentProps<'input'> & { label: string }) {
  const id = useId();
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="text-body font-bold">
        {label}
      </label>
      <input autoComplete="off" {...rest} id={id} className={inputClass} />
    </div>
  );
}

/** 名前を打つと候補が出る入力欄 */
export function ArtistField({
  artists,
  ...rest
}: ComponentProps<'input'> & { label: string; artists: readonly Artist[] }) {
  const listId = useId();
  return (
    <>
      <Field {...rest} list={listId} />
      <datalist id={listId}>
        {artists.map((a) => (
          <option key={a.id} value={a.name} />
        ))}
      </datalist>
    </>
  );
}

export const ErrorText = ({ error }: { error: Error | null }) =>
  error && (
    <p role="alert" className="text-body text-danger">
      {error.message}
    </p>
  );

/** 読み込み中・失敗・0件を、どのタブでも同じように出す */
export function ListState({
  query,
  empty,
}: {
  query: { error: Error | null; isPending: boolean; refetch: () => unknown };
  empty: string | false;
}) {
  if (query.isPending) return <p className="text-body text-muted">読み込み中…</p>;
  if (query.error) {
    return (
      <div className="flex items-center gap-3">
        <ErrorText error={query.error} />
        <Button onClick={() => void query.refetch()}>もう一度試す</Button>
      </div>
    );
  }
  return empty ? <p className="text-body text-muted">{empty}</p> : null;
}

interface DialogProps {
  title: string;
  submit: string;
  danger?: boolean;
  disabled?: boolean;
  busy: boolean;
  error: Error | null;
  onSubmit: () => void;
  onClose: () => void;
  children: ReactNode;
}

/** 編集と確認のダイアログ。送っている間は閉じられない */
export function Dialog(props: DialogProps) {
  const { title, submit, danger, disabled, busy, error, onSubmit, onClose, children } = props;
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useLayoutEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onKeyDown={(e) => {
        if (e.key !== 'Escape') return;
        e.preventDefault();
        if (!busy) onClose();
      }}
      className="tt-dialog m-auto w-[min(520px,calc(100vw-2rem))] rounded-control border border-border bg-bg p-5 text-fg shadow-overlay"
    >
      <form
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          if (!busy && !disabled) onSubmit();
        }}
      >
        <h2 id={titleId} className="text-section font-bold">
          {title}
        </h2>
        {children}
        <ErrorText error={error} />
        <div className="flex justify-end gap-2">
          <Button disabled={busy} onClick={onClose}>
            キャンセル
          </Button>
          <Button type="submit" variant={danger ? 'danger' : 'primary'} disabled={busy || disabled}>
            {submit}
          </Button>
        </div>
      </form>
    </dialog>
  );
}

export const Thumb = ({ youtubeId }: { youtubeId: string }) => (
  <img
    src={`https://i.ytimg.com/vi/${youtubeId}/mqdefault.jpg`}
    alt=""
    width={112}
    height={63}
    loading="lazy"
    className="h-[63px] w-28 shrink-0 rounded-[4px] bg-surface object-cover"
  />
);

const STATUS = {
  active: { label: '公開', color: 'bg-keys-bg text-keys-fg' },
  hidden: { label: '非表示', color: 'bg-drums-bg text-drums-fg' },
  unavailable: { label: '再生不可', color: 'bg-other-bg text-other-fg border border-border' },
};

export const StatusBadge = ({ status }: { status: keyof typeof STATUS }) => (
  <span className={`rounded-pill px-2 text-meta font-bold ${STATUS[status].color}`}>
    {STATUS[status].label}
  </span>
);

export const statusOptions = Object.entries(STATUS).map(([value, { label }]) => ({
  value: value as keyof typeof STATUS,
  label,
}));

export const rowClass =
  'flex flex-wrap items-start gap-3 border-b border-border py-3 last:border-b-0';
