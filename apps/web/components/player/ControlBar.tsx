'use client';

import { formatTime } from '@tabtube/shared';
import {
  ChevronDown,
  Minus,
  Pause,
  Play,
  Plus,
  Repeat,
  RotateCcw,
  SkipBack,
  X,
} from 'lucide-react';
import { useRef, useState } from 'react';
import { buttonClass } from '@/components/ui/Button';
import { IconButton } from '@/components/ui/IconButton';
import { Menu } from '@/components/ui/Menu';
import { copy } from '@/lib/copy';
import { cx } from '@/lib/cx';
import type { Point } from '@/lib/player/ab-loop';
import { nextRate, player, usePlayer } from '@/lib/player/controller';
import { PointEditor } from './PointEditor';

// 指で押す環境では 48px（05 §3）
const button = (className?: string) =>
  buttonClass('secondary', 'md', cx('h-11 pointer-coarse:h-12', className));
const square = 'pointer-coarse:size-12';
const divider = 'hidden h-9 w-px bg-border @min-[1180px]:block';

/** 操作バー。幅が足りないときは、文字を省いてから2段にする */
export function ControlBar({ className }: { className: string }) {
  return (
    <section
      aria-label={copy.player.controls}
      className={cx(
        '@container z-10 border-b border-border bg-bg tall:sticky tall:top-[calc(100vw*9/16)] lg:rounded-control lg:border',
        className,
      )}
    >
      <div className="flex min-h-16 flex-wrap items-center justify-between gap-x-3 gap-y-2 px-3 py-2 lg:px-4">
        <PlayGroup />
        <span aria-hidden className={divider} />
        <SpeedGroup />
        <span aria-hidden className={divider} />
        <LoopGroup />
      </div>
    </section>
  );
}

function PlayGroup() {
  const usable = usePlayer((s) => s.status === 'ready');
  const playing = usePlayer((s) => s.playing);
  const t = copy.player;
  return (
    <div className="flex items-center gap-1.5 max-lg:w-full lg:gap-2">
      <IconButton
        icon={SkipBack}
        size={44}
        className={square}
        label={`${t.restart}（Home）`}
        disabled={!usable}
        onClick={() => player.restart()}
      />
      <button
        type="button"
        title={`${t.backLabel}（←）`}
        aria-label={t.backLabel}
        disabled={!usable}
        onClick={() => player.seekBy(-3)}
        className={button('w-12 px-0!')}
      >
        {t.back}
      </button>
      <button
        type="button"
        title={`${playing ? t.pause : t.play}（Space）`}
        disabled={!usable}
        onClick={() => player.toggle()}
        className={buttonClass(
          'primary',
          'md',
          'h-11 w-24 gap-1.5 px-0! pointer-coarse:h-12 @max-[350px]:w-12',
        )}
      >
        {playing ? <Pause size={18} aria-hidden /> : <Play size={18} aria-hidden />}
        <span className="@max-[350px]:sr-only">{playing ? t.pause : t.play}</span>
      </button>
      <button
        type="button"
        title={`${t.forwardLabel}（→）`}
        aria-label={t.forwardLabel}
        disabled={!usable}
        onClick={() => player.seekBy(3)}
        className={button('w-12 px-0!')}
      >
        {t.forward}
      </button>
      <Clock />
    </div>
  );
}

function Clock() {
  const now = usePlayer((s) => formatTime(s.currentTime));
  const duration = usePlayer((s) => s.duration);
  return (
    <p className="tabular flex items-baseline gap-1 max-lg:ml-auto max-lg:flex-col max-lg:items-end max-lg:gap-0 lg:min-w-37 lg:justify-end">
      <span className="sr-only">{copy.player.now}</span>
      <span className="text-[22px] leading-tight font-bold lg:text-[28px] @min-[1300px]:text-time-lg">
        {now}
      </span>
      <span className="text-meta text-muted lg:text-body">
        / {duration > 0 ? formatTime(duration, false) : '-:--'}
      </span>
    </p>
  );
}

const rateText = (rate: number) => `${Number(rate.toFixed(2))}×`;

function SpeedGroup() {
  const usable = usePlayer((s) => s.status === 'ready');
  const rate = usePlayer((s) => s.rate);
  const rates = usePlayer((s) => s.availableRates);
  const ref = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const t = copy.player;
  return (
    <div role="group" aria-label={t.speed} className="flex items-center gap-2 max-lg:w-full">
      <span aria-hidden className="hidden text-body font-bold @min-[1300px]:inline">
        {t.speed}
      </span>
      <IconButton
        icon={Minus}
        size={44}
        className={square}
        label={`${t.slower}（[）`}
        disabled={!usable || nextRate(rates, rate, -1) === null}
        onClick={() => player.stepRate(-1)}
      />
      <button
        ref={ref}
        type="button"
        aria-label={`${t.chooseSpeed}：${rateText(rate)}`}
        aria-haspopup="menu"
        aria-expanded={open}
        disabled={!usable}
        onClick={() => setOpen(!open)}
        className={button('tabular w-27 px-0! text-[20px] max-lg:flex-1')}
      >
        <ChevronDown size={14} aria-hidden />
        {rateText(rate)}
      </button>
      <IconButton
        icon={Plus}
        size={44}
        className={square}
        label={`${t.faster}（]）`}
        disabled={!usable || nextRate(rates, rate, 1) === null}
        onClick={() => player.stepRate(1)}
      />
      <button
        type="button"
        title={`${t.resetSpeed}（R）`}
        aria-label={t.resetSpeed}
        disabled={!usable || rate === 1}
        onClick={() => player.setRate(1)}
        className={button('min-w-11 px-3!')}
      >
        <RotateCcw
          size={18}
          aria-hidden
          className="hidden @min-[1000px]:block @min-[1300px]:hidden"
        />
        <span className="@min-[1000px]:hidden @min-[1300px]:inline">{t.resetSpeed}</span>
      </button>
      {open && (
        <Menu
          label={t.chooseSpeed}
          anchorRef={ref}
          onClose={() => setOpen(false)}
          items={rates.map((r) => ({
            id: String(r),
            label: rateText(r),
            checked: r === rate,
            onSelect: () => player.setRate(r),
          }))}
        />
      )}
    </div>
  );
}

function LoopGroup() {
  const usable = usePlayer((s) => s.status === 'ready');
  const complete = usePlayer((s) => s.a !== null && s.b !== null);
  const any = usePlayer((s) => s.a !== null || s.b !== null);
  const loop = usePlayer((s) => s.loop);
  const [editing, setEditing] = useState<Point | null>(null);
  const t = copy.player;
  return (
    <div
      role="group"
      aria-label={t.ab}
      className="flex items-center gap-1.5 max-lg:w-full lg:gap-2"
    >
      <span
        aria-hidden
        className="hidden items-center gap-1.5 text-body font-bold @min-[700px]:flex"
      >
        <Repeat size={18} className="text-accent" />
        <span className="hidden @min-[1300px]:inline">{t.ab}</span>
      </span>
      {(['a', 'b'] as const).map((point) => (
        <PointChip
          key={point}
          point={point}
          editing={editing === point}
          onToggle={() => setEditing(editing === point ? null : point)}
          onClose={() => setEditing(null)}
        />
      ))}
      <button
        type="button"
        role="switch"
        aria-checked={loop}
        aria-label={t.ab}
        title={`${t.ab}（L）`}
        disabled={!usable || !complete}
        onClick={() => player.toggleLoop()}
        className={cx(
          'inline-flex h-8 shrink-0 items-center gap-1.5 rounded-pill px-3 text-body font-bold disabled:cursor-not-allowed disabled:opacity-50 pointer-coarse:h-11',
          loop ? 'bg-accent-subtle text-accent' : 'bg-surface text-muted',
        )}
      >
        <span
          aria-hidden
          className={cx(
            'size-2 rounded-pill',
            loop ? 'bg-accent' : 'inset-ring-[1.5px] inset-ring-muted',
          )}
        />
        {loop ? t.on : t.off}
      </button>
      <button
        type="button"
        title={`${t.clear}（C）`}
        aria-label={`A-B ${t.clear}`}
        disabled={!usable || !any}
        onClick={() => player.clearLoop()}
        className={button('min-w-11 px-3!')}
      >
        <X size={18} aria-hidden className="@min-[700px]:hidden" />
        <span className="hidden @min-[700px]:inline">{t.clear}</span>
      </button>
    </div>
  );
}

interface PointChipProps {
  point: Point;
  editing: boolean;
  onToggle: () => void;
  onClose: () => void;
}

function PointChip({ point, editing, onToggle, onClose }: PointChipProps) {
  const ref = useRef<HTMLButtonElement>(null);
  const usable = usePlayer((s) => s.status === 'ready');
  const sec = usePlayer((s) => s[point]);
  const t = copy.player;
  return (
    <>
      <button
        ref={ref}
        type="button"
        title={`${t.adjust[point]}（${point.toUpperCase()}）`}
        aria-label={`${t.adjust[point]}：${sec === null ? t.unset : formatTime(sec)}`}
        aria-haspopup="dialog"
        aria-expanded={editing}
        disabled={!usable}
        onClick={onToggle}
        className={button(
          cx(
            'tabular min-w-29 gap-1.5 px-2! text-item max-lg:min-w-0 max-lg:flex-1 lg:text-[20px]',
            editing && 'inset-ring-2 inset-ring-accent',
          ),
        )}
      >
        <span className="rounded-[4px] bg-accent-subtle px-1.5 py-0.5 text-meta text-accent">
          {t.points[point]}
        </span>
        {sec === null ? <span className="text-muted">--:--.-</span> : formatTime(sec)}
      </button>
      {editing && <PointEditor point={point} anchorRef={ref} onClose={onClose} />}
    </>
  );
}
