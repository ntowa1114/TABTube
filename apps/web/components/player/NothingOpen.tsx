'use client';

import { ListMusic } from 'lucide-react';
import type { ReactNode } from 'react';
import { useAuth } from '@/components/auth/AuthProvider';
import { LegalLinks } from '@/components/shell/LegalLinks';
import { Thumbnail } from '@/components/Thumbnail';
import { ButtonLink } from '@/components/ui/Button';
import { SectionHeader } from '@/components/ui/SectionHeader';
import { EmptyState } from '@/components/ui/States';
import { copy } from '@/lib/copy';
import { INSTRUMENT_VIEW } from '@/lib/instruments';
import { playlistHref, watchHref } from '@/lib/links';
import { useLibrary } from '@/lib/use-library';
import { useFavoriteIds, useHistory } from '@/lib/use-me';
import { useMyPlaylists } from '@/lib/use-playlists';

/** 各一覧に出す件数 */
const LIMIT = 5;
const PLAYLIST_LIMIT = 4;

/**
 * 動画を選んでいないとき。最近練習した曲と、ログイン中はお気に入りとプレイリストも並べ、
 * すぐに練習を始められるようにする
 */
export function NothingOpen() {
  const { status } = useAuth();
  const signedIn = status === 'signedIn';
  const { data: library } = useLibrary();
  const { data: history } = useHistory();
  const { data: favoriteIds } = useFavoriteIds();
  const { data: playlists } = useMyPlaylists();

  const recent = (history ?? [])
    .flatMap((entry) => {
      const video = library?.videoById.get(entry.youtubeId);
      return video ? [{ entry, video }] : [];
    })
    .slice(0, LIMIT);
  // 削除や非表示でライブラリから消えた動画は飛ばす
  const favorites = signedIn
    ? (favoriteIds ?? []).flatMap((id) => library?.videoById.get(id) ?? []).slice(0, LIMIT)
    : [];
  const lists = signedIn ? (playlists ?? []).slice(0, PLAYLIST_LIMIT) : [];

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
        <Section
          title={copy.player.recentTitle}
          // マイページはログインが必要なので、ゲストには「もっと見る」を出さない
          more={signedIn && (history?.length ?? 0) > LIMIT ? '/me/' : undefined}
        >
          {recent.map(({ entry, video }) => (
            <Row
              key={entry.youtubeId}
              thumb={<Thumbnail youtubeId={entry.youtubeId} className={thumbClass} />}
              title={video.songTitle}
              meta={`${video.artist.name} · ${INSTRUMENT_VIEW[entry.instrument].label}`}
              href={watchHref(entry.youtubeId, entry.instrument, undefined, entry.positionSec)}
            />
          ))}
        </Section>
      )}

      {favorites.length > 0 && (
        <Section
          title={copy.player.favoritesTitle}
          more={(favoriteIds?.length ?? 0) > LIMIT ? '/me/?tab=favorites' : undefined}
        >
          {favorites.map((video) => (
            <Row
              key={video.youtubeId}
              thumb={<Thumbnail youtubeId={video.youtubeId} className={thumbClass} />}
              title={video.songTitle}
              meta={`${video.artist.name} · ${video.instruments
                .map((i) => INSTRUMENT_VIEW[i].label)
                .join('・')}`}
              href={watchHref(video.youtubeId, video.instruments[0])}
            />
          ))}
        </Section>
      )}

      {lists.length > 0 && (
        <Section
          title={copy.player.playlistsTitle}
          more={(playlists?.length ?? 0) > PLAYLIST_LIMIT ? '/me/?tab=playlists' : undefined}
        >
          {lists.map((list) => (
            <Row
              key={list.id}
              thumb={
                list.firstYoutubeId ? (
                  <Thumbnail youtubeId={list.firstYoutubeId} className={thumbClass} />
                ) : (
                  <span
                    className={`${thumbClass} flex items-center justify-center bg-surface text-muted`}
                  >
                    <ListMusic size={18} aria-hidden />
                  </span>
                )
              }
              title={list.name}
              meta={copy.playlist.count(list.itemCount)}
              href={playlistHref(list.id)}
            />
          ))}
        </Section>
      )}
      {/* 規約類は全画面から辿れるようにする。スマホはマイページにある */}
      <LegalLinks className="flex-wrap gap-x-4 max-lg:hidden" />
    </div>
  );
}

const thumbClass = 'h-[45px] w-20 shrink-0 rounded-[4px]';

function Section({ title, more, children }: { title: string; more?: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-2">
      <SectionHeader title={title} more={more ? { href: more } : undefined} />
      <ul>{children}</ul>
    </section>
  );
}

function Row({
  thumb,
  title,
  meta,
  href,
}: {
  thumb: ReactNode;
  title: string;
  meta: string;
  href: string;
}) {
  return (
    <li className="flex items-center gap-3 border-b border-border py-2">
      {thumb}
      <div className="min-w-0 flex-1">
        <p className="truncate text-body font-bold">{title}</p>
        <p className="truncate text-meta text-muted">{meta}</p>
      </div>
      <ButtonLink
        href={href}
        variant="secondary"
        size="sm"
        aria-label={`${copy.player.open}：${title}`}
      >
        {copy.player.open}
      </ButtonLink>
    </li>
  );
}
