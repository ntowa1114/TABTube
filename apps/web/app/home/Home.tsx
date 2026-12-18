'use client';

import { ContinueCard } from '@/components/ContinueCard';
import { InstrumentFilter } from '@/components/InstrumentFilter';
import { LoadError } from '@/components/LoadError';
import { PageHeading } from '@/components/PageHeading';
import { ButtonLink } from '@/components/ui/Button';
import { SectionHeader } from '@/components/ui/SectionHeader';
import { EmptyState, Skeleton } from '@/components/ui/States';
import { VideoSection } from '@/components/VideoSection';
import { useAuth } from '@/components/auth/AuthProvider';
import { copy } from '@/lib/copy';
import { pickHighlights, type Library } from '@/lib/library';
import { searchHref } from '@/lib/links';
import { useHistory, useLoops } from '@/lib/use-me';
import { useLibrary } from '@/lib/use-library';
import { useFilterParam, useIsDesktop } from '@/lib/use-url';
import { useVideoActions } from '@/lib/use-video-actions';

/** S-01 ホーム */
export function Home() {
  const { data: library, error, refetch } = useLibrary();
  const [filter, setFilter] = useFilterParam();
  const desktop = useIsDesktop();
  const shared = { filter, ...useVideoActions() };
  const picked =
    library &&
    pickHighlights(
      library,
      filter,
      desktop ? { popular: 6, latest: 3 } : { popular: 3, latest: 2 },
    );

  return (
    <div className="flex flex-col gap-6">
      <PageHeading title={copy.nav.home} description={copy.library.homeDescription} />
      <InstrumentFilter value={filter} onChange={setFilter} />
      {error && !library ? (
        <LoadError error={error} onRetry={() => void refetch()} />
      ) : (
        <>
          <ContinueSection library={library} />
          <VideoSection
            title={copy.library.latest}
            moreHref={searchHref({ sort: 'new', filter })}
            videos={picked?.latest}
            layout={desktop ? 'grid' : 'list'}
            skeletons={desktop ? 3 : 2}
            {...shared}
          />
          <VideoSection
            title={copy.library.popular}
            moreHref={searchHref({ sort: 'popular', filter })}
            videos={picked?.popular}
            layout="list"
            columns={2}
            skeletons={desktop ? 6 : 3}
            {...shared}
          />
        </>
      )}
    </div>
  );
}

function ContinueSection({ library }: { library: Library | undefined }) {
  const { status } = useAuth();
  const { data: history, isError } = useHistory();
  // 削除や非公開でライブラリから消えた動画は飛ばす
  const entry = library && history?.find((h) => library.videoById.has(h.youtubeId));
  const video = entry && library.videoById.get(entry.youtubeId);
  const { data: loops } = useLoops(video?.youtubeId);

  // 履歴だけ読めないときは、この節を出さずにほかの一覧を見せる
  if (isError) return null;
  return (
    <section className="flex flex-col gap-4">
      <SectionHeader
        title={copy.library.continue}
        more={
          status === 'signedIn' && video
            ? { href: '/me/?tab=history', label: copy.library.recentVideos }
            : undefined
        }
      />
      {!library || !history ? (
        <Skeleton className="h-32 lg:h-41" />
      ) : video && entry ? (
        <ContinueCard
          youtubeId={video.youtubeId}
          songTitle={video.songTitle}
          artistName={video.artist.name}
          instrument={entry.instrument}
          positionSec={entry.positionSec}
          durationSec={video.durationSec}
          loopCount={loops?.length}
        />
      ) : (
        <EmptyState
          title={copy.library.firstTitle}
          action={
            <ButtonLink href="/search/" variant="primary">
              {copy.library.findSongs}
            </ButtonLink>
          }
        >
          {copy.library.firstBody}
        </EmptyState>
      )}
    </section>
  );
}
