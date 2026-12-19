'use client';

import type { Instrument, VideoSummary } from '@tabtube/shared';
import { HeartOff, Pencil, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { LoadError } from '@/components/LoadError';
import { PagedVideos } from '@/components/PagedVideos';
import { Button, ButtonLink } from '@/components/ui/Button';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { IconButton } from '@/components/ui/IconButton';
import { SectionHeader } from '@/components/ui/SectionHeader';
import { EmptyState } from '@/components/ui/States';
import { useToast } from '@/components/ui/Toast';
import type { CardExtra } from '@/components/VideoSection';
import type { VideoCardActions } from '@/components/VideoCard';
import { copy } from '@/lib/copy';
import { formatWhen } from '@/lib/format';
import { INSTRUMENT_VIEW } from '@/lib/instruments';
import { resumeAt } from '@/lib/links';
import { useFavoriteIds, useHistory, useHistoryMutations, useUploads } from '@/lib/use-me';
import { useLibrary } from '@/lib/use-library';
import { errorMessage } from '@/lib/use-playlists';
import { useVideoActions } from '@/lib/use-video-actions';
import { openVideoDialog } from '@/lib/video-dialog';

const t = copy.me;

interface ListProps {
  id: string;
  /** undefined は読み込み中 */
  videos: VideoSummary[] | undefined;
  error: Error | null;
  onRetry: () => void;
  empty: { title: string; hint: string };
  extra: (video: VideoSummary, actions: VideoCardActions) => CardExtra;
}

function List({ id, videos, error, onRetry, empty, extra }: ListProps) {
  const videoActions = useVideoActions();
  if (error && !videos) return <LoadError error={error} onRetry={onRetry} />;
  if (videos?.length === 0) {
    return (
      <EmptyState
        title={empty.title}
        action={
          <ButtonLink href="/search/" variant="primary">
            {copy.library.findSongs}
          </ButtonLink>
        }
      >
        {empty.hint}
      </EmptyState>
    );
  }
  return (
    <PagedVideos
      pageKey={`me-${id}`}
      videos={videos}
      layout="list"
      filter="all"
      extra={(video) => extra(video, videoActions.actions)}
      {...videoActions}
    />
  );
}

export function Favorites() {
  const library = useLibrary();
  const ids = useFavoriteIds();
  // 削除や非表示でライブラリから消えた動画は飛ばす
  const videos = library.data && ids.data?.flatMap((id) => library.data.videoById.get(id) ?? []);
  return (
    <List
      id="favorites"
      videos={videos}
      error={library.error ?? ids.error}
      onRetry={() => void Promise.all([library.refetch(), ids.refetch()])}
      empty={{ title: t.noFavorites, hint: t.noFavoritesHint }}
      extra={(video, actions) => ({
        buttons: (
          <IconButton
            plain
            size={32}
            icon={HeartOff}
            label={`${copy.video.unfavorite}：${video.songTitle}`}
            onClick={() => actions.onToggleFavorite(video)}
          />
        ),
      })}
    />
  );
}

export function HistoryList() {
  const library = useLibrary();
  const history = useHistory();
  const { removeOne, clear } = useHistoryMutations();
  const toast = useToast();
  const [confirming, setConfirming] = useState(false);
  const entries = new Map(history.data?.map((e) => [e.youtubeId, e]));
  const videos =
    library.data && history.data?.flatMap((e) => library.data.videoById.get(e.youtubeId) ?? []);
  return (
    <div className="flex flex-col gap-4">
      {history.data && history.data.length > 0 && (
        <SectionHeader title={t.recentHistory}>
          <Button variant="danger" size="sm" onClick={() => setConfirming(true)}>
            {t.clearHistory}
          </Button>
        </SectionHeader>
      )}
      <List
        id="history"
        videos={videos}
        error={library.error ?? history.error}
        onRetry={() => void Promise.all([library.refetch(), history.refetch()])}
        empty={{ title: t.noHistory, hint: t.noHistoryHint }}
        extra={(video) => {
          const entry = entries.get(video.youtubeId);
          if (!entry) return {};
          const instrument: Instrument = entry.instrument;
          return {
            preferredInstrument: instrument,
            start: resumeAt(entry.positionSec, video.durationSec),
            note: `${formatWhen(entry.openedAt)} · ${INSTRUMENT_VIEW[instrument].label}`,
            buttons: (
              <IconButton
                plain
                size={32}
                icon={Trash2}
                label={t.removeHistory(video.songTitle)}
                onClick={() => removeOne.mutate(video.youtubeId)}
              />
            ),
          };
        }}
      />
      {confirming && (
        <ConfirmDialog
          title={t.clearHistoryTitle}
          body={t.clearHistoryBody}
          submit={t.clearHistory}
          loading={clear.isPending}
          error={clear.error ? errorMessage(clear.error) : undefined}
          onClose={() => setConfirming(false)}
          onConfirm={() =>
            clear.mutate(undefined, {
              onSuccess: () => {
                setConfirming(false);
                toast({ message: t.historyCleared, tone: 'removed' });
              },
            })
          }
        />
      )}
    </div>
  );
}

export function Uploads() {
  const library = useLibrary();
  const uploads = useUploads();
  const hidden = new Set(
    uploads.data?.filter((v) => v.status === 'hidden').map((v) => v.youtubeId),
  );
  // 登録した直後や非表示の動画は、カタログに載っていないことがある
  const videos =
    library.data &&
    uploads.data?.map(
      ({ durationSec, ...v }): VideoSummary =>
        library.data.videoById.get(v.youtubeId) ?? {
          ...v,
          durationSec: durationSec ?? undefined,
          favoriteCount: 0,
        },
    );
  return (
    <div className="flex flex-col gap-4">
      <Button
        variant="primary"
        className="self-start"
        onClick={() => openVideoDialog({ type: 'register' })}
      >
        {copy.register.titleLong}
      </Button>
      <List
        id="uploads"
        videos={videos}
        error={library.error ?? uploads.error}
        onRetry={() => void Promise.all([library.refetch(), uploads.refetch()])}
        empty={{ title: t.noUploads, hint: t.noUploadsHint }}
        extra={({ youtubeId, songTitle }) => ({
          note: hidden.has(youtubeId) ? t.hidden : undefined,
          buttons: !hidden.has(youtubeId) && (
            <Button
              variant="secondary"
              size="sm"
              icon={Pencil}
              aria-label={`${t.edit}：${songTitle}`}
              className="mr-1 px-2.5!"
              onClick={() => openVideoDialog({ type: 'edit', youtubeId })}
            >
              <span className="hidden lg:inline">{t.edit}</span>
            </Button>
          ),
        })}
      />
    </div>
  );
}
