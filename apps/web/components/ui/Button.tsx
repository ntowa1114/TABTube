import { LoaderCircle, type LucideIcon } from 'lucide-react';
import Link from 'next/link';
import type { ComponentProps, ReactNode } from 'react';
import { cx } from '@/lib/cx';

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger';
type Size = 'sm' | 'md' | 'lg';

const VARIANTS: Record<Variant, string> = {
  primary: 'bg-action text-on-action hover:bg-action-hover',
  secondary: 'border border-border bg-bg text-fg hover:bg-surface',
  ghost: 'text-accent hover:underline',
  danger: 'border border-border bg-bg text-danger hover:bg-surface',
};

// タッチ環境では、どの大きさも 44px 以上にする
const SIZES: Record<Size, string> = {
  sm: 'h-8 px-3 pointer-coarse:h-11',
  md: 'h-10 px-4 pointer-coarse:h-11',
  lg: 'h-12 px-4',
};

export function buttonClass(variant: Variant, size: Size = 'md', className?: string): string {
  return cx(
    'inline-flex shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-control text-body font-bold',
    'disabled:cursor-not-allowed disabled:opacity-50',
    VARIANTS[variant],
    SIZES[size],
    className,
  );
}

interface ButtonProps extends ComponentProps<'button'> {
  variant: Variant;
  size?: Size;
  icon?: LucideIcon;
  /** 押した直後から完了まで。二重に押せないようにする。幅は変えない */
  loading?: boolean;
}

export function Button({
  variant,
  size,
  icon: Icon,
  loading = false,
  disabled,
  className,
  children,
  type = 'button',
  ...rest
}: ButtonProps) {
  return (
    <button
      {...rest}
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={buttonClass(variant, size, cx('relative', className))}
    >
      <span className={cx('inline-flex items-center gap-2', loading && 'opacity-0')}>
        {Icon && <Icon size={16} aria-hidden />}
        {children}
      </span>
      {loading && <LoaderCircle size={16} aria-hidden className="absolute animate-spin" />}
    </button>
  );
}

interface ButtonLinkProps {
  href: string;
  variant: Variant;
  size?: Size;
  icon?: LucideIcon;
  className?: string;
  /** 一覧の「開く」など、同じ文字のボタンが並ぶときに何を開くかを読み上げる */
  'aria-label'?: string;
  children: ReactNode;
}

export function ButtonLink({
  href,
  variant,
  size,
  icon: Icon,
  className,
  'aria-label': ariaLabel,
  children,
}: ButtonLinkProps) {
  return (
    <Link href={href} aria-label={ariaLabel} className={buttonClass(variant, size, className)}>
      {Icon && <Icon size={16} aria-hidden />}
      {children}
    </Link>
  );
}
