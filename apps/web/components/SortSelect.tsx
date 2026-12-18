import { ChevronDown } from 'lucide-react';
import { copy } from '@/lib/copy';
import { SORTS, type SortOrMatch } from '@/lib/library';

interface SortSelectProps {
  value: SortOrMatch;
  onChange: (value: SortOrMatch) => void;
  /** 検索語があるときだけ「一致順」を選べる */
  withMatch?: boolean;
}

export function SortSelect({ value, onChange, withMatch }: SortSelectProps) {
  const options: SortOrMatch[] = withMatch ? ['match', ...SORTS] : [...SORTS];
  return (
    <div className="relative">
      <select
        aria-label={copy.sort.label}
        value={value}
        onChange={(e) => onChange(e.target.value as SortOrMatch)}
        className="h-8 appearance-none rounded-control border border-border bg-bg pr-8 pl-3 text-[13px] hover:bg-surface pointer-coarse:h-11 pointer-coarse:text-item"
      >
        {options.map((sort) => (
          <option key={sort} value={sort}>
            {copy.sort[sort]}
          </option>
        ))}
      </select>
      <ChevronDown
        size={14}
        aria-hidden
        className="pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2 text-muted"
      />
    </div>
  );
}
