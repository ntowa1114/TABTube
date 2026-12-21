'use client';

import { formatTime } from '@tabtube/shared';
import {
  Bookmark,
  ChevronDown,
  Minus,
  Pause,
  Play,
  Plus,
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
import { useCountIn } from '@/lib/player/count-in';
import { useSpeedHintAvailable, useSpeedList } from '@/lib/player/speed-list';
import type { Loop } from '@/lib/use-loop-mutations';
import { useIsDesktop } from '@/lib/use-url';
import { PointEditor } from './PointEditor';
import { Timeline } from './Timeline';
import { useStepRate } from './use-step-rate';

// 指で押す環境では 48px（05 §3）
const button = (className?: string) =>
  buttonClass('secondary', 'md', cx('h-11 pointer-coarse:h-12', className));
const square = 'pointer-coarse:size-12';
const t = copy.player;

interface PracticePanelProps {
  loops: Loop[];
  onSetPoint: (point: Point) => void;
  /** 保存できる下書きがあるとき。押すと下書きへ移る（スマホでは離れた場所にあるため） */
  onSaveDraft?: () => void;
}

/**
 * 動画の真下の操作パネル。PC は再生・ゲージ・A-B を1枚にまとめる。
 * スマホは操作ボタンとゲージを分けて、ボタンだけを動画と一緒に上へ固定する。
 */
export function PracticePanel({ loops, onSetPoint, onSaveDraft }: PracticePanelProps) {
  const desktop = useIsDesktop();
  return (
    <div className="contents lg:@container lg:block lg:rounded-control lg:border lg:border-border lg:bg-bg lg:px-4 lg:py-3">
      <section
        aria-label={t.controls}
        className="z-10 order-2 border-b border-border bg-bg px-3 py-2 phone-landscape:col-start-2 tall:sticky tall:top-[calc(100vw*9/16)] lg:z-auto lg:border-0 lg:p-0"
      >
        {desktop ? (
          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 @min-[660px]:grid @min-[660px]:grid-cols-[minmax(0,1fr)_auto_minmax(max-content,1fr)]">
            <Clock />
            <PlayButtons />
            <SpeedGroup />
          </div>
        ) : (
          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between gap-1.5">
              <PlayButtons />
              <Clock />
            </div>
            <SpeedGroup />
            <div role="group" aria-label={t.ab} className="flex items-center gap-1.5">
              <PointTime point="a" labelled />
              <PointTime point="b" labelled />
              <LoopSwitch />
              <ClearButton />
            </div>
          </div>
        )}
      </section>

      <section
        aria-label={t.timeline}
        className="order-3 border-b border-border bg-bg px-4 py-3 phone-landscape:col-start-2 lg:mt-2 lg:border-0 lg:p-0"
      >
        <Timeline loops={loops} />
        <div
          role="group"
          aria-label={desktop ? t.ab : t.setPoints}
          className="mt-2 flex flex-wrap items-center gap-2"
        >
          {(['a', 'b'] as const).map((point) => (
            <div key={point} className="flex gap-1 max-lg:flex-1 @min-[660px]:mr-2">
              <SetButton point={point} onSet={onSetPoint} />
              {desktop && <PointTime point={point} />}
            </div>
          ))}
          {desktop ? (
            <div className="ml-auto flex items-center gap-2">
              <LoopSwitch />
              <ClearButton />
            </div>
          ) : (
            onSaveDraft && (
              <button
                type="button"
                onClick={onSaveDraft}
                className={buttonClass('primary', 'md', 'h-11 px-3! pointer-coarse:h-12')}
              >
                <Bookmark size={16} aria-hidden />
                {t.save}
              </button>
            )
          )}
        </div>
      </section>
    </div>
  );
}

function PlayButtons() {
  const usable = usePlayer((s) => s.status === 'ready');
  const playing = usePlayer((s) => s.playing);
  /** カウントインの間は、再生ボタンに拍を出す。押すとやめる */
  const beat = useCountIn((s) => s.beat);
  const beats = useCountIn((s) => s.beats);
  return (
    <div className="flex items-center gap-1.5 lg:gap-2">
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
        title={beat > 0 ? t.countingHint : `${playing ? t.pause : t.play}（Space）`}
        aria-label={beat > 0 ? t.counting(beat, beats) : undefined}
        disabled={!usable}
        onClick={() => player.toggle()}
        className={buttonClass(
          'primary',
          'md',
          'h-12 w-24 gap-1.5 px-0! pointer-coarse:h-12 max-[350px]:w-12 lg:text-item @min-[660px]:w-32',
        )}
      >
        {beat > 0 ? (
          <span aria-hidden className="tabular text-[20px] font-bold">
            {beat}
            <span className="text-body font-normal opacity-70"> / {beats}</span>
          </span>
        ) : (
          <>
            {playing ? <Pause size={20} aria-hidden /> : <Play size={20} aria-hidden />}
            <span className="max-[350px]:sr-only">{playing ? t.pause : t.play}</span>
          </>
        )}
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
    </div>
  );
}

function Clock() {
  const now = usePlayer((s) => formatTime(s.currentTime));
  const duration = usePlayer((s) => s.duration);
  return (
    <p className="tabular flex items-baseline gap-1 max-lg:flex-col max-lg:items-end max-lg:gap-0">
      <span className="sr-only">{t.now}</span>
      <span className="text-[22px] leading-tight font-bold lg:text-[28px] @min-[840px]:text-time-lg">
        {now}
      </span>
      <span className="text-meta text-muted lg:text-body lg:@max-[660px]:hidden">
        / {duration > 0 ? formatTime(duration, false) : '-:--'}
      </span>
    </p>
  );
}

const rateText = (rate: number) => `${Number(rate.toFixed(2))}×`;

function SpeedGroup() {
  const usable = usePlayer((s) => s.status === 'ready');
  const rate = usePlayer((s) => s.rate);
  const rates = useSpeedList();
  const stepRate = useStepRate();
  /** 端でも、案内をまだ出せるなら押せるようにしておく */
  const hint = useSpeedHintAvailable();
  const ref = useRef<HTMLButtonElement>(null);
  /** 開いているときの、一覧の高さの上限 */
  const [room, setRoom] = useState<number | null>(null);
  const toggle = () => {
    if (room !== null) return setRoom(null);
    // 上に出すと動画に重なるので、必ず下に収まる高さにする
    const below = window.innerHeight - ref.current!.getBoundingClientRect().bottom;
    setRoom(Math.max(80, below - 24));
  };
  return (
    <div
      role="group"
      aria-label={t.speed}
      className="flex items-center gap-2 lg:justify-self-end lg:@max-[840px]:gap-1.5"
    >
      <IconButton
        icon={Minus}
        size={44}
        className={square}
        label={`${t.slower}（[）`}
        disabled={!usable || (nextRate(rates, rate, -1) === null && !hint)}
        onClick={() => stepRate(-1)}
      />
      <button
        ref={ref}
        type="button"
        title={t.chooseSpeed}
        aria-label={`${t.chooseSpeed}：${rateText(rate)}`}
        aria-haspopup="menu"
        aria-expanded={room !== null}
        disabled={!usable}
        onClick={toggle}
        className={button('tabular w-24 gap-1.5 px-0! text-[20px] max-lg:flex-1')}
      >
        <ChevronDown size={14} aria-hidden />
        {rateText(rate)}
      </button>
      <IconButton
        icon={Plus}
        size={44}
        className={square}
        label={`${t.faster}（]）`}
        disabled={!usable || (nextRate(rates, rate, 1) === null && !hint)}
        onClick={() => stepRate(1)}
      />
      <button
        type="button"
        title={`${t.resetSpeed}（R）`}
        aria-label={t.resetSpeed}
        disabled={!usable || rate === 1}
        onClick={() => player.setRate(1)}
        className={button('min-w-11 px-3! lg:@max-[660px]:hidden')}
      >
        <RotateCcw size={18} aria-hidden className="hidden lg:block" />
        <span className="lg:hidden">{t.resetSpeed}</span>
      </button>
      {room !== null && (
        <Menu
          label={t.chooseSpeed}
          anchorRef={ref}
          maxHeight={room}
          onClose={() => setRoom(null)}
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

/** 今の再生位置を A点・B点にする。次に押すほうを色で示す */
function SetButton({ point, onSet }: { point: Point; onSet: (point: Point) => void }) {
  const usable = usePlayer((s) => s.status === 'ready');
  const opened = usePlayer((s) => s.loopId !== null);
  const next = usePlayer((s) => (s.a === null ? 'a' : s.b === null ? 'b' : null));
  return (
    <button
      type="button"
      title={`${opened ? t.setNewHint : t.setHint}（${point.toUpperCase()}）`}
      disabled={!usable}
      onClick={() => onSet(point)}
      className={button(
        cx(
          'px-3! max-lg:flex-1',
          next === point && 'border-accent! bg-accent-subtle! text-accent!',
        ),
      )}
    >
      {t.setPoint[point]}
    </button>
  );
}

/** 点の時刻。押すと 0.1秒単位で調整できる */
function PointTime({ point, labelled }: { point: Point; labelled?: boolean }) {
  const ref = useRef<HTMLButtonElement>(null);
  const [editing, setEditing] = useState(false);
  const usable = usePlayer((s) => s.status === 'ready');
  const sec = usePlayer((s) => s[point]);
  return (
    <>
      <button
        ref={ref}
        type="button"
        title={t.adjust[point]}
        aria-label={`${t.adjust[point]}：${sec === null ? t.unset : formatTime(sec)}`}
        aria-haspopup="dialog"
        aria-expanded={editing}
        disabled={!usable}
        onClick={() => setEditing(!editing)}
        className={button(
          cx(
            'tabular min-w-26 gap-1.5 px-2! text-item max-lg:min-w-0 max-lg:flex-1 lg:text-[20px]',
            editing && 'inset-ring-2 inset-ring-accent',
          ),
        )}
      >
        {labelled && (
          <span className="rounded-[4px] bg-accent-subtle px-1.5 py-0.5 text-meta text-accent">
            {t.points[point]}
          </span>
        )}
        {sec === null ? <span className="text-muted">--:--.-</span> : formatTime(sec)}
        {!labelled && <ChevronDown size={14} aria-hidden className="text-muted" />}
      </button>
      {editing && <PointEditor point={point} anchorRef={ref} onClose={() => setEditing(false)} />}
    </>
  );
}

function LoopSwitch() {
  const usable = usePlayer((s) => s.status === 'ready' && s.a !== null && s.b !== null);
  const loop = usePlayer((s) => s.loop);
  return (
    <button
      type="button"
      role="switch"
      aria-checked={loop}
      aria-label={t.ab}
      title={`${t.ab}（L）`}
      disabled={!usable}
      onClick={() => player.toggleLoop()}
      className={cx(
        'inline-flex h-9 shrink-0 items-center gap-1.5 rounded-pill px-3 text-body font-bold disabled:cursor-not-allowed disabled:opacity-50 pointer-coarse:h-11',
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
      <span className="hidden @min-[660px]:inline">{t.loop}</span>
      {loop ? t.on : t.off}
    </button>
  );
}

function ClearButton() {
  const usable = usePlayer((s) => s.status === 'ready' && (s.a !== null || s.b !== null));
  const opened = usePlayer((s) => s.loopId !== null);
  const label = opened ? t.leave : t.clear;
  return (
    <button
      type="button"
      title={`${opened ? t.leaveHint : t.clear}（C）`}
      aria-label={opened ? t.leaveHint : `A-B ${t.clear}`}
      disabled={!usable}
      onClick={() => player.clearLoop()}
      className={button('min-w-11 px-3!')}
    >
      <X size={18} aria-hidden className="lg:hidden" />
      <span className="hidden lg:inline">{label}</span>
    </button>
  );
}
