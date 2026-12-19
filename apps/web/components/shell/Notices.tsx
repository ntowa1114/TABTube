'use client';

import Link from 'next/link';
import { useSyncExternalStore } from 'react';
import { useAuth } from '@/components/auth/AuthProvider';
import { buttonClass } from '@/components/ui/Button';
import { NoticeBar } from '@/components/ui/NoticeBar';
import { addTargetOn, setAddTarget, useAddTarget } from '@/lib/add-target';
import { copy } from '@/lib/copy';
import { playlistHref } from '@/lib/links';
import { normalizePath } from '@/lib/nav';
import { createStoredValue, useStoredValue } from '@/lib/stored-value';

const guestNotice = createStoredValue('tabtube.guestNotice.v1', ['show', 'closed'], 'show');

function subscribeOnline(listener: () => void) {
  window.addEventListener('online', listener);
  window.addEventListener('offline', listener);
  return () => {
    window.removeEventListener('online', listener);
    window.removeEventListener('offline', listener);
  };
}

export function Notices({ pathname }: { pathname: string }) {
  const { status, signIn } = useAuth();
  const online = useSyncExternalStore(
    subscribeOnline,
    () => navigator.onLine,
    () => true,
  );
  const notice = useStoredValue(guestNotice);
  const path = normalizePath(pathname);
  const showGuest =
    status === 'guest' && notice === 'show' && (path === '/home' || path === '/search');

  const addTarget = useAddTarget();
  const adding = status === 'signedIn' ? addTarget : null;

  return (
    <>
      <div role="status">{!online && <NoticeBar>{copy.offline}</NoticeBar>}</div>
      {adding && addTargetOn(pathname) && (
        <NoticeBar
          onClose={() => setAddTarget(null)}
          action={
            <Link
              href={playlistHref(adding.id)}
              className={buttonClass('ghost', 'sm', 'px-1 text-meta')}
            >
              {copy.playlist.back}
            </Link>
          }
        >
          {copy.playlist.addingTo(adding.name)}
        </NoticeBar>
      )}
      {showGuest && (
        <NoticeBar
          onClose={() => guestNotice.set('closed')}
          action={
            <button
              type="button"
              className={buttonClass('ghost', 'sm', 'px-1 text-meta')}
              onClick={() => void signIn().catch(() => undefined)}
            >
              {copy.nav.login}
            </button>
          }
        >
          {copy.guestNotice}
        </NoticeBar>
      )}
    </>
  );
}
