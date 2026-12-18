import type { Instrument } from '@tabtube/shared';
import Link from 'next/link';
import { cx } from '@/lib/cx';
import { INSTRUMENT_VIEW } from '@/lib/instruments';

interface InstrumentBadgeProps {
  instrument: Instrument;
  /** 押すとその楽器でプレイヤーを開く */
  href?: string;
  className?: string;
}

export function InstrumentBadge({ instrument, href, className }: InstrumentBadgeProps) {
  const { label, badge } = INSTRUMENT_VIEW[instrument];
  const classes = cx(
    'inline-flex h-5.5 shrink-0 items-center rounded-pill px-2.5 text-meta font-bold',
    badge,
    href && 'hover:underline',
    className,
  );
  return href ? (
    <Link href={href} className={classes}>
      {label}
    </Link>
  ) : (
    <span className={classes}>{label}</span>
  );
}
