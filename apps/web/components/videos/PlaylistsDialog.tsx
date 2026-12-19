'use client';

import { PLAYLIST_ITEM_LIMIT } from '@tabtube/shared';
import { useState } from 'react';
import { InstrumentSelect } from '@/components/InstrumentSelect';
import { NewPlaylist } from '@/components/playlists/NewPlaylist';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { ChoiceRow } from '@/components/ui/Form';
import { InlineError, Skeleton } from '@/components/ui/States';
import { useToast } from '@/components/ui/Toast';
import { copy } from '@/lib/copy';
import { useLibrary } from '@/lib/use-library';
import {
  errorMessage,
  useMyPlaylists,
  usePlaylistsWith,
  useToggleInPlaylist,
  type PlaylistEntry,
} from '@/lib/use-playlists';
import { closeVideoDialog, type VideoDialog } from '@/lib/video-dialog';
import { VideoPreview } from './VideoPreview';

const t = copy.playlist;

/** M-04 プレイリストに追加。チェックの付け外しは、その場で保存する */
export function PlaylistsDialog({
  dialog,
}: {
  dialog: Extract<VideoDialog, { type: 'playlists' }>;
}) {
  const { youtubeId } = dialog;
  const video = useLibrary().data?.videoById.get(youtubeId);
  const lists = useMyPlaylists();
  const inside = usePlaylistsWith(youtubeId);
  const toggle = useToggleInPlaylist();
  const toast = useToast();
  const [instrument, setInstrument] = useState(dialog.instrument);
  /** 送っている途中のリストと、その後の状態 */
  const [pending, setPending] = useState<ReadonlyMap<string, boolean>>(new Map());

  const change = async ({ id, name }: PlaylistEntry, on: boolean) => {
    const itemId = inside.data?.find((i) => i.playlistId === id)?.itemId;
    setPending((map) => new Map(map).set(id, on));
    try {
      await toggle.mutateAsync({ playlistId: id, youtubeId, instrument, itemId });
      toast({ message: (on ? t.addedTo : t.removedFrom)(name), tone: on ? 'success' : 'removed' });
    } catch (error) {
      toast({ message: errorMessage(error as Error), tone: 'error' });
      void inside.refetch();
    }
    setPending((map) => {
      const rest = new Map(map);
      rest.delete(id);
      return rest;
    });
  };

  const error = lists.error ?? inside.error;
  return (
    <Dialog
      title={t.addTitle}
      onClose={closeVideoDialog}
      footer={
        <Button variant="primary" onClick={closeVideoDialog}>
          {t.done}
        </Button>
      }
    >
      <div className="flex flex-col gap-4">
        <VideoPreview
          youtubeId={youtubeId}
          title={video?.songTitle ?? copy.register.youtubeVideo}
          note={video?.artist.name}
        />
        <div className="flex items-center gap-3 text-body font-bold">
          {t.addInstrument}
          <InstrumentSelect
            label={t.addInstrument}
            value={instrument}
            options={video?.instruments ?? [instrument]}
            onChange={setInstrument}
          />
        </div>
        {lists.data && inside.data ? (
          <>
            {lists.data.length > 0 && (
              <div role="group" aria-label={copy.titles.playlist} className="flex flex-col gap-2">
                {lists.data.map((list) => {
                  const saved = inside.data.some((i) => i.playlistId === list.id);
                  const checked = pending.get(list.id) ?? saved;
                  const full = !saved && list.itemCount >= PLAYLIST_ITEM_LIMIT;
                  return (
                    <ChoiceRow
                      key={list.id}
                      type="checkbox"
                      label={<span className="wrap-anywhere">{list.name}</span>}
                      description={
                        full ? t.itemLimit(PLAYLIST_ITEM_LIMIT) : t.count(list.itemCount)
                      }
                      checked={checked}
                      disabled={full || pending.has(list.id)}
                      onChange={(e) => void change(list, e.target.checked)}
                    />
                  );
                })}
              </div>
            )}
            <NewPlaylist
              count={lists.data.length}
              variant="secondary"
              onCreated={(list) => void change(list, true)}
            />
          </>
        ) : error ? (
          <InlineError
            message={errorMessage(error)}
            onRetry={() => {
              void lists.refetch();
              void inside.refetch();
            }}
          />
        ) : (
          <Skeleton className="h-28" />
        )}
      </div>
    </Dialog>
  );
}
