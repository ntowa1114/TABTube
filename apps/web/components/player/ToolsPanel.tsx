'use client';

import { Gauge } from 'lucide-react';
import { ChoiceChips } from '@/components/ui/Form';
import { Switch } from '@/components/ui/Switch';
import { copy } from '@/lib/copy';
import { usePlayer } from '@/lib/player/controller';
import {
  nextRampRate,
  RAMP_EVERY,
  RAMP_TARGETS,
  rampEverySetting,
  rampTargetSetting,
  tempoRamp,
  useTempoRamp,
} from '@/lib/player/tempo-ramp';
import { useStoredValue } from '@/lib/stored-value';

const t = copy.player;

/** 右の列の「ツール」。練習機能のフェーズ2をここに足していく */
export function ToolsPanel({ disabled }: { disabled: boolean }) {
  return (
    <div className="min-h-0 flex-1 overflow-y-auto">
      <TempoRamp disabled={disabled} />
    </div>
  );
}

function TempoRamp({ disabled }: { disabled: boolean }) {
  const on = useTempoRamp((s) => s.on);
  const laps = useTempoRamp((s) => s.laps);
  const every = useStoredValue(rampEverySetting);
  const target = useStoredValue(rampTargetSetting);
  const rate = usePlayer((s) => s.rate);
  const rates = usePlayer((s) => s.availableRates);
  const looping = usePlayer((s) => s.loop && s.a !== null && s.b !== null);
  const next = nextRampRate(rate, rates, Number(target));

  const status = !on
    ? null
    : !looping
      ? t.rampNeedsLoop
      : next !== null
        ? t.rampNext(Math.max(1, Number(every) - laps), t.rampRate(next))
        : rate > Number(target)
          ? t.rampAbove
          : t.rampDone(t.rampRate(rate));

  return (
    <section aria-labelledby="tempo-ramp" className="flex flex-col gap-4 p-4">
      <div>
        <h2 id="tempo-ramp" className="flex items-center gap-2 text-body font-bold">
          <Gauge size={16} aria-hidden />
          {t.rampTitle}
        </h2>
        <p className="mt-1 text-meta text-muted">{t.rampBody}</p>
      </div>
      <Switch
        label={t.rampSwitch}
        checked={on}
        disabled={disabled}
        onChange={(checked) => tempoRamp.setOn(checked)}
      />
      <ChoiceChips
        legend={t.rampEvery}
        options={RAMP_EVERY.map((value) => ({ value, label: t.rampTimes(value) }))}
        value={every}
        onChange={(value) => rampEverySetting.set(value)}
      />
      <ChoiceChips
        legend={t.rampTarget}
        options={RAMP_TARGETS.map((value) => ({ value, label: t.rampRate(Number(value)) }))}
        value={target}
        onChange={(value) => rampTargetSetting.set(value)}
      />
      <div aria-live="polite" className="text-body">
        <p className="text-muted">{t.rampNow(t.rampRate(rate))}</p>
        {status && <p className="mt-1 font-bold text-accent">{status}</p>}
      </div>
    </section>
  );
}
