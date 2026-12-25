'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import type { MouseEvent } from 'react';
import { useAuth } from '@/components/auth/AuthProvider';
import { copy } from '@/lib/copy';
import { cx } from '@/lib/cx';
import { routeOf, TABS, type TabId } from '@/lib/nav';
import { leaveFor } from '@/lib/tab-memory';
import { usePlayerUi } from '@/lib/player/ui';
import { LegalLinks } from './LegalLinks';
import { PracticingBar } from './PracticingBar';

function useTabs(pathname: string) {
  const { status } = useAuth();
  const router = useRouter();
  const active = routeOf(pathname)?.tab;
  const playing = usePlayerUi((s) => s.practicing?.href);
  // 別のタブへ移るときは、そのタブで最後に見ていた場所に戻る。今のタブを押したら、最初の画面を開く
  const open = (id: TabId) => (e: MouseEvent) => {
    if (id === active || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const url = leaveFor(id);
    if (!url) return;
    e.preventDefault();
    router.push(url, { scroll: false });
  };
  return TABS.map((tab) => ({
    ...tab,
    ...(status === 'guest' ? tab.guest : undefined),
    // 動画を開いたままなら、その動画に戻る
    ...(tab.id === 'player' && playing && { href: playing }),
    current: tab.id === active,
    onClick: open(tab.id),
  }));
}

/** PC（1024px 以上）の左側のナビゲーション */
export function Sidebar({ pathname }: { pathname: string }) {
  const tabs = useTabs(pathname);
  return (
    <div className="sticky top-15 hidden h-[calc(100dvh-60px)] w-60 shrink-0 flex-col self-start border-r border-border bg-bg px-4 py-4 lg:flex">
      <nav aria-label={copy.nav.label} className="flex flex-col gap-1">
        {tabs.map(({ id, href, label, icon: Icon, current, onClick }) => (
          <Link
            key={id}
            href={href}
            onClick={onClick}
            aria-current={current ? 'page' : undefined}
            className={cx(
              'relative flex h-10 items-center gap-3 rounded-control px-3 text-body hover:bg-surface pointer-coarse:h-11',
              current &&
                'bg-surface font-bold before:absolute before:left-0 before:h-6 before:w-1 before:rounded-pill before:bg-accent',
            )}
          >
            <Icon size={18} aria-hidden className={current ? undefined : 'text-muted'} />
            {label}
          </Link>
        ))}
      </nav>
      <div className="mt-auto flex flex-col gap-3">
        <PracticingBar className="rounded-control border" />
        <LegalLinks className="flex-col border-t border-border px-3 pt-3" />
      </div>
    </div>
  );
}

/**
 * PC のプレイヤーで、左の余白に浮かべる細いメニュー。ボタン以外は半透明にする。
 * 影は動画にかかるので付けない。狭い画面（iPad の横向きなど）ではアイコンだけにする
 */
export function SlimNav({ pathname }: { pathname: string }) {
  const tabs = useTabs(pathname);
  return (
    <nav
      aria-label={copy.nav.label}
      className="flex w-14 flex-col gap-1 rounded-control border border-border/60 bg-surface/50 py-1 backdrop-blur-sm max-[1100px]:w-11"
    >
      {tabs.map(({ id, href, label, icon: Icon, current, onClick }) => (
        <Link
          key={id}
          href={href}
          onClick={onClick}
          aria-current={current ? 'page' : undefined}
          title={label}
          className={cx(
            'relative flex h-13 flex-col items-center justify-center gap-1 rounded-control text-[10px] whitespace-nowrap -outline-offset-2',
            current ? 'bg-accent-subtle font-bold text-accent' : 'bg-bg text-fg hover:bg-surface',
          )}
        >
          <Icon size={20} aria-hidden />
          <span className="max-[1100px]:sr-only">{label}</span>
        </Link>
      ))}
    </nav>
  );
}

/** スマホ・タブレット縦（1024px 未満）の下のナビゲーション。away なら画面の下に隠しておく */
export function TabBar({ pathname, away }: { pathname: string; away?: boolean }) {
  const tabs = useTabs(pathname);
  return (
    <div
      className={cx(
        'fixed inset-x-0 bottom-0 z-20 bg-bg pb-[env(safe-area-inset-bottom)] duration-160 ease-standard lg:hidden',
        away
          ? 'invisible translate-y-full transition-[translate,visibility]'
          : 'transition-[translate]',
      )}
    >
      <PracticingBar className="border-t" />
      <nav aria-label={copy.nav.label} className="flex border-t border-border">
        {tabs.map(({ id, href, label, icon: Icon, current, onClick }) => (
          <Link
            key={id}
            href={href}
            onClick={onClick}
            aria-current={current ? 'page' : undefined}
            className={cx(
              'flex h-14 flex-1 flex-col items-center justify-center gap-0.5 text-[10px] -outline-offset-2',
              current ? 'bg-surface font-bold text-fg' : 'text-muted',
            )}
          >
            <Icon size={20} aria-hidden />
            {label}
          </Link>
        ))}
      </nav>
    </div>
  );
}
