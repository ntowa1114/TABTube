'use client';

import { formatTime, parseTime } from '@tabtube/shared';
import { useId, useState, type RefObject } from 'react';
import { buttonClass } from '@/components/ui/Button';
import { Popover } from '@/components/ui/Popover';
import { copy } from '@/lib/copy';
import { cx } from '@/lib/cx';
import { resolvePoint, type Point } from '@/lib/player/ab-loop';
import { player, usePlayer } from '@/lib/player/controller';
import { useIsDesktop } from '@/lib/use-url';

const STEPS = [
  { delta: -1, label: '−1秒' },
  { delta: -0.1, label: '−0.1秒' },
  { delta: 0.1, label: '+0.1秒' },
  { delta: 1, label: '+1秒' },
];

interface PointEditorProps {
  point: Point;
  anchorRef: RefObject<HTMLElement | null>;
  onClose: () => void;
}

/** A点・B点の微調整。PC は押したチップの真上、スマホは下からのシート（どちらも動画には重ねない） */
export function PointEditor({ point, anchorRef, onClose }: PointEditorProps) {
  const id = useId();
  const desktop = useIsDesktop();
  const a = usePlayer((s) => s.a);
  const b = usePlayer((s) => s.b);
  const duration = usePlayer((s) => s.duration);
  const [draft, setDraft] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const sec = point === 'a' ? a : b;
  const t = copy.player;

  const canStep = (delta: number) => {
    if (sec === null) return false;
    const next = resolvePoint({ a, b }, point, sec + delta, duration);
    return next !== null && next !== sec;
  };
  const commit = () => {
    if (draft === null) return;
    setDraft(null);
    if (draft.trim() === '') return;
    const value = parseTime(draft);
    if (value === null) setError(t.badTime);
    else setError(player.setPoint(point, value) ? null : t.order);
  };

  return (
    <Popover
      anchorRef={anchorRef}
      onClose={onClose}
      side="top"
      arrow
      sheet={!desktop}
      role="dialog"
      aria-labelledby={`${id}-title`}
      className={
        desktop
          ? 'w-[330px] p-3'
          : 'rounded-b-none p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] phone-landscape:left-[55%]'
      }
    >
      {/* エラーは見出しの横に出す。下に足すと高くなり、動画に重なる */}
      <div className="flex h-5 items-center justify-between gap-2">
        <h3 id={`${id}-title`} className="shrink-0 text-body font-bold">
          {t.adjust[point]}
        </h3>
        <p id={`${id}-error`} role="alert" className="text-right text-meta text-danger">
          {error}
        </p>
      </div>
      <div className="mt-2 grid grid-cols-4 gap-2">
        {STEPS.map(({ delta, label }) => (
          <button
            key={delta}
            type="button"
            disabled={!canStep(delta)}
            onClick={() => {
              setError(null);
              player.nudge(point, delta);
            }}
            className={buttonClass('secondary', 'md', 'tabular h-11 px-0! text-[13px]')}
          >
            {label}
          </button>
        ))}
      </div>
      <div className="mt-2 flex gap-2">
        <input
          aria-label={`${t.points[point]}の${t.timeInput}`}
          aria-invalid={error ? true : undefined}
          aria-describedby={`${id}-error`}
          autoComplete="off"
          placeholder="--:--.-"
          value={draft ?? (sec === null ? '' : formatTime(sec))}
          onChange={(e) => {
            setDraft(e.target.value);
            setError(null);
          }}
          onFocus={(e) => e.target.select()}
          onBlur={commit}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.nativeEvent.isComposing) commit();
          }}
          className={cx(
            'tabular h-11 min-w-0 flex-1 rounded-control border bg-bg px-3 text-[20px] font-bold focus:inset-ring focus:outline-none',
            error
              ? 'border-danger focus:inset-ring-danger'
              : 'border-border focus:border-accent focus:inset-ring-accent',
          )}
        />
        <button
          type="button"
          onClick={() => {
            setDraft(null);
            setError(player.setPoint(point, player.now()) ? null : t.order);
          }}
          className="h-11 shrink-0 rounded-control border border-accent/30 bg-accent-subtle px-3 text-body font-bold text-accent"
        >
          {t.useCurrent}
        </button>
      </div>
    </Popover>
  );
}
