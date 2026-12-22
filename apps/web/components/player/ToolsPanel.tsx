'use client';

import { Timer } from 'lucide-react';
import { Select } from '@/components/ui/Select';
import { Switch } from '@/components/ui/Switch';
import { copy } from '@/lib/copy';
import { PREROLL_SECONDS, prerollSecondsSetting, prerollSetting } from '@/lib/player/preroll';
import { useStoredValue } from '@/lib/stored-value';
import type { TunerInstrument } from '@/lib/tuner/pitch';
import { Tuner } from './Tuner';

const t = copy.player;

/** 右の列の「ツール」。一時的に使う練習の道具を置く（A-21） */
export function ToolsPanel({
  disabled,
  instrument,
  active,
}: {
  disabled: boolean;
  /** チューナーの弦の並び */
  instrument: TunerInstrument;
  /** プレイヤーを開いているか（離れたらマイクを止める） */
  active: boolean;
}) {
  return (
    <div className="min-h-0 flex-1 divide-y divide-border overflow-y-auto">
      <Preroll disabled={disabled} />
      <Tuner instrument={instrument} active={active} />
    </div>
  );
}

function Preroll({ disabled }: { disabled: boolean }) {
  const on = useStoredValue(prerollSetting);
  const seconds = useStoredValue(prerollSecondsSetting);
  return (
    <section aria-labelledby="tool-preroll" className="flex flex-col gap-3 p-4">
      <div>
        <h2 id="tool-preroll" className="flex items-center gap-2 text-body font-bold">
          <Timer size={16} aria-hidden />
          {t.prerollTitle}
        </h2>
        <p className="mt-1 text-meta text-muted">{t.prerollBody}</p>
      </div>
      <Switch
        label={t.prerollSwitch}
        checked={on === 'on'}
        disabled={disabled}
        onChange={(checked) => prerollSetting.set(checked ? 'on' : 'off')}
      />
      <Select
        label={t.prerollSeconds}
        options={PREROLL_SECONDS.map((value) => ({ value, label: t.seconds(value) }))}
        value={seconds}
        onChange={(value) => prerollSecondsSetting.set(value)}
      />
    </section>
  );
}
