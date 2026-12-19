'use client';

import { INSTRUMENTS, type Instrument, type UpdateVideoInput } from '@tabtube/shared';
import { useId, useState } from 'react';
import { useAuth } from '@/components/auth/AuthProvider';
import { InstrumentBadge } from '@/components/InstrumentBadge';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { InlineError, Skeleton } from '@/components/ui/States';
import { useToast } from '@/components/ui/Toast';
import { copy } from '@/lib/copy';
import { useVideoDetail, useVideoMutations, type VideoDetail } from '@/lib/use-video-data';
import { closeVideoDialog, type VideoDialog } from '@/lib/video-dialog';
import { InstrumentChoices, VideoForm, type VideoFormInput } from './VideoForm';
import { VideoPreview } from './VideoPreview';

const t = copy.register;

const cancel = (
  <Button variant="secondary" onClick={closeVideoDialog}>
    {copy.cancel}
  </Button>
);

/** 変えた項目だけを送る */
export function changedFields(video: VideoDetail, input: VideoFormInput): UpdateVideoInput {
  const { songTitle, artist, instruments } = input;
  const sameInstruments =
    instruments.length === video.instruments.length &&
    instruments.every((i) => video.instruments.includes(i));
  return {
    ...(songTitle !== video.songTitle && { songTitle }),
    ...(!('id' in artist && artist.id === video.artist.id) && { artist }),
    ...(!sameInstruments && { instruments }),
  };
}

/** M-02 動画情報の編集（登録者と管理者） */
export function EditDialog({ dialog }: { dialog: VideoDialog & { type: 'edit' } }) {
  const { youtubeId } = dialog;
  const { user } = useAuth();
  const toast = useToast();
  const formId = useId();
  const { data: video, error, refetch } = useVideoDetail(youtubeId);
  const { update, hide, remove } = useVideoMutations(youtubeId);
  const [confirming, setConfirming] = useState(false);
  const finish = (message: string, tone?: 'removed') => {
    closeVideoDialog();
    toast({ message, tone });
  };

  if (confirming && video) {
    return (
      <Dialog
        title={t.deleteTitle}
        onClose={closeVideoDialog}
        footer={
          <>
            <Button variant="secondary" onClick={() => setConfirming(false)}>
              {copy.cancel}
            </Button>
            <Button
              variant="danger"
              loading={remove.isPending}
              onClick={() =>
                remove.mutate(undefined, {
                  onSuccess: () => finish(copy.toast.deleted, 'removed'),
                })
              }
            >
              {t.delete}
            </Button>
          </>
        }
      >
        <p className="text-body">{t.deleteBody(video.songTitle)}</p>
        {remove.error && <InlineError message={remove.error.message} />}
      </Dialog>
    );
  }

  const failed = update.error ?? hide.error;
  return (
    <Dialog
      title={t.editTitle}
      onClose={closeVideoDialog}
      footer={
        <div className="flex w-full flex-wrap justify-end gap-2">
          {user?.isAdmin && video && (
            <div className="mr-auto flex gap-2">
              <Button
                variant="danger"
                className="px-3!"
                loading={hide.isPending}
                onClick={() =>
                  hide.mutate(undefined, { onSuccess: () => finish(t.hidden, 'removed') })
                }
              >
                {t.hide}
              </Button>
              <Button variant="danger" className="px-3!" onClick={() => setConfirming(true)}>
                {t.delete}
              </Button>
            </div>
          )}
          {cancel}
          <Button
            type="submit"
            form={formId}
            variant="primary"
            loading={update.isPending}
            disabled={!video}
          >
            {t.saveEdit}
          </Button>
        </div>
      }
    >
      {error && !video ? (
        <InlineError message={error.message} onRetry={() => void refetch()} />
      ) : !video ? (
        <Skeleton className="h-60" />
      ) : (
        <div className="flex flex-col gap-4">
          <VideoPreview youtubeId={youtubeId} title={video.songTitle} note={video.artist.name} />
          <VideoForm
            id={formId}
            dialog={dialog}
            initial={{
              songTitle: video.songTitle,
              artist: video.artist,
              kana: '',
              aliases: '',
              instruments: video.instruments,
            }}
            disabled={update.isPending}
            onSubmit={(input) => {
              const patch = changedFields(video, input);
              if (Object.keys(patch).length === 0) return closeVideoDialog();
              update.mutate(patch, { onSuccess: () => finish(copy.toast.saved) });
            }}
          />
          {failed && <InlineError message={failed.message} />}
          <p className="text-meta text-muted">{t.editNote}</p>
        </div>
      )}
    </Dialog>
  );
}

/** M-03 楽器を追加。すでにある楽器は外せない */
export function InstrumentsDialog({ dialog }: { dialog: VideoDialog & { type: 'instruments' } }) {
  const { youtubeId } = dialog;
  const toast = useToast();
  const { data: video, error, refetch } = useVideoDetail(youtubeId);
  const { addInstruments } = useVideoMutations(youtubeId);
  const [picked, setPicked] = useState<Instrument[]>([]);
  const missing = INSTRUMENTS.filter((i) => !video?.instruments.includes(i));
  return (
    <Dialog
      title={copy.video.addInstrument}
      onClose={closeVideoDialog}
      footer={
        <>
          {cancel}
          <Button
            variant="primary"
            disabled={picked.length === 0}
            loading={addInstruments.isPending}
            onClick={() =>
              addInstruments.mutate(picked, {
                onSuccess: () => {
                  closeVideoDialog();
                  toast({ message: t.instrumentAdded });
                },
              })
            }
          >
            {t.add}
          </Button>
        </>
      }
    >
      {error && !video ? (
        <InlineError message={error.message} onRetry={() => void refetch()} />
      ) : !video ? (
        <Skeleton className="h-40" />
      ) : (
        <div className="flex flex-col gap-4">
          <VideoPreview youtubeId={youtubeId} title={video.songTitle} note={video.artist.name} />
          <div>
            <p className="text-body">{missing.length > 0 ? t.addNote : t.allAdded}</p>
            <p className="mt-2 flex flex-wrap items-center gap-1.5 text-meta text-muted">
              {t.registeredInstruments}
              {video.instruments.map((i) => (
                <InstrumentBadge key={i} instrument={i} />
              ))}
            </p>
          </div>
          {missing.length > 0 && (
            <InstrumentChoices options={missing} value={picked} onChange={setPicked} />
          )}
          {addInstruments.error && <InlineError message={addInstruments.error.message} />}
        </div>
      )}
    </Dialog>
  );
}
