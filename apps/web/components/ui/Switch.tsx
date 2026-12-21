import { cx } from '@/lib/cx';

interface SwitchProps {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  title?: string;
  disabled?: boolean;
  className?: string;
}

/** オン・オフの切り替え。文字の右につまみを置く */
export function Switch({ label, checked, onChange, title, disabled, className }: SwitchProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      title={title}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={cx(
        'flex min-h-9 items-center justify-between gap-3 rounded-control text-left text-body pointer-coarse:min-h-11 disabled:opacity-50',
        className,
      )}
    >
      {label}
      <span
        aria-hidden
        className={cx(
          'flex h-6 w-10 shrink-0 items-center rounded-pill p-0.5 transition-colors duration-150',
          checked ? 'bg-action' : 'bg-muted',
        )}
      >
        <span
          className={cx(
            'size-5 rounded-pill bg-on-action transition-transform duration-150 ease-standard',
            checked && 'translate-x-4',
          )}
        />
      </span>
    </button>
  );
}
