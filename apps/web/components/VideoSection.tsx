'use client';

import type { Instrument, VideoSummary } from '@tabtube/shared';
import type { ReactNode } from 'react';
import { instrumentToOpen } from '@/lib/library';
import type { InstrumentFilterValue } from '@/lib/instruments';
import { copy } from '@/lib/copy';
import { SectionHeader } from './ui/SectionHeader';
import { EmptyState } from './ui/States';
import { VideoCard, VideoCardSkeleton, VideoGrid, type VideoCardActions } from './VideoCard';

/** 一覧ごとにカードへ足すもの（マイページ） */
export interface CardExtra {
  preferredInstrument?: Instrument;
  start?: number;
  note?: string;
  buttons?: ReactNode;
}

interface VideosProps {
  /** undefined は読み込み中 */
  videos: VideoSummary[] | undefined;
  layout: 'grid' | 'list';
  columns?: 1 | 2;
  filter: InstrumentFilterValue;
  favoriteIds: ReadonlySet<string>;
  actions: VideoCardActions;
  skeletons?: number;
  extra?: (video: VideoSummary) => CardExtra;
}

/** カードの一覧。読み込み中は同じ形の仮表示を出す */
export function Videos({
  videos,
  layout,
  columns,
  filter,
  favoriteIds,
  actions,
  skeletons = 6,
  extra,
}: VideosProps) {
  if (!videos) {
    return (
      <div aria-busy="true">
        <span className="sr-only">{copy.loading}</span>
        <VideoGrid layout={layout} columns={columns}>
          {Array.from({ length: skeletons }, (_, i) => (
            <VideoCardSkeleton key={i} layout={layout} />
          ))}
        </VideoGrid>
      </div>
    );
  }
  return (
    <VideoGrid layout={layout} columns={columns}>
      {videos.map((video) => {
        const { buttons, preferredInstrument, ...rest } = extra?.(video) ?? {};
        return (
          <VideoCard
            key={video.youtubeId}
            video={video}
            layout={layout}
            preferredInstrument={preferredInstrument ?? instrumentToOpen(filter, video)}
            isFavorite={favoriteIds.has(video.youtubeId)}
            actions={actions}
            extra={buttons}
            {...rest}
          />
        );
      })}
    </VideoGrid>
  );
}

/** 「新着」「人気」など、見出しと「もっと見る」の付いた一覧 */
export function VideoSection({
  title,
  moreHref,
  ...videos
}: VideosProps & { title: string; moreHref: string }) {
  return (
    <section className="flex flex-col gap-4">
      <SectionHeader title={title} more={{ href: moreHref }} />
      {videos.videos?.length === 0 ? (
        <EmptyState title={copy.library.emptyFilter} />
      ) : (
        <Videos {...videos} />
      )}
    </section>
  );
}
