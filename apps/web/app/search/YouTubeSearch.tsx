'use client';

import { Check, Search, SquarePlay } from 'lucide-react';
import { useRef, useState } from 'react';
import { useAuth, usePendingAction, useRequireAuth } from '@/components/auth/AuthProvider';
import { Thumbnail } from '@/components/Thumbnail';
import { Button, ButtonLink } from '@/components/ui/Button';
import { SectionHeader } from '@/components/ui/SectionHeader';
import { EmptyState, InlineError, Skeleton } from '@/components/ui/States';
import { VideoPreview } from '@/components/videos/VideoPreview';
import { copy } from '@/lib/copy';
import { cx } from '@/lib/cx';
import type { Library } from '@/lib/library';
import { watchHref } from '@/lib/links';
import { useYouTubeLookup, useYouTubeQuota, useYouTubeSearch } from '@/lib/use-video-data';
import { openVideoDialog } from '@/lib/video-dialog';

const t = copy.youtube;

function useRegister() {
  const requireAuth = useRequireAuth();
  return (youtubeId: string) => {
    if (requireAuth({ type: 'registerVideo', youtubeId })) {
      openVideoDialog({ type: 'register', youtubeId });
    }
  };
}

interface YouTubeSearchProps {
  q: string;
  library: Library | undefined;
  /** ライブラリに1件もなかったとき */
  emphasized: boolean;
}

/** YouTube から探す枠と、その結果。回数に限りがあるので、ボタンを押したときだけ検索する */
export function YouTubeSearch({ q, library, emphasized }: YouTubeSearchProps) {
  const { status } = useAuth();
  const requireAuth = useRequireAuth();
  const register = useRegister();
  const [tab, setTab] = useState(true);
  const quota = useYouTubeQuota().data;
  const { data: items, error, isFetching, refetch } = useYouTubeSearch(q, tab);
  const limited = quota?.remaining === 0;
  const resultsRef = useRef<HTMLElement>(null);
  const search = async () => {
    await refetch();
    // 結果は枠の下に出るので、スマホでは画面の外になる
    resultsRef.current?.scrollIntoView({ block: 'start' });
  };

  usePendingAction('youtubeSearch', (action) => {
    if (action.q === q) void search();
  });

  return (
    <>
      <section
        aria-labelledby="youtube-search"
        className={cx(
          'rounded-control border bg-surface p-4',
          emphasized ? 'border-accent' : 'border-border',
        )}
      >
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
          <h2 id="youtube-search" className="flex items-center gap-2 text-item font-bold">
            <SquarePlay size={18} aria-hidden className="shrink-0 text-muted" />
            {limited ? t.limitTitle : t.title}
          </h2>
          <p className="text-meta text-muted">
            {status === 'guest' ? t.needLogin : quota && t.remaining(quota.remaining)}
          </p>
        </div>
        <p className="mt-1 text-body text-muted">{limited ? t.limitBody : t.body}</p>
        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
          <Button
            variant="primary"
            icon={Search}
            loading={isFetching}
            disabled={limited || status === 'loading'}
            onClick={() => {
              if (requireAuth({ type: 'youtubeSearch', q })) void search();
            }}
          >
            {t.title}
          </Button>
          <label className="inline-flex min-h-8 cursor-pointer items-center gap-2 text-body has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-accent pointer-coarse:min-h-11">
            <input
              type="checkbox"
              checked={tab}
              onChange={(e) => setTab(e.target.checked)}
              className="peer sr-only"
            />
            <span
              aria-hidden
              className={cx(
                'inline-flex size-4.5 items-center justify-center rounded-[4px] border',
                tab ? 'border-accent bg-accent text-bg' : 'border-muted bg-bg',
              )}
            >
              {tab && <Check size={12} strokeWidth={3} />}
            </span>
            {t.addTab}
          </label>
        </div>
        {error && !isFetching && !limited && (
          <div className="mt-3">
            <InlineError message={error.message} />
          </div>
        )}
      </section>

      {(items || isFetching) && (
        <section
          ref={resultsRef}
          className="flex scroll-mt-20 flex-col gap-4"
          aria-busy={isFetching}
        >
          <SectionHeader title={t.results}>
            <p className="ml-auto text-meta text-muted">{t.order}</p>
          </SectionHeader>
          {!items ? (
            <div className="flex flex-col gap-3">
              <Skeleton className="h-22" />
              <Skeleton className="h-22" />
              <Skeleton className="h-22" />
            </div>
          ) : items.length === 0 ? (
            <EmptyState title={t.none}>{t.noneHint}</EmptyState>
          ) : (
            <ul className="flex flex-col gap-3">
              {items.map(({ youtubeId, title, channelTitle, registered }) => {
                const known = library?.videoById.get(youtubeId);
                return (
                  <li
                    key={youtubeId}
                    className="flex flex-wrap items-center gap-3 rounded-control border border-border bg-bg p-3"
                  >
                    <Thumbnail
                      youtubeId={youtubeId}
                      className="h-[50px] w-[88px] shrink-0 rounded-[4px] lg:h-[63px] lg:w-28"
                    />
                    <div className="min-w-0 flex-1 basis-40">
                      <h3 title={title} className="line-clamp-2 text-body font-bold break-words">
                        {title}
                      </h3>
                      <p className="truncate text-meta text-muted">{channelTitle}</p>
                    </div>
                    {known || registered ? (
                      <ButtonLink
                        variant="secondary"
                        className="ml-auto"
                        href={watchHref(youtubeId, known?.instruments[0])}
                      >
                        <span className="sr-only">{`${title}：`}</span>
                        {t.registered}
                      </ButtonLink>
                    ) : (
                      <Button
                        variant="primary"
                        className="ml-auto"
                        onClick={() => register(youtubeId)}
                      >
                        <span className="sr-only">{`${title}：`}</span>
                        {copy.register.submit}
                      </Button>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      )}
    </>
  );
}

/** YouTube の URL を貼ったとき。検索結果の代わりに、その動画を1件だけ出す */
export function UrlRegister({
  youtubeId,
  library,
}: {
  youtubeId: string;
  library: Library | undefined;
}) {
  const { status } = useAuth();
  const register = useRegister();
  const known = library?.videoById.get(youtubeId);
  const lookup = useYouTubeLookup(
    youtubeId,
    status === 'signedIn' && library !== undefined && !known,
  );
  const video = known ?? lookup.data?.registered;
  const waiting = !library || (!known && (status === 'loading' || lookup.isLoading));

  return (
    <section className="flex flex-col gap-4">
      <SectionHeader title={t.fromUrl} />
      {waiting ? (
        <Skeleton className="h-20" />
      ) : lookup.error && !lookup.data ? (
        <InlineError message={lookup.error.message} onRetry={() => void lookup.refetch()} />
      ) : (
        <>
          <VideoPreview
            youtubeId={youtubeId}
            title={video?.songTitle ?? (lookup.data?.ytTitle || copy.register.youtubeVideo)}
            note={video?.artist.name ?? lookup.data?.ytChannel}
          >
            {video ? (
              <ButtonLink
                variant="primary"
                className="ml-auto"
                href={watchHref(youtubeId, video.instruments[0])}
              >
                {copy.register.open}
              </ButtonLink>
            ) : (
              <Button
                variant="primary"
                className="ml-auto"
                disabled={!!lookup.data?.unavailableMessage}
                onClick={() => register(youtubeId)}
              >
                {copy.register.title}
              </Button>
            )}
          </VideoPreview>
          {video ? (
            <p className="text-body text-muted">{copy.register.already}</p>
          ) : (
            lookup.data?.unavailableMessage && (
              <InlineError message={lookup.data.unavailableMessage} />
            )
          )}
        </>
      )}
    </section>
  );
}
