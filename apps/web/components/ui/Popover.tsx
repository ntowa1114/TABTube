'use client';

import {
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useRef,
  type ComponentProps,
  type RefObject,
} from 'react';
import { cx } from '@/lib/cx';

type Side = 'top' | 'bottom';

interface Box {
  left: number;
  top: number;
  width: number;
  height: number;
}

const MARGIN = 8;

/** 画面からはみ出すときは反対側に出し、左右は画面の中に収める */
export function placePopover(
  anchor: Box,
  size: { width: number; height: number },
  viewport: { width: number; height: number },
  side: Side,
  align: 'start' | 'center' | 'end',
  gap: number,
): { left: number; top: number; side: Side } {
  const above = anchor.top - gap - size.height;
  const below = anchor.top + anchor.height + gap;
  const fitsAbove = above >= MARGIN;
  const fitsBelow = below + size.height <= viewport.height - MARGIN;
  const actual: Side =
    side === 'top'
      ? fitsAbove || !fitsBelow
        ? 'top'
        : 'bottom'
      : fitsBelow || !fitsAbove
        ? 'bottom'
        : 'top';
  const wanted =
    align === 'start'
      ? anchor.left
      : align === 'end'
        ? anchor.left + anchor.width - size.width
        : anchor.left + (anchor.width - size.width) / 2;
  const max = Math.max(MARGIN, viewport.width - size.width - MARGIN);
  return {
    left: Math.min(Math.max(wanted, MARGIN), max),
    top: actual === 'top' ? above : below,
    side: actual,
  };
}

interface PopoverProps extends Omit<ComponentProps<'div'>, 'popover'> {
  /** 押した要素。ここを基準に出し、閉じたらフォーカスを戻す */
  anchorRef: RefObject<HTMLElement | null>;
  onClose: () => void;
  side?: Side;
  align?: 'start' | 'center' | 'end';
  /** 押した要素へ向けた矢印 */
  arrow?: boolean;
  /** 押した要素の近くではなく、画面の下端に出す。位置は className で決める */
  sheet?: boolean;
}

/**
 * 小さな浮き部品。開いている間だけ描画して使う。余白は使う側が className で付ける。外側のクリックと Esc で閉じる。
 * モーダルの中でも一番上に出るよう、ブラウザの popover（トップレイヤー）を使う。
 */
export function Popover({
  anchorRef,
  onClose,
  side = 'top',
  align = 'center',
  arrow = false,
  sheet = false,
  className,
  children,
  ...rest
}: PopoverProps) {
  const ref = useRef<HTMLDivElement>(null);
  const arrowRef = useRef<HTMLSpanElement>(null);
  const close = useEffectEvent(onClose);

  useLayoutEffect(() => {
    const el = ref.current;
    const anchor = anchorRef.current;
    if (!el || !anchor) return;
    el.showPopover();
    if (sheet) return;
    const place = () => {
      const a = anchor.getBoundingClientRect();
      const pos = placePopover(
        a,
        { width: el.offsetWidth, height: el.offsetHeight },
        { width: window.innerWidth, height: window.innerHeight },
        side,
        align,
        arrow ? 10 : 4,
      );
      el.style.left = `${pos.left}px`;
      el.style.top = `${pos.top}px`;
      el.dataset.side = pos.side;
      if (arrowRef.current) {
        arrowRef.current.style.left = `${a.left + a.width / 2 - pos.left - 5}px`;
      }
    };
    place();
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, { capture: true, passive: true });
    return () => {
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', place, { capture: true });
    };
  }, [anchorRef, side, align, arrow, sheet]);

  useEffect(() => {
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Node;
      if (ref.current?.contains(target) || anchorRef.current?.contains(target)) return;
      close();
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      // 後ろのモーダルやプレイヤーまで閉じないよう、ここで止める
      e.preventDefault();
      e.stopPropagation();
      close();
      anchorRef.current?.focus();
    };
    document.addEventListener('pointerdown', onPointerDown, true);
    document.addEventListener('keydown', onKeyDown, true);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown, true);
      document.removeEventListener('keydown', onKeyDown, true);
    };
  }, [anchorRef]);

  return (
    <div
      {...rest}
      ref={ref}
      popover="manual"
      className={cx(
        'tt-popover group/popover fixed m-0 overflow-visible rounded-control border border-border bg-bg text-fg shadow-overlay',
        sheet ? 'top-auto right-0 bottom-0 left-0 w-auto' : 'inset-auto',
        className,
      )}
    >
      {children}
      {arrow && !sheet && (
        <span
          ref={arrowRef}
          aria-hidden
          className="absolute -bottom-[6px] size-2.5 rotate-45 border-r border-b border-border bg-bg group-data-[side=bottom]/popover:-top-[6px] group-data-[side=bottom]/popover:bottom-auto group-data-[side=bottom]/popover:rotate-225"
        />
      )}
    </div>
  );
}
