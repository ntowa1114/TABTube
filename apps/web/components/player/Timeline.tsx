'use client';

import { formatTime } from '@tabtube/shared';
import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type PointerEvent,
} from 'react';
import { copy } from '@/lib/copy';
import { cx } from '@/lib/cx';
import { pointRange, type Point } from '@/lib/player/ab-loop';
import { player, usePlayer } from '@/lib/player/controller';
import { placeLabels, sectionColors, ticks } from '@/lib/player/timeline';
import type { Loop } from '@/lib/use-loop-mutations';

/** 練習用タイムライン。押した位置へ移動し、つまみで A・B を決める */
export function Timeline({ loops }: { loops: Loop[] }) {
  const areaRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const duration = usePlayer((s) => s.duration);
  const usable = usePlayer((s) => s.status === 'ready' && s.duration > 0);
  const a = usePlayer((s) => s.a);
  const b = usePlayer((s) => s.b);
  const loop = usePlayer((s) => s.loop);
  const loopId = usePlayer((s) => s.loopId);

  useEffect(() => {
    const area = areaRef.current;
    if (!area || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(([entry]) => setWidth(entry!.contentRect.width));
    observer.observe(area);
    return () => observer.disconnect();
  }, []);

  const percent = (sec: number) => `${duration > 0 ? Math.min(100, (sec / duration) * 100) : 0}%`;
  const timeAt = (clientX: number) => {
    const rect = areaRef.current!.getBoundingClientRect();
    const ratio = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
    return ratio * duration;
  };
  const named = loops.map((l, i) => ({ ...l, name: l.name || copy.player.sectionName(i + 1) }));
  const colors = sectionColors(loops);
  const sectionStyle = (id: string | null) =>
    ({ '--section': (id && colors.get(id)) ?? 'var(--tt-accent)' }) as CSSProperties;
  const labels = placeLabels(named, duration, width);
  const rows = labels.some((l) => l.row === 1) ? 2 : 1;
  // 近すぎるときは、つまみを左右にずらして両方つかめるようにする
  const gap = a !== null && b !== null && duration > 0 ? ((b - a) / duration) * width : Infinity;
  const shift = gap < 24 ? (24 - gap) / 2 : 0;

  return (
    <>
      <div className="flex items-center justify-between text-body leading-5 font-bold lg:hidden">
        <h2>{copy.player.timeline}</h2>
        {loop && <p className="text-accent">{copy.player.abOn}</p>}
      </div>
      <div ref={areaRef} className={cx('relative max-lg:mt-1.5', !usable && 'opacity-50')}>
        <div className="relative" style={{ height: rows * 22 }}>
          {width > 0 &&
            duration > 0 &&
            named.map((l, i) => {
              const { left, width: w, row, short } = labels[i]!;
              const current = l.loopId === loopId;
              return (
                <button
                  key={l.loopId}
                  type="button"
                  disabled={!usable}
                  aria-label={`${i + 1} ${l.name}`}
                  title={`${i + 1} ${l.name}`}
                  onClick={() => player.loadLoop(l)}
                  style={{ ...sectionStyle(l.loopId), left, maxWidth: w, top: row * 22 }}
                  className={cx(
                    'absolute flex h-5 items-center gap-1 rounded-[4px] px-1.5 text-meta leading-none pointer-coarse:after:absolute pointer-coarse:after:-inset-2',
                    current ? 'bg-(--section) text-bg' : 'border border-(--section)/50 bg-bg',
                  )}
                >
                  <span className={cx('tabular font-bold', !current && 'text-(--section)')}>
                    {i + 1}
                  </span>
                  {!short && <span className="truncate leading-4">{l.name}</span>}
                </button>
              );
            })}
        </div>

        <div
          title={copy.player.seekHint}
          onPointerDown={(e) => {
            if (usable && e.button === 0) player.jump(timeAt(e.clientX));
          }}
          className={cx('relative mt-1 h-7 rounded-[4px] bg-border/50', usable && 'cursor-pointer')}
        >
          {/* 保存した区間は薄く、今の A-B はその上に濃く */}
          {duration > 0 &&
            loops.map((l) => (
              <div
                key={l.loopId}
                data-section={l.loopId}
                className="absolute inset-y-0 min-w-0.5 border-t-2 border-(--section) bg-(--section)/20"
                style={{
                  ...sectionStyle(l.loopId),
                  left: percent(l.startSec),
                  width: percent(l.endSec - l.startSec),
                }}
              />
            ))}
          {a !== null && b !== null && (
            <div
              className="absolute inset-y-0 bg-(--section)/35"
              style={{ ...sectionStyle(loopId), left: percent(a), width: percent(b - a) }}
            />
          )}
          {[a, b].map(
            (sec, i) =>
              sec !== null && (
                <div
                  key={i}
                  className="absolute -top-1 bottom-0 w-0.5 -translate-x-1/2 bg-accent"
                  style={{ left: percent(sec) }}
                />
              ),
          )}
          <NowLine />
        </div>

        <div className="relative mt-1 h-5 text-meta text-muted">
          <span className="tabular absolute left-0 leading-5">0:00</span>
          {ticks(duration, width).map((t) => (
            <span
              key={t}
              className="tabular absolute -translate-x-1/2 leading-5"
              style={{ left: percent(t) }}
            >
              {formatTime(t, false)}
            </span>
          ))}
          <span className="tabular absolute right-0 leading-5">
            {duration > 0 ? formatTime(duration, false) : '-:--'}
          </span>
          {a !== null && (
            <Handle point="a" sec={a} shift={-shift} {...{ timeAt, percent, usable }} />
          )}
          {b !== null && (
            <Handle point="b" sec={b} shift={shift} {...{ timeAt, percent, usable }} />
          )}
        </div>
      </div>
    </>
  );
}

/** 0.1秒ごとに動くので、ここだけを描き直す */
function NowLine() {
  const ratio = usePlayer((s) => (s.duration > 0 ? Math.min(1, s.currentTime / s.duration) : 0));
  return (
    <div
      className="pointer-events-none absolute -inset-y-1 w-0.5 -translate-x-1/2 bg-fg"
      style={{ left: `${ratio * 100}%` }}
    />
  );
}

interface HandleProps {
  point: Point;
  sec: number;
  shift: number;
  usable: boolean;
  timeAt: (clientX: number) => number;
  percent: (sec: number) => string;
}

function Handle({ point, sec, shift, usable, timeAt, percent }: HandleProps) {
  const a = usePlayer((s) => s.a);
  const b = usePlayer((s) => s.b);
  const duration = usePlayer((s) => s.duration);
  const [min, max] = pointRange({ a, b }, point, duration);
  // つまんだ位置とつまみの中心のずれを、動かす間も保つ
  const grab = useRef<number | null>(null);

  const onPointerDown = (e: PointerEvent<HTMLButtonElement>) => {
    if (!usable || e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const rect = e.currentTarget.getBoundingClientRect();
    grab.current = e.clientX - (rect.left + rect.width / 2 - shift);
  };
  const onPointerMove = (e: PointerEvent) => {
    if (grab.current !== null) player.movePoint(point, timeAt(e.clientX - grab.current));
  };
  const onPointerEnd = () => {
    grab.current = null;
  };
  const onKeyDown = (e: KeyboardEvent) => {
    const direction = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1 }[e.key];
    if (!direction) return;
    e.preventDefault();
    player.movePoint(point, sec + direction * (e.shiftKey ? 1 : 0.1));
  };
  const minutes = Math.floor(sec / 60);
  return (
    <button
      type="button"
      role="slider"
      aria-label={copy.player.points[point]}
      aria-valuemin={min}
      aria-valuemax={Number.isFinite(max) ? max : undefined}
      aria-valuenow={sec}
      aria-valuetext={`${copy.player.points[point]} ${minutes}分${(sec - minutes * 60).toFixed(1)}秒`}
      disabled={!usable}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerEnd}
      onPointerCancel={onPointerEnd}
      onKeyDown={onKeyDown}
      style={{ left: `calc(${percent(sec)} + ${shift}px)` }}
      className="absolute top-0 flex size-5 -translate-x-1/2 cursor-ew-resize touch-none items-center justify-center rounded-[4px] bg-accent text-meta font-bold text-bg after:absolute after:-inset-x-1 after:-inset-y-2 pointer-coarse:after:-inset-x-2 pointer-coarse:after:-inset-y-3"
    >
      {point.toUpperCase()}
    </button>
  );
}
