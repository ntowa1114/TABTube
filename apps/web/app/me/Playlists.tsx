'use client';

import { ListMusic } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { LoadError } from '@/components/LoadError';
import { NewPlaylist } from '@/components/playlists/NewPlaylist';
import { Thumbnail } from '@/components/Thumbnail';
import { EmptyState, Skeleton } from '@/components/ui/States';
import { copy } from '@/lib/copy';
import { playlistHref } from '@/lib/links';
import { useMyPlaylists, type PlaylistEntry } from '@/lib/use-playlists';

export function Playlists() {
  const router = useRouter();
  const { data, error, refetch } = useMyPlaylists();
  if (!data) {
    if (error) return <LoadError error={error} onRetry={() => void refetch()} />;
    return (
      <div aria-busy="true" className="flex flex-col gap-3">
        <Skeleton className="h-10 w-52" />
        <Skeleton className="h-19" />
        <Skeleton className="h-19" />
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-4">
      <div className="flex lg:justify-end">
        <NewPlaylist
          count={data.length}
          variant="primary"
          onCreated={({ id }) => router.push(playlistHref(id))}
        />
      </div>
      {data.length === 0 ? (
        <EmptyState title={copy.me.noPlaylists}>{copy.me.noPlaylistsHint}</EmptyState>
      ) : (
        <ul className="flex flex-col gap-3">
          {data.map((list) => (
            <PlaylistRow key={list.id} list={list} />
          ))}
        </ul>
      )}
    </div>
  );
}

const thumb = 'h-[50px] w-[88px] shrink-0 rounded-[4px] lg:h-[63px] lg:w-28';

function PlaylistRow({ list }: { list: PlaylistEntry }) {
  return (
    <li>
      <Link
        href={playlistHref(list.id)}
        className="flex items-center gap-3 rounded-control border border-border p-3 hover:bg-surface"
      >
        {list.firstYoutubeId ? (
          <Thumbnail youtubeId={list.firstYoutubeId} className={thumb} />
        ) : (
          <span className={`${thumb} flex items-center justify-center bg-surface text-muted`}>
            <ListMusic size={20} aria-hidden />
          </span>
        )}
        <span className="min-w-0 flex-1">
          <span title={list.name} className="block truncate text-item font-bold">
            {list.name}
          </span>
          <span className="block text-meta text-muted">
            {copy.playlist.count(list.itemCount)} · {copy.playlist.visibility[list.visibility]}
          </span>
        </span>
      </Link>
    </li>
  );
}
