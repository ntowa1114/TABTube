'use client';

import { Check, ChevronDown } from 'lucide-react';
import { useRef, useState, type KeyboardEvent } from 'react';
import { copy } from '@/lib/copy';
import {
  INSTRUMENT_VIEW,
  isOtherInstrument,
  OTHER_INSTRUMENTS,
  type InstrumentFilterValue,
} from '@/lib/instruments';
import { Menu } from './ui/Menu';
import { selectableClass } from './ui/selectable';

interface InstrumentFilterProps {
  value: InstrumentFilterValue;
  onChange: (value: InstrumentFilterValue) => void;
}

const DIRECT = [
  { value: 'all', label: copy.filter.all },
  { value: 'guitar', label: INSTRUMENT_VIEW.guitar.label },
  { value: 'bass', label: INSTRUMENT_VIEW.bass.label },
] as const;

const chip = (selected: boolean) =>
  selectableClass(
    selected,
    'inline-flex h-8 shrink-0 items-center gap-1.5 rounded-pill px-3 text-[13px] pointer-coarse:h-11 pointer-coarse:px-4',
  );

/** すべて／ギター／ベース／その他の楽器▼。矢印キーで移動する */
export function InstrumentFilter({ value, onChange }: InstrumentFilterProps) {
  const groupRef = useRef<HTMLDivElement>(null);
  const othersRef = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const othersSelected = value === 'others' || isOtherInstrument(value);
  const othersLabel =
    value !== 'all' && value !== 'others' && othersSelected
      ? INSTRUMENT_VIEW[value].label
      : copy.filter.others;

  const onKeyDown = (e: KeyboardEvent) => {
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    if (!step || open) return;
    e.preventDefault();
    const radios = Array.from(
      groupRef.current?.querySelectorAll<HTMLButtonElement>('[role="radio"]') ?? [],
    );
    const now = radios.indexOf(document.activeElement as HTMLButtonElement);
    const next = (now + step + radios.length) % radios.length;
    radios[next]?.focus();
    // 「その他の楽器」は、Enter でメニューを開いて選ぶ
    const direct = DIRECT[next];
    if (direct) onChange(direct.value);
  };

  return (
    <div
      ref={groupRef}
      role="radiogroup"
      aria-label={copy.filter.label}
      onKeyDown={onKeyDown}
      className="flex flex-wrap gap-2"
    >
      {DIRECT.map((option) => (
        <button
          key={option.value}
          type="button"
          role="radio"
          aria-checked={value === option.value}
          tabIndex={value === option.value ? 0 : -1}
          onClick={() => onChange(option.value)}
          className={chip(value === option.value)}
        >
          {value === option.value && <Check size={14} aria-hidden />}
          {option.label}
        </button>
      ))}
      <button
        ref={othersRef}
        type="button"
        role="radio"
        aria-checked={othersSelected}
        aria-haspopup="menu"
        aria-expanded={open}
        tabIndex={othersSelected ? 0 : -1}
        onClick={() => setOpen((o) => !o)}
        className={chip(othersSelected)}
      >
        {othersSelected && <Check size={14} aria-hidden />}
        {othersLabel}
        <ChevronDown size={14} aria-hidden />
      </button>
      {open && (
        <Menu
          label={copy.filter.others}
          anchorRef={othersRef}
          onClose={() => setOpen(false)}
          align="start"
          items={[
            { id: 'others', label: copy.filter.othersAll },
            ...OTHER_INSTRUMENTS.map((id) => ({ id, label: INSTRUMENT_VIEW[id].label })),
          ].map((item) => ({
            ...item,
            checked: value === item.id,
            onSelect: () => onChange(item.id as InstrumentFilterValue),
          }))}
        />
      )}
    </div>
  );
}
