'use client';

import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';
import { useAuth } from '@/components/auth/AuthProvider';
import { PlayerHost } from '@/components/player/PlayerHost';
import { VideoDialogs } from '@/components/videos/VideoDialogs';
import { copy } from '@/lib/copy';
import { cx } from '@/lib/cx';
import { normalizePath } from '@/lib/nav';
import { usePlayerUi } from '@/lib/player/ui';
import { AppHeader } from './AppHeader';
import { Sidebar, TabBar } from './Navigation';
import { Notices } from './Notices';
import { PlayerHeader } from './PlayerHeader';
import { PlayerSidebar, PlayerTabBar } from './PlayerNav';
import { SessionEffects } from './SessionEffects';
import { TabMemory } from './TabMemory';

/**
 * 全画面の骨組み。未ログインのトップとログインの戻り先だけ、ナビゲーションを出さない（02 §1）。
 * PlayerHost は、どの画面でも同じ位置に置く（動かすと iframe が読み込み直しになる）。
 */
export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const path = normalizePath(pathname);
  const { status } = useAuth();
  const practicing = usePlayerUi((s) => s.practicing !== null);
  const watch = path === '/watch';
  const bare = (path === '/' && status !== 'signedIn') || path.startsWith('/auth');
  const normal = !watch && !bare;

  return (
    <>
      <a
        href="#main"
        className="sr-only z-30 rounded-control bg-bg px-4 py-2 text-accent focus:not-sr-only focus:fixed focus:top-2 focus:left-2"
      >
        {copy.nav.skip}
      </a>
      <TabMemory />
      {/* ログインの戻り先では出さない。元の画面に戻ってから、続きを開く */}
      {!path.startsWith('/auth') && <VideoDialogs />}
      {!path.startsWith('/auth') && <SessionEffects />}
      {watch ? <PlayerHeader /> : <AppHeader pathname={pathname} />}
      <div className="flex">
        {watch ? <PlayerSidebar pathname={pathname} /> : normal && <Sidebar pathname={pathname} />}
        {/* 案内バーは本文の列に置く。上に通すとサイドバーが下へずれて、規約のリンクが画面から切れる */}
        <div key="content" className="min-w-0 flex-1">
          {!bare && <Notices pathname={pathname} />}
          <main key="main" id="main" tabIndex={-1} className="outline-none">
            <div
              key="page"
              hidden={watch}
              className={cx(
                normal && 'px-4 pt-6 lg:px-8 lg:pb-8',
                normal &&
                  (practicing
                    ? 'pb-[calc(9.5rem+env(safe-area-inset-bottom))]'
                    : 'pb-[calc(5rem+env(safe-area-inset-bottom))]'),
              )}
            >
              <div className={normal ? 'max-w-[1040px]' : undefined}>{children}</div>
            </div>
            <PlayerHost key="player" active={watch} />
          </main>
        </div>
        {watch ? <PlayerTabBar pathname={pathname} /> : normal && <TabBar pathname={pathname} />}
      </div>
    </>
  );
}
