'use client';

import { Drum, Minus, Plus, Timer } from 'lucide-react';
import { useRef, useState, type ReactNode } from 'react';
import { IconButton } from '@/components/ui/IconButton';
import { Select } from '@/components/ui/Select';
import { Switch } from '@/components/ui/Switch';
import { buttonClass } from '@/components/ui/Button';
import { copy } from '@/lib/copy';
import { usePlayer } from '@/lib/player/controller';
import {
  clampBpm,
  COUNT_BEATS,
  countBpm,
  countIn,
  countInBeatsSetting,
  countInEveryLoopSetting,
  countInSetting,
  MAX_BPM,
  MIN_BPM,
  PREROLL_SECONDS,
  prerollSecondsSetting,
  prerollSetting,
  tapBpm,
  useCountIn,
} from '@/lib/player/count-in';
import { useStoredValue, type StoredValue } from '@/lib/stored-value';

const t = copy.player;

/** 右の列の「ツール」。一時的に使う練習の道具を置く（A-21） */
export function ToolsPanel({ disabled }: { disabled: boolean }) {
  return (
    <div className="min-h-0 flex-1 divide-y divide-border overflow-y-auto">
      <Preroll disabled={disabled} />
      <CountIn disabled={disabled} />
    </div>
  );
}

function Tool(props: {
  id: string;
  icon: typeof Timer;
  title: string;
  body: string;
  children: ReactNode;
}) {
  const { id, icon: Icon, title, body, children } = props;
  return (
    <section aria-labelledby={id} className="flex flex-col gap-3 p-4">
      <div>
        <h2 id={id} className="flex items-center gap-2 text-body font-bold">
          <Icon size={16} aria-hidden />
          {title}
        </h2>
        <p className="mt-1 text-meta text-muted">{body}</p>
      </div>
      {children}
    </section>
  );
}

function OnOff(props: { label: string; store: StoredValue<'on' | 'off'>; disabled: boolean }) {
  const value = useStoredValue(props.store);
  return (
    <Switch
      label={props.label}
      checked={value === 'on'}
      disabled={props.disabled}
      onChange={(checked) => props.store.set(checked ? 'on' : 'off')}
    />
  );
}

function Preroll({ disabled }: { disabled: boolean }) {
  const seconds = useStoredValue(prerollSecondsSetting);
  return (
    <Tool id="tool-preroll" icon={Timer} title={t.prerollTitle} body={t.prerollBody}>
      <OnOff label={t.prerollSwitch} store={prerollSetting} disabled={disabled} />
      <Select
        label={t.prerollSeconds}
        options={PREROLL_SECONDS.map((value) => ({ value, label: t.seconds(value) }))}
        value={seconds}
        onChange={(value) => prerollSecondsSetting.set(value)}
      />
    </Tool>
  );
}

function CountIn({ disabled }: { disabled: boolean }) {
  const beats = useStoredValue(countInBeatsSetting);
  const beat = useCountIn((s) => s.beat);
  const bpm = useCountIn((s) => s.bpm);
  const rate = usePlayer((s) => s.rate);
  return (
    <Tool id="tool-count-in" icon={Drum} title={t.countInTitle} body={t.countInBody}>
      <OnOff label={t.countInSwitch} store={countInSetting} disabled={disabled} />
      <OnOff label={t.countInEveryLoop} store={countInEveryLoopSetting} disabled={disabled} />
      <Select
        label={t.countInBeats}
        options={COUNT_BEATS.map((value) => ({ value, label: t.beatsLabel(value) }))}
        value={beats}
        onChange={(value) => countInBeatsSetting.set(value)}
      />
      <TempoField bpm={bpm} rate={rate} />
      <p aria-live="polite" className="text-meta">
        {beat > 0 ? (
          <span className="font-bold text-accent">{t.counting(beat, Number(beats))}</span>
        ) : (
          rate !== 1 && <span className="text-muted">{t.countTempo(countBpm(bpm, rate))}</span>
        )}
      </p>
    </Tool>
  );
}

/** テンポ（1×のとき）。−／＋、数字の入力、曲に合わせたタップで決める。曲ごとに覚える */
function TempoField({ bpm, rate }: { bpm: number; rate: number }) {
  const [text, setText] = useState<string | null>(null);
  const taps = useRef<number[]>([]);
  const commit = () => {
    if (text !== null && text.trim() !== '' && Number.isFinite(Number(text))) {
      countIn.setBpm(Number(text));
    }
    setText(null);
  };
  const tap = () => {
    const now = performance.now();
    // 2秒あいたら、新しく数え直す
    if (now - (taps.current.at(-1) ?? 0) > 2000) taps.current = [];
    taps.current = [...taps.current, now].slice(-8);
    const value = tapBpm(taps.current, rate);
    if (value !== null) countIn.setBpm(value);
  };
  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <label htmlFor="count-in-bpm" className="text-body">
        {t.tempo}
      </label>
      <div className="flex items-center gap-1">
        <IconButton
          icon={Minus}
          size={32}
          label={t.tempoDown}
          disabled={bpm <= MIN_BPM}
          onClick={() => countIn.setBpm(bpm - 1)}
        />
        <input
          id="count-in-bpm"
          type="number"
          inputMode="numeric"
          min={MIN_BPM}
          max={MAX_BPM}
          value={text ?? String(bpm)}
          onChange={(e) => setText(e.target.value)}
          onBlur={commit}
          onKeyDown={(e) => e.key === 'Enter' && commit()}
          className="tabular h-9 w-16 rounded-control border border-border bg-bg text-center text-body pointer-coarse:h-11"
        />
        <IconButton
          icon={Plus}
          size={32}
          label={t.tempoUp}
          disabled={bpm >= MAX_BPM}
          onClick={() => countIn.setBpm(clampBpm(bpm + 1))}
        />
        <button
          type="button"
          title={t.tapHint}
          onClick={tap}
          className={buttonClass('secondary', 'sm', 'ml-1')}
        >
          {t.tap}
        </button>
      </div>
    </div>
  );
}
