'use client';

import { Copy, Heart, Pencil, Play, Search, Share2 } from 'lucide-react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { useAuth, usePendingAction, useRequireAuth } from '@/components/auth/AuthProvider';
import { DocumentTitle } from '@/components/DocumentTitle';
import { LoadError } from '@/components/LoadError';
import { Button, ButtonLink } from '@/components/ui/Button';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { SectionHeader } from '@/components/ui/SectionHeader';
import { EmptyState, Skeleton } from '@/components/ui/States';
import { useToast } from '@/components/ui/Toast';
import { PLAYLIST_ITEM_LIMIT } from '@tabtube/shared';
import { setAddTarget, useAddTarget } from '@/lib/add-target';
import { ApiRequestError } from '@/lib/api/errors';
import { copy } from '@/lib/copy';
import { playlistHref, watchHref } from '@/lib/links';
import {
  errorMessage,
  useCopyPlaylist,
  usePlaylist,
  usePlaylistMutations,
  type Playlist,
} from '@/lib/use-playlists';
import { AddFavoritesDialog } from './AddFavoritesDialog';
import { ShareDialog } from './ShareDialog';
import { EditableSongs, SharedSongs } from './Songs';

const t = copy.playlist;

/** S-06 プレイリスト詳細。自分のものは編集でき、共有されたものは見るだけ */
export function PlaylistPage() {
  const id = useSearchParams().get('id');
  const { data, error, refetch } = usePlaylist(id);
  const missing = id === null || (error instanceof ApiRequestError && error.status === 404);

  if (missing) {
    return (
      <EmptyState
        title={t.missingTitle}
        action={
          <ButtonLink href="/home/" variant="secondary">
            {copy.errors.home}
          </ButtonLink>
        }
      >
        {t.missingBody}
      </EmptyState>
    );
  }
  if (!data) {
    if (error) return <LoadError error={error} onRetry={() => void refetch()} />;
    return (
      <div aria-busy="true" className="flex flex-col gap-4">
        <span className="sr-only">{copy.loading}</span>
        <Skeleton className="h-8 w-60" />
        <Skeleton className="h-10 w-80 max-w-full" />
        <Skeleton className="h-60" />
      </div>
    );
  }
  return (
    <>
      <DocumentTitle name={data.name} />
      {data.isOwner ? (
        <Own key={data.id} playlist={data} />
      ) : (
        <Shared key={data.id} playlist={data} />
      )}
    </>
  );
}

/** 見られなくなった動画は飛ばして、最初の曲を開く */
function PlayButton({ playlist }: { playlist: Playlist }) {
  const first = playlist.items.find((item) => item.video);
  if (!first) {
    return (
      <Button variant="primary" icon={Play} disabled>
        {t.play}
      </Button>
    );
  }
  return (
    <ButtonLink
      href={watchHref(first.youtubeId, first.instrument, playlist.id)}
      variant="primary"
      icon={Play}
    >
      {t.play}
    </ButtonLink>
  );
}

function Own({ playlist }: { playlist: Playlist }) {
  const { id, name, items, visibility } = playlist;
  const router = useRouter();
  const toast = useToast();
  const addTarget = useAddTarget();
  const mutations = usePlaylistMutations(id);
  const [open, setOpen] = useState<'share' | 'favorites' | 'delete' | null>(null);
  const close = () => setOpen(null);
  const full = items.length >= PLAYLIST_ITEM_LIMIT;

  // 追加を終えて戻ってきた
  const returned = addTarget?.id === id;
  useEffect(() => {
    if (returned) setAddTarget(null);
    // 「曲を探して追加」を押した直後に消さないよう、開いたときだけ
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="flex flex-col gap-6">
      <div>
        <NameEditor name={name} onSave={(value) => mutations.update.mutate({ name: value })} />
        <p className="mt-1 text-body text-muted">
          {t.count(items.length)} · {t.visibility[visibility]}
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <PlayButton playlist={playlist} />
        <Button variant="secondary" icon={Share2} onClick={() => setOpen('share')}>
          {t.share}
        </Button>
        <Button
          variant="secondary"
          icon={Heart}
          disabled={full}
          onClick={() => setOpen('favorites')}
        >
          {t.addFavorites}
        </Button>
        <Button
          variant="secondary"
          icon={Search}
          disabled={full}
          onClick={() => {
            setAddTarget({ id, name });
            router.push('/search/');
          }}
        >
          {t.addSearch}
        </Button>
        {full && <p className="text-meta text-muted">{t.itemLimit(PLAYLIST_ITEM_LIMIT)}</p>}
      </div>
      <section className="flex flex-col gap-3">
        <SectionHeader title={t.songs}>
          <p className="text-meta text-muted">{t.count(items.length)}</p>
        </SectionHeader>
        {items.length === 0 ? (
          <EmptyState title={t.empty}>{t.emptyHint}</EmptyState>
        ) : (
          <EditableSongs playlist={playlist} mutations={mutations} />
        )}
      </section>
      <div className="border-t border-border pt-5">
        <Button variant="danger" onClick={() => setOpen('delete')}>
          {t.delete}
        </Button>
      </div>
      {open === 'share' && (
        <ShareDialog playlist={playlist} update={mutations.update} onClose={close} />
      )}
      {open === 'favorites' && (
        <AddFavoritesDialog playlist={playlist} addMany={mutations.addMany} onClose={close} />
      )}
      {open === 'delete' && (
        <ConfirmDialog
          title={t.delete}
          body={t.deleteBody(name)}
          submit={t.deleteSubmit}
          loading={mutations.remove.isPending}
          error={mutations.remove.error ? errorMessage(mutations.remove.error) : undefined}
          onClose={close}
          onConfirm={() =>
            mutations.remove.mutate(undefined, {
              onSuccess: () => {
                toast({ message: copy.toast.deleted, tone: 'removed' });
                router.replace('/me/?tab=playlists');
              },
            })
          }
        />
      )}
    </div>
  );
}

/** 見出しを押すと、その場で名前を変えられる */
function NameEditor({ name, onSave }: { name: string; onSave: (name: string) => void }) {
  const [text, setText] = useState<string | null>(null);
  if (text === null) {
    return (
      <h1 className="text-title font-bold">
        <button
          type="button"
          aria-label={t.rename(name)}
          onClick={() => setText(name)}
          className="-mx-2 inline-flex min-h-11 max-w-full items-center gap-2 rounded-control px-2 text-left hover:bg-surface"
        >
          <span className="min-w-0 wrap-anywhere">{name}</span>
          <Pencil size={16} aria-hidden className="shrink-0 text-muted" />
        </button>
      </h1>
    );
  }
  const finish = (save: boolean) => {
    const value = text.trim();
    if (save && value && value !== name) onSave(value);
    setText(null);
  };
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        finish(true);
      }}
    >
      <input
        autoFocus
        aria-label={t.name}
        maxLength={50}
        value={text}
        onChange={(e) => setText(e.target.value)}
        onFocus={(e) => e.target.select()}
        onBlur={() => finish(true)}
        onKeyDown={(e) => {
          if (e.key === 'Escape') finish(false);
        }}
        className="h-11 w-full max-w-[560px] rounded-control border border-accent bg-bg px-2 text-title font-bold inset-ring inset-ring-accent outline-none"
      />
    </form>
  );
}

function Shared({ playlist }: { playlist: Playlist }) {
  const { id, name, items } = playlist;
  const { status } = useAuth();
  const requireAuth = useRequireAuth();
  const router = useRouter();
  const toast = useToast();
  const { mutate, isPending } = useCopyPlaylist();
  const copyTo = (playlistId: string) =>
    mutate(playlistId, {
      onSuccess: (created) => {
        toast({ message: t.copied });
        router.push(playlistHref(created.id));
      },
      onError: (error) => toast({ message: errorMessage(error), tone: 'error' }),
    });
  usePendingAction('copyPlaylist', ({ playlistId }) => copyTo(playlistId));

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-title font-bold wrap-anywhere">{name}</h1>
        <p className="mt-1 text-body text-muted">
          {t.shared} · {t.count(items.length)}
        </p>
      </div>
      <div className="flex flex-wrap items-start gap-2">
        <PlayButton playlist={playlist} />
        <div className="flex flex-col gap-1">
          <Button
            variant="secondary"
            icon={Copy}
            loading={isPending}
            onClick={() => {
              if (requireAuth({ type: 'copyPlaylist', playlistId: id })) copyTo(id);
            }}
          >
            {t.copy}
          </Button>
          {status === 'guest' && <p className="text-meta text-muted">{t.copyNeedsLogin}</p>}
        </div>
      </div>
      {items.length === 0 ? <EmptyState title={t.empty} /> : <SharedSongs playlist={playlist} />}
    </div>
  );
}
