'use client';

import { Settings, User } from 'lucide-react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useAuth } from '@/components/auth/AuthProvider';
import { ButtonLink } from '@/components/ui/Button';
import { copy } from '@/lib/copy';
import { cx } from '@/lib/cx';
import { Favorites, HistoryList, Uploads } from './MyVideos';
import { Playlists } from './Playlists';

/** 最初は再生履歴（続きから練習しやすいように） */
const TABS = [
  { id: 'history', Content: HistoryList },
  { id: 'favorites', Content: Favorites },
  { id: 'playlists', Content: Playlists },
  { id: 'uploads', Content: Uploads },
] as const;

/** S-05 マイページ */
export function Me() {
  const { user } = useAuth();
  const param = useSearchParams().get('tab');
  const { id: current, Content } = TABS.find((tab) => tab.id === param) ?? TABS[0];
  return (
    <div className="flex flex-col gap-5">
      <div className="flex items-center gap-3">
        {user?.picture ? (
          <img
            src={user.picture}
            alt=""
            width={48}
            height={48}
            referrerPolicy="no-referrer"
            className="size-12 shrink-0 rounded-pill bg-surface"
          />
        ) : (
          <span className="inline-flex size-12 shrink-0 items-center justify-center rounded-pill border border-border bg-surface text-muted">
            <User size={24} aria-hidden />
          </span>
        )}
        <h1 className="min-w-0 flex-1 truncate text-[20px] font-bold">
          {user?.name || copy.me.noName}
        </h1>
        <ButtonLink href="/me/settings/" variant="secondary" icon={Settings}>
          {copy.titles.settings}
        </ButtonLink>
      </div>
      <nav
        aria-label={copy.me.tabsLabel}
        className="-mx-4 flex overflow-x-auto border-b border-border px-2 lg:mx-0 lg:px-0"
      >
        {TABS.map(({ id }) => (
          <Link
            key={id}
            href={id === TABS[0].id ? '/me/' : `/me/?tab=${id}`}
            replace
            scroll={false}
            aria-current={id === current ? 'page' : undefined}
            className={cx(
              'flex h-11 shrink-0 items-center border-b-2 px-1.5 text-body -outline-offset-2 lg:px-4',
              id === current
                ? 'border-tab-line font-bold text-fg'
                : 'border-transparent text-muted hover:text-fg',
            )}
          >
            {copy.me.tabs[id]}
          </Link>
        ))}
      </nav>
      <Content />
    </div>
  );
}
