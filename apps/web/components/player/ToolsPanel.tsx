'use client';

import { AudioLines, Timer, type LucideIcon } from 'lucide-react';
import { useState } from 'react';
import { Select } from '@/components/ui/Select';
import { copy } from '@/lib/copy';
import { cx } from '@/lib/cx';
import { PREROLL_SECONDS, prerollSecondsSetting, prerollSetting } from '@/lib/player/preroll';
import { useStoredValue } from '@/lib/stored-value';
import type { TunerInstrument } from '@/lib/tuner/pitch';
import { TunerDialog } from './Tuner';

const t = copy.player;

/**
 * 右の列の「ツール」。一時的に使う練習の道具を、ボタンで並べる（05 §2-10、A-21）。
 * オンとオフがある道具は押すと切り替わり、オンの間だけ設定を下に出す。窓を開く道具は押すと開く。
 */
export function ToolsPanel({
  disabled,
  instrument,
  active,
}: {
  disabled: boolean;
  /** チューナーの弦の並びの初期値 */
  instrument: TunerInstrument;
  /** プレイヤーを開いているか（離れたらチューナーを閉じる） */
  active: boolean;
}) {
  const preroll = useStoredValue(prerollSetting) === 'on';
  const seconds = useStoredValue(prerollSecondsSetting);
  const [tuner, setTuner] = useState(false);
  // プレイヤーを離れたら閉じる（戻っても開き直さない）
  const [wasActive, setWasActive] = useState(active);
  if (active !== wasActive) {
    setWasActive(active);
    if (!active) setTuner(false);
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto p-4">
      <div className="grid grid-cols-2 gap-2">
        <ToolButton
          icon={Timer}
          label={t.prerollTitle}
          state={preroll ? t.prerollOn(seconds) : t.toolOff}
          pressed={preroll}
          disabled={disabled}
          onClick={() => prerollSetting.set(preroll ? 'off' : 'on')}
        />
        <ToolButton
          icon={AudioLines}
          label={t.tunerTitle}
          state={t.tunerOpen}
          onClick={() => setTuner(true)}
        />
      </div>

      {preroll && (
        <section
          aria-label={t.prerollTitle}
          className="tt-dock flex flex-col gap-2 rounded-card border border-border p-3"
        >
          <Select
            label={t.prerollSeconds}
            options={PREROLL_SECONDS.map((value) => ({ value, label: t.seconds(value) }))}
            value={seconds}
            onChange={(value) => prerollSecondsSetting.set(value)}
          />
          <p className="text-meta text-muted">{t.prerollBody}</p>
        </section>
      )}

      {tuner && active && <TunerDialog instrument={instrument} onClose={() => setTuner(false)} />}
    </div>
  );
}

/** 道具のボタン。pressed を渡すとオンとオフを切り替えるボタンになる */
function ToolButton({
  icon: Icon,
  label,
  state,
  pressed,
  disabled,
  onClick,
}: {
  icon: LucideIcon;
  label: string;
  state: string;
  pressed?: boolean;
  disabled?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      disabled={disabled}
      onClick={onClick}
      className={cx(
        'flex min-h-20 flex-col items-start justify-between gap-2 rounded-card border p-3 text-left disabled:cursor-not-allowed disabled:opacity-50',
        pressed ? 'border-accent bg-accent-subtle' : 'border-border hover:bg-surface',
      )}
    >
      <Icon size={20} aria-hidden className={pressed ? 'text-accent' : 'text-muted'} />
      <span className="flex flex-col">
        <span className="text-body font-bold">{label}</span>
        <span className={cx('text-meta', pressed ? 'text-accent' : 'text-muted')}>{state}</span>
      </span>
    </button>
  );
}
