import type { LucideIcon } from 'lucide-react';
import type { ComponentProps } from 'react';
import { cx } from '@/lib/cx';

const SIZES = {
  32: 'size-8 pointer-coarse:size-11',
  40: 'size-10 pointer-coarse:size-11',
  44: 'size-11',
  48: 'size-12',
} as const;

interface IconButtonProps extends Omit<ComponentProps<'button'>, 'children'> {
  icon: LucideIcon;
  /** 読み上げとツールチップ。ショートカットがあれば「再生（Space）」のように書く */
  label: string;
  size?: keyof typeof SIZES;
  /** カードの中などの、枠なし */
  plain?: boolean;
  iconSize?: number;
}

export function IconButton({
  icon: Icon,
  label,
  size = 40,
  plain = false,
  iconSize = plain ? 16 : 18,
  className,
  type = 'button',
  ...rest
}: IconButtonProps) {
  return (
    <button
      {...rest}
      type={type}
      aria-label={label}
      title={label}
      className={cx(
        'inline-flex shrink-0 items-center justify-center rounded-control hover:bg-surface disabled:cursor-not-allowed disabled:opacity-50',
        plain ? 'text-muted' : 'border border-border bg-bg text-fg',
        SIZES[size],
        className,
      )}
    >
      <Icon size={iconSize} aria-hidden />
    </button>
  );
}
