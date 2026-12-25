'use client';

import { useEffect, useRef, type PointerEvent } from 'react';
import { copy } from '@/lib/copy';
import { cx } from '@/lib/cx';
import { playerUi, usePlayerUi } from '@/lib/player/ui';
import { Sidebar, TabBar } from './Navigation';

/** 左端にカーソルがとどまってから出すまでの時間。通りすぎただけでは出さない */
const SHOW_DELAY = 80;

const show = () => playerUi.set({ nav: true });
const hide = () => playerUi.set({ nav: false });

/**
 * プレイヤーでは隠しているナビゲーション（02 §2「表示ルール」）。
 * PC は左端にカーソルを寄せるか M キー、タッチは端のつまみで出す。動画には重ねず、全体を右へ押し出す。
 * 幅を毎フレーム変えると動画ごと組み直されてカクつくので、押し出しは1回だけにして、中身は transform で動かす。
 */
export function PlayerSidebar({ pathname }: { pathname: string }) {
  const open = usePlayerUi((s) => s.nav);
  const ref = useRef<HTMLDivElement>(null);
  const focusFirst = useRef(false);
  const timer = useRef<number>(undefined);
  const later = (run: () => void, ms: number) => {
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(run, ms);
  };
  const cancel = () => window.clearTimeout(timer.current);
  useEffect(() => cancel, []);
  useEffect(() => {
    if (open && focusFirst.current) ref.current?.querySelector('a')?.focus();
    focusFirst.current = false;
  }, [open]);

  return (
    <>
      <div hidden={open} className="max-lg:hidden">
        <button
          type="button"
          onFocus={(e) => {
            if (!e.currentTarget.matches(':focus-visible')) return;
            focusFirst.current = true;
            show();
          }}
          onClick={show}
          className="sr-only"
        >
          {copy.player.showNav}
        </button>
        {/* 動画の左の余白（20px）より細くして、動画に重ねない */}
        <div
          onPointerEnter={(e) => e.pointerType === 'mouse' && later(show, SHOW_DELAY)}
          onPointerLeave={cancel}
          className="fixed top-12 bottom-0 left-0 w-4"
        />
        <button
          type="button"
          tabIndex={-1}
          aria-hidden
          onClick={show}
          className="fixed top-1/2 left-0 hidden h-20 w-4 -translate-y-1/2 items-center pointer-coarse:flex"
        >
          <span className="h-14 w-1 rounded-r-pill bg-muted" />
        </button>
      </div>
      {/* 開くときは先に幅を取り（押し出しは1回）、中身を左から滑り込ませる。閉じるときは引っ込み終わってから幅を戻す */}
      <div
        ref={ref}
        onPointerEnter={cancel}
        onPointerOver={cancel}
        // カーソルが離れたら、すぐ閉じる
        onPointerLeave={(e) => {
          if (e.pointerType === 'mouse') hide();
        }}
        onBlur={(e) => {
          if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget)) hide();
        }}
        className={cx(
          'hidden shrink-0 overflow-x-clip *:transition-[translate] *:duration-150 lg:flex',
          // 出し入れとも150ms。引っ込めるときは ease-standard を逆向きにし、出すときの逆再生に見せる
          open
            ? 'w-60 *:translate-x-0 *:ease-standard'
            : 'invisible w-0 transition-[width,visibility] delay-150 duration-0 *:-translate-x-full *:ease-[cubic-bezier(0.8,0,0.8,0.2)]',
        )}
      >
        <Sidebar pathname={pathname} compact />
      </div>
    </>
  );
}

/** スマホ：下端のつまみを押すか上へなぞると、3秒だけ出る */
export function PlayerTabBar({ pathname }: { pathname: string }) {
  const open = usePlayerUi((s) => s.nav);
  const startY = useRef<number | null>(null);
  useEffect(() => {
    if (!open || window.matchMedia('(min-width: 1024px)').matches) return;
    const timer = window.setTimeout(hide, 3000);
    return () => window.clearTimeout(timer);
  }, [open]);

  const onPointerMove = (e: PointerEvent) => {
    if (startY.current !== null && startY.current - e.clientY > 10) show();
  };
  return (
    <>
      <TabBar pathname={pathname} away={!open} />
      <button
        type="button"
        hidden={open}
        aria-label={copy.player.showNav}
        onClick={show}
        onPointerDown={(e) => {
          startY.current = e.clientY;
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={onPointerMove}
        onPointerUp={() => {
          startY.current = null;
        }}
        className="fixed bottom-0 left-1/2 z-20 flex h-[calc(1.5rem+env(safe-area-inset-bottom))] w-24 -translate-x-1/2 touch-none justify-center pt-2 lg:hidden phone-landscape:left-[77.5%]"
      >
        <span className="h-1 w-10 rounded-pill bg-muted" />
      </button>
    </>
  );
}
