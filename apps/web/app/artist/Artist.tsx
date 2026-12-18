'use client';

import { useSearchParams } from 'next/navigation';
import { useEffect, useMemo } from 'react';
import { InstrumentFilter } from '@/components/InstrumentFilter';
import { LoadError } from '@/components/LoadError';
import { PagedVideos } from '@/components/PagedVideos';
import { PageHeading } from '@/components/PageHeading';
import { SortSelect } from '@/components/SortSelect';
import { ButtonLink } from '@/components/ui/Button';
import { SectionHeader } from '@/components/ui/SectionHeader';
import { EmptyState, Skeleton } from '@/components/ui/States';
import { copy } from '@/lib/copy';
import { searchVideos, SORTS } from '@/lib/library';
import { useLibrary } from '@/lib/use-library';
import { replaceQuery, useFilterParam, useIsDesktop } from '@/lib/use-url';
import { useVideoActions } from '@/lib/use-video-actions';

/** S-03 アーティスト */
export function Artist() {
  const params = useSearchParams();
  const id = params.get('id') ?? '';
  const sort = SORTS.find((s) => s === params.get('sort')) ?? 'new';
  const [filter, setFilter] = useFilterParam();
  const { data: library, error, refetch } = useLibrary();
  const videoActions = useVideoActions();
  const desktop = useIsDesktop();

  const artist = library?.artistById.get(id);
  const videos = useMemo(
    () => library && searchVideos(library, { artistId: id, filter, sort }),
    [library, id, filter, sort],
  );

  useEffect(() => {
    if (artist) document.title = `${artist.name} | ${copy.appName}`;
  }, [artist]);

  if (error && !library) return <LoadError error={error} onRetry={() => void refetch()} />;
  if (library && (!artist || artist.videoCount === 0)) {
    return (
      <EmptyState
        title={copy.library.artistNotFound}
        action={
          <ButtonLink href="/search/" variant="primary">
            {copy.library.findSongs}
          </ButtonLink>
        }
      />
    );
  }

  return (
    <div className="flex flex-col gap-6">
      {artist ? (
        <PageHeading
          title={artist.name}
          description={[artist.kana, copy.library.artistCount(artist.videoCount)]
            .filter(Boolean)
            .join(' · ')}
        />
      ) : (
        <Skeleton className="h-14 w-60" />
      )}
      <InstrumentFilter value={filter} onChange={setFilter} />
      <section className="flex flex-col gap-4">
        <SectionHeader title={copy.library.artistVideos(videos?.length)}>
          <SortSelect
            value={sort}
            onChange={(value) => replaceQuery({ sort: value === 'new' ? null : value })}
          />
        </SectionHeader>
        {videos?.length === 0 ? (
          <EmptyState title={copy.library.emptyFilter} />
        ) : (
          <PagedVideos
            pageKey={JSON.stringify([id, filter, sort])}
            videos={videos}
            layout={desktop ? 'grid' : 'list'}
            filter={filter}
            {...videoActions}
          />
        )}
      </section>
    </div>
  );
}
