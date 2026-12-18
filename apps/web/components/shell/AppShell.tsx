'use client';

import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';
import { useAuth } from '@/components/auth/AuthProvider';
import { copy } from '@/lib/copy';
import { normalizePath } from '@/lib/nav';
import { AppHeader } from './AppHeader';
import { Sidebar, TabBar } from './Navigation';
import { Notices } from './Notices';
import { TabMemory } from './TabMemory';

/** 全画面の骨組み。未ログインのトップとログインの戻り先だけ、ナビゲーションを出さない（02 §1） */
export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const path = normalizePath(pathname);
  const { status } = useAuth();
  const bare = (path === '/' && status !== 'signedIn') || path.startsWith('/auth');

  return (
    <>
      <a
        href="#main"
        className="sr-only z-30 rounded-control bg-bg px-4 py-2 text-accent focus:not-sr-only focus:fixed focus:top-2 focus:left-2"
      >
        {copy.nav.skip}
      </a>
      <TabMemory />
      <AppHeader pathname={pathname} />
      {bare ? (
        <main id="main" tabIndex={-1} className="outline-none">
          {children}
        </main>
      ) : (
        <div className="flex">
          <Sidebar pathname={pathname} />
          {/* 案内バーは本文の列に置く。上に通すとサイドバーが下へずれて、規約のリンクが画面から切れる */}
          <div className="min-w-0 flex-1">
            <Notices pathname={pathname} />
            <main
              id="main"
              tabIndex={-1}
              className="px-4 py-6 pb-[calc(5rem+env(safe-area-inset-bottom))] outline-none lg:px-8 lg:pb-8"
            >
              <div className="max-w-[1040px]">{children}</div>
            </main>
          </div>
          <TabBar pathname={pathname} />
        </div>
      )}
    </>
  );
}
