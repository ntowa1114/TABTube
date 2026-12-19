'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { useAuth } from '@/components/auth/AuthProvider';
import { GoogleLoginButton } from '@/components/auth/GoogleLoginButton';
import { LoginConsent } from '@/components/auth/LoginConsent';
import { InstrumentFilter } from '@/components/InstrumentFilter';
import { LoadError } from '@/components/LoadError';
import { LegalLinks } from '@/components/shell/LegalLinks';
import { Button, ButtonLink } from '@/components/ui/Button';
import { SearchInput } from '@/components/ui/SearchInput';
import { VideoSection } from '@/components/VideoSection';
import { copy } from '@/lib/copy';
import { cx } from '@/lib/cx';
import type { InstrumentFilterValue } from '@/lib/instruments';
import { pickHighlights } from '@/lib/library';
import { searchHref, watchHref } from '@/lib/links';
import { addRecentSearch } from '@/lib/recent-searches';
import { useLibrary } from '@/lib/use-library';
import { useHistory } from '@/lib/use-me';
import { useIsDesktop } from '@/lib/use-url';
import { useVideoActions } from '@/lib/use-video-actions';
import { openVideoDialog } from '@/lib/video-dialog';
import { IntroVideo } from './IntroVideo';

// このタブで最初に開いたのがトップかどうか。ロゴを押して来たときは、ホームへ移さない
let landedOnTop = typeof window !== 'undefined' && window.location.pathname === '/';

/** S-00 トップ。ログインなしで、ここからすぐに曲を選んで練習できる（90 の A-13） */
export function Top() {
  const { status } = useAuth();
  const router = useRouter();
  const signedIn = status === 'signedIn';
  const [q, setQ] = useState('');

  useEffect(() => {
    if (!signedIn || !landedOnTop) return;
    landedOnTop = false;
    router.replace('/home/');
  }, [signedIn, router]);

  return (
    <div className={cx('mx-auto max-w-[1040px]', !signedIn && 'px-4 pt-8 pb-10 lg:px-8 lg:pt-12')}>
      <div className="flex flex-col items-center text-center">
        <h1 className="text-[32px] leading-snug font-bold lg:text-hero">
          {copy.top.heading.map((line) => (
            <span key={line} className="block">
              {line}
            </span>
          ))}
        </h1>
        <SearchInput
          className="mt-6 w-full max-w-[560px]"
          size="lg"
          placeholder={copy.search.topPlaceholder}
          value={q}
          onChange={setQ}
          onSubmit={(value) => {
            addRecentSearch(value);
            router.push(searchHref({ q: value }));
          }}
        />
        <p className="mt-2 text-meta text-muted">{copy.top.note}</p>
      </div>

      <Highlights />

      {signedIn ? <SignedInLinks /> : status === 'guest' && <LoginInvite />}
      <IntroVideo />

      <footer className="mt-12 text-center">
        {!signedIn && <LegalLinks className="flex-wrap justify-center gap-x-4" />}
        <p className="mt-2 text-meta text-muted">{copy.legal.youtubeApi}</p>
      </footer>
    </div>
  );
}

function Highlights() {
  const { data: library, error, refetch } = useLibrary();
  const [filter, setFilter] = useState<InstrumentFilterValue>('all');
  const desktop = useIsDesktop();
  const count = desktop ? 6 : 4;
  const shared = {
    filter,
    layout: desktop ? ('grid' as const) : ('list' as const),
    skeletons: count,
    ...useVideoActions(),
  };
  const picked = library && pickHighlights(library, filter, { popular: count, latest: count });

  return (
    <div className="mt-8 flex flex-col gap-6">
      <InstrumentFilter value={filter} onChange={setFilter} />
      {error && !library ? (
        <LoadError error={error} onRetry={() => void refetch()} />
      ) : (
        <>
          <VideoSection
            title={copy.library.popular}
            moreHref={searchHref({ sort: 'popular', filter })}
            videos={picked?.popular}
            {...shared}
          />
          <VideoSection
            title={copy.library.latest}
            moreHref={searchHref({ sort: 'new', filter })}
            videos={picked?.latest}
            {...shared}
          />
        </>
      )}
    </div>
  );
}

function LoginInvite() {
  const { signIn } = useAuth();
  const [error, setError] = useState<string | null>(null);
  return (
    <section className="mt-8 flex flex-col items-center gap-3 rounded-control border border-border bg-surface p-5 text-center">
      <p className="text-item font-bold">{copy.top.loginNote}</p>
      <GoogleLoginButton onLogin={() => signIn({ returnTo: '/home/' })} onError={setError} />
      <LoginConsent />
      {error && (
        <p role="alert" className="text-body text-danger">
          {error}
        </p>
      )}
    </section>
  );
}

function SignedInLinks() {
  const { data: history } = useHistory();
  const last = history?.[0];
  return (
    <div className="mt-8 flex flex-wrap justify-center gap-2">
      {last && (
        <ButtonLink href={watchHref(last.youtubeId, last.instrument)} variant="primary">
          {copy.continueCard.resume}
        </ButtonLink>
      )}
      <ButtonLink href="/search/" variant="secondary">
        {copy.library.findSongs}
      </ButtonLink>
      <Button variant="secondary" onClick={() => openVideoDialog({ type: 'register' })}>
        {copy.register.titleLong}
      </Button>
      <ButtonLink href="/me/?tab=playlists" variant="secondary">
        {copy.titles.playlist}
      </ButtonLink>
    </div>
  );
}
