'use client';

import { Thumbnail } from '@/components/Thumbnail';
import { ButtonLink } from '@/components/ui/Button';
import { SectionHeader } from '@/components/ui/SectionHeader';
import { EmptyState } from '@/components/ui/States';
import { copy } from '@/lib/copy';
import { INSTRUMENT_VIEW } from '@/lib/instruments';
import { watchHref } from '@/lib/links';
import { useLibrary } from '@/lib/use-library';
import { useHistory } from '@/lib/use-me';

/** 動画を選んでいないとき */
export function NothingOpen() {
  const { data: library } = useLibrary();
  const { data: history } = useHistory();
  const recent = (history ?? [])
    .flatMap((entry) => {
      const video = library?.videoById.get(entry.youtubeId);
      return video ? [{ entry, video }] : [];
    })
    .slice(0, 5);
  return (
    <div className="mx-auto flex max-w-[720px] flex-col gap-6 px-4 py-6 pb-12">
      <EmptyState
        title={copy.player.emptyTitle}
        action={
          <ButtonLink href="/search/" variant="primary">
            {copy.library.findSongs}
          </ButtonLink>
        }
      >
        {copy.player.emptyBody}
      </EmptyState>
      {recent.length > 0 && (
        <section className="flex flex-col gap-2">
          <SectionHeader title={copy.library.recentVideos} />
          <ul>
            {recent.map(({ entry, video }) => (
              <li
                key={entry.youtubeId}
                className="flex items-center gap-3 border-b border-border py-2"
              >
                <Thumbnail
                  youtubeId={entry.youtubeId}
                  className="h-[45px] w-20 shrink-0 rounded-[4px]"
                />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-body font-bold">{video.songTitle}</p>
                  <p className="truncate text-meta text-muted">
                    {video.artist.name} · {INSTRUMENT_VIEW[entry.instrument].label}
                  </p>
                </div>
                <ButtonLink
                  href={watchHref(entry.youtubeId, entry.instrument, undefined, entry.positionSec)}
                  variant="secondary"
                  size="sm"
                >
                  {copy.player.open}
                </ButtonLink>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
