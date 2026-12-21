'use client';

import { formatTime } from '@tabtube/shared';
import { ChevronDown, Gauge } from 'lucide-react';
import { useId, useState, type CSSProperties } from 'react';
import { IconButton } from '@/components/ui/IconButton';
import { Select } from '@/components/ui/Select';
import { Switch } from '@/components/ui/Switch';
import { copy } from '@/lib/copy';
import { cx } from '@/lib/cx';
import { usePlayer } from '@/lib/player/controller';
import {
  nextRampRate,
  RAMP_EVERY,
  rampEverySetting,
  rampTargetSetting,
  resolveTarget,
  tempoRamp,
  useTempoRamp,
} from '@/lib/player/tempo-ramp';
import { useSpeedList } from '@/lib/player/speed-list';
import { sectionColors } from '@/lib/player/timeline';
import { useStoredValue } from '@/lib/stored-value';
import type { Loop } from '@/lib/use-loop-mutations';

const t = copy.player;

interface TempoRampDockProps {
  loops: readonly Loop[];
  disabled: boolean;
}

/**
 * 区間パネルの下端の「段階的テンポアップ」。A点とB点が決まると下からせり上がる。
 * 保存した区間でも下書きでも同じ場所に出し、どの区間に効くかを1行目に書く
 */
export function TempoRampDock({ loops, disabled }: TempoRampDockProps) {
  // 開け閉めは、区間を抜けて欄が消えても覚えておく
  const [open, setOpen] = useState(false);
  const settingsId = useId();
  const on = useTempoRamp((s) => s.on);
  const laps = useTempoRamp((s) => s.laps);
  const every = useStoredValue(rampEverySetting);
  const rates = useSpeedList();
  const target = resolveTarget(Number(useStoredValue(rampTargetSetting)), rates);
  const a = usePlayer((s) => s.a);
  const b = usePlayer((s) => s.b);
  const loopId = usePlayer((s) => s.loopId);
  const rate = usePlayer((s) => s.rate);
  const looping = usePlayer((s) => s.loop);

  if (disabled || a === null || b === null) return null;

  const index = loopId === null ? -1 : loops.findIndex((loop) => loop.loopId === loopId);
  const saved = index < 0 ? null : loops[index]!;
  const targetLabel = t.rampRate(target);
  const next = nextRampRate(rate, rates, target);
  const status = !looping
    ? t.rampNeedsLoop
    : next !== null
      ? t.rampNext(Math.max(1, Number(every) - laps), t.rampRate(next))
      : rate > target
        ? t.rampAbove
        : t.rampDone(t.rampRate(rate));

  return (
    <section aria-label={t.rampTitle} className="tt-dock shrink-0 border-t border-border px-4 py-2">
      <div className="flex items-center gap-2">
        <Gauge size={16} aria-hidden className="shrink-0 text-muted" />
        <Switch
          label={t.rampSwitch}
          checked={on}
          onChange={(checked) => tempoRamp.setOn(checked)}
          className="min-w-0 flex-1 font-bold"
        />
        <IconButton
          plain
          size={32}
          icon={ChevronDown}
          label={t.rampSettings}
          aria-expanded={open}
          aria-controls={settingsId}
          onClick={() => setOpen(!open)}
          className={cx('transition-transform duration-150', open && 'rotate-180')}
        />
      </div>

      <p className="flex min-w-0 items-center gap-2 text-meta text-muted">
        <span className="sr-only">{t.rampFor}</span>
        {saved ? (
          <>
            <span
              style={{ '--section': sectionColors(loops).get(saved.loopId) } as CSSProperties}
              className="tabular inline-flex size-5 shrink-0 items-center justify-center rounded-[4px] bg-(--section) text-[11px] font-bold text-bg"
            >
              {index + 1}
            </span>
            <span className="min-w-0 truncate font-bold text-fg">
              {saved.name || t.sectionName(index + 1)}
            </span>
          </>
        ) : (
          <span className="tabular shrink-0 font-bold text-fg">
            {formatTime(a)}〜{formatTime(b)}
          </span>
        )}
        <span aria-hidden>·</span>
        <span className="shrink-0">{t.rampSummary(every, targetLabel)}</span>
      </p>

      <p aria-live="polite" className="mt-1 text-meta">
        <span className="text-muted">{t.rampNow(t.rampRate(rate))}</span>
        {on && <span className="ml-2 font-bold text-accent">{status}</span>}
      </p>

      {open && (
        <div id={settingsId} className="mt-2 flex flex-col gap-2 border-t border-border pt-2 pb-1">
          <p className="text-meta text-muted">{t.rampBody}</p>
          <Select
            label={t.rampEvery}
            options={RAMP_EVERY.map((value) => ({ value, label: t.rampTimes(value) }))}
            value={every}
            onChange={(value) => rampEverySetting.set(value)}
          />
          <Select
            label={t.rampTarget}
            options={rates.map((value) => ({ value: String(value), label: t.rampRate(value) }))}
            value={String(target)}
            onChange={(value) => rampTargetSetting.set(value)}
          />
        </div>
      )}
    </section>
  );
}
