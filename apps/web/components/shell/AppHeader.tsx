'use client';

import { Plus } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useRequireAuth } from '@/components/auth/AuthProvider';
import { Button } from '@/components/ui/Button';
import { SearchInput } from '@/components/ui/SearchInput';
import { copy } from '@/lib/copy';
import { cx } from '@/lib/cx';
import { searchHref } from '@/lib/links';
import { normalizePath, routeOf } from '@/lib/nav';
import { addRecentSearch } from '@/lib/recent-searches';
import { openVideoDialog } from '@/lib/video-dialog';
import { headerIcon } from './header-icon';
import { Logo } from './Logo';
import { ThemeToggle } from './ThemeToggle';
import { UserMenu } from './UserMenu';

const t = copy.header;
const TOP_LINKS = [
  { href: '/search/', label: t.find },
  { href: searchHref({ filter: 'guitar' }), label: t.guitar },
  { href: searchHref({ filter: 'bass' }), label: t.bass },
];

export function AppHeader({ pathname }: { pathname: string }) {
  const requireAuth = useRequireAuth();
  const route = routeOf(pathname);
  const top = normalizePath(pathname) === '/';
  const register = () => {
    if (requireAuth({ type: 'registerVideo' })) openVideoDialog({ type: 'register' });
  };
  return (
    <header className="sticky top-0 z-20 flex h-14 items-center justify-between gap-4 border-b border-border bg-surface px-4 lg:h-15">
      <div className="flex shrink-0 items-center gap-2">
        <Logo />
        {route && (
          <span className="hidden items-center gap-2 text-body text-muted lg:flex">
            <span aria-hidden>/</span>
            {route.title}
          </span>
        )}
        {top && (
          <nav aria-label={t.links} className="ml-4 hidden items-center gap-1 md:flex">
            {TOP_LINKS.map(({ href, label }) => (
              <Link
                key={href}
                href={href}
                className="inline-flex h-9 items-center rounded-control px-3 text-body text-muted hover:bg-border/60 hover:text-fg pointer-coarse:h-11"
              >
                {label}
              </Link>
            ))}
          </nav>
        )}
      </div>
      {/* 検索の画面とトップには、画面の中に検索窓がある */}
      {route && route.tab !== 'search' && <HeaderSearch />}
      <div className="flex shrink-0 items-center gap-1 lg:gap-2">
        {(route || top) && (
          <>
            <Button
              variant="secondary"
              size="sm"
              icon={Plus}
              className="max-lg:hidden"
              onClick={register}
            >
              {copy.register.title}
            </Button>
            <button
              type="button"
              aria-label={copy.register.title}
              title={copy.register.title}
              onClick={register}
              className={cx(headerIcon, 'lg:hidden')}
            >
              <Plus size={20} aria-hidden />
            </button>
          </>
        )}
        <ThemeToggle />
        <UserMenu menu />
      </div>
    </header>
  );
}

function HeaderSearch() {
  const router = useRouter();
  const [q, setQ] = useState('');
  return (
    <SearchInput
      className="hidden w-full max-w-[480px] lg:block"
      placeholder={t.search}
      value={q}
      onChange={setQ}
      onSubmit={(value) => {
        if (value) addRecentSearch(value);
        setQ('');
        router.push(searchHref({ q: value }));
      }}
    />
  );
}
