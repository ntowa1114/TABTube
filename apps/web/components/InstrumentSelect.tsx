import type { Instrument } from '@tabtube/shared';
import { ChevronDown } from 'lucide-react';
import { cx } from '@/lib/cx';
import { INSTRUMENT_VIEW } from '@/lib/instruments';

interface InstrumentSelectProps {
  label: string;
  value: Instrument;
  options: readonly Instrument[];
  onChange: (instrument: Instrument) => void;
}

/** 楽器バッジの見た目のドロップダウン */
export function InstrumentSelect({ label, value, options, onChange }: InstrumentSelectProps) {
  const { badge } = INSTRUMENT_VIEW[value];
  return (
    <span className={cx('relative inline-flex w-fit shrink-0 items-center rounded-pill', badge)}>
      <select
        aria-label={label}
        value={value}
        disabled={options.length < 2}
        onChange={(e) => onChange(e.target.value as Instrument)}
        className={cx(
          'h-7 cursor-pointer appearance-none rounded-pill bg-transparent pl-3 text-meta font-bold disabled:cursor-default pointer-coarse:h-9',
          options.length < 2 ? 'pr-3' : 'pr-7',
        )}
      >
        {options.map((i) => (
          <option key={i} value={i} className="bg-bg text-fg">
            {INSTRUMENT_VIEW[i].label}
          </option>
        ))}
      </select>
      {options.length > 1 && (
        <ChevronDown size={12} aria-hidden className="pointer-events-none absolute right-2.5" />
      )}
    </span>
  );
}
