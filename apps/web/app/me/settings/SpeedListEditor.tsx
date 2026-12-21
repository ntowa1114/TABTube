'use client';

import { Plus, RotateCcw, X } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/Button';
import { TextField } from '@/components/ui/Form';
import { copy } from '@/lib/copy';
import {
  DEFAULT_RATES,
  MAX_RATE,
  MIN_RATE,
  MIN_RATES,
  normalizeRate,
  RATE_STEP,
  speedList,
  useSpeedList,
} from '@/lib/player/speed-list';

const t = copy.settings;
const rateText = (rate: number) => copy.player.rampRate(rate);

/** 設定の「速度の選択肢」。チップで並べ、× で消し、数字を入れて足す */
export function SpeedListEditor() {
  const rates = useSpeedList();
  const [input, setInput] = useState('');
  const [error, setError] = useState<string | null>(null);
  const isDefault = rates.join() === DEFAULT_RATES.join();

  const add = (e: FormEvent) => {
    e.preventDefault();
    const rate = normalizeRate(Number(input.replace(/[×xX倍]/g, '').trim()));
    if (input.trim() === '' || rate === null) return setError(t.speedBad);
    if (rates.includes(rate)) return setError(t.speedDuplicate);
    speedList.set([...rates, rate]);
    setInput('');
    setError(null);
  };

  return (
    <section
      id="speeds"
      aria-labelledby="speeds-title"
      className="flex flex-col gap-3 scroll-mt-20"
    >
      <div>
        <h3 id="speeds-title" className="text-body font-bold">
          {t.speeds}
        </h3>
        <p className="mt-1 text-meta text-muted">{t.speedsHint}</p>
      </div>
      <ul className="flex flex-wrap gap-2">
        {rates.map((rate) => (
          <li
            key={rate}
            className="tabular inline-flex h-9 items-center gap-1 rounded-control border border-border pl-3 text-body pointer-coarse:h-11"
          >
            {rateText(rate)}
            <button
              type="button"
              aria-label={t.speedRemove(rateText(rate))}
              title={rates.length <= MIN_RATES ? t.speedKeep : t.speedRemove(rateText(rate))}
              disabled={rates.length <= MIN_RATES}
              onClick={() => speedList.set(rates.filter((r) => r !== rate))}
              className="inline-flex size-8 items-center justify-center rounded-control text-muted hover:bg-surface hover:text-fg disabled:cursor-not-allowed disabled:opacity-40 pointer-coarse:size-11"
            >
              <X size={14} aria-hidden />
            </button>
          </li>
        ))}
      </ul>
      <form onSubmit={add} className="flex flex-wrap items-start gap-2" noValidate>
        <TextField
          label={t.speedInput}
          type="number"
          inputMode="decimal"
          min={MIN_RATE}
          max={MAX_RATE}
          step={RATE_STEP}
          placeholder="0.8"
          value={input}
          error={error ?? undefined}
          onChange={(e) => {
            setInput(e.target.value);
            setError(null);
          }}
          className="w-32"
        />
        <Button type="submit" variant="secondary" icon={Plus} className="mt-7">
          {t.speedAdd}
        </Button>
      </form>
      <div>
        <Button
          variant="ghost"
          icon={RotateCcw}
          disabled={isDefault}
          onClick={() => {
            speedList.reset();
            setError(null);
          }}
          className="-ml-4"
        >
          {t.speedReset}
        </Button>
      </div>
    </section>
  );
}
