'use client';

import { Plus, Search } from 'lucide-react';
import Link from 'next/link';
import { useRequireAuth } from '@/components/auth/AuthProvider';
import { Button } from '@/components/ui/Button';
import { copy } from '@/lib/copy';
import { routeOf } from '@/lib/nav';
import { openVideoDialog } from '@/lib/video-dialog';
import { Logo } from './Logo';
import { UserMenu } from './UserMenu';

export function AppHeader({ pathname }: { pathname: string }) {
  const requireAuth = useRequireAuth();
  const route = routeOf(pathname);
  // トップは画面の中に大きな検索窓があるので出さない（S-00）
  const showSearch = route !== undefined && route.tab !== 'search';
  return (
    <header className="sticky top-0 z-20 flex h-14 items-center justify-between gap-4 border-b border-border bg-surface px-4 lg:h-15">
      <div className="flex items-center gap-2">
        <Logo />
        {route && (
          <span className="hidden items-center gap-2 text-body text-muted lg:flex">
            <span aria-hidden>/</span>
            {route.title}
          </span>
        )}
      </div>
      <div className="flex items-center gap-3">
        {showSearch && (
          <Link
            href="/search/"
            className="hidden h-8 w-[190px] items-center gap-2 rounded-control border border-border bg-bg px-3 text-meta text-muted hover:border-accent lg:inline-flex pointer-coarse:h-11"
          >
            <Search size={14} aria-hidden />
            {copy.header.search}
          </Link>
        )}
        {route?.tab === 'search' && (
          <Button
            variant="secondary"
            size="sm"
            icon={Plus}
            onClick={() => {
              if (requireAuth({ type: 'registerVideo' })) openVideoDialog({ type: 'register' });
            }}
          >
            {copy.register.title}
          </Button>
        )}
        <UserMenu />
      </div>
    </header>
  );
}
