'use client';

import { extractInstruments, extractYoutubeId, INSTRUMENTS } from '@tabtube/shared';
import { CircleCheck } from 'lucide-react';
import { useId, useState } from 'react';
import { Button, ButtonLink } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { TextField } from '@/components/ui/Form';
import { InlineError, Skeleton } from '@/components/ui/States';
import { copy } from '@/lib/copy';
import { watchHref } from '@/lib/links';
import {
  useVideoMutations,
  useYouTubeLookup,
  type VideoDetail,
  type YouTubeLookup,
} from '@/lib/use-video-data';
import {
  closeVideoDialog,
  openVideoDialog,
  type VideoDialog,
  type VideoFormValues,
} from '@/lib/video-dialog';
import { VideoForm } from './VideoForm';
import { VideoPreview } from './VideoPreview';

const t = copy.register;

function initialValues({ suggestion, ytTitle }: YouTubeLookup): VideoFormValues {
  return {
    songTitle: suggestion?.songTitle ?? '',
    artist: { id: suggestion?.artistId ?? null, name: suggestion?.artistName ?? '' },
    kana: '',
    aliases: '',
    instruments: suggestion?.instruments ?? extractInstruments(ytTitle),
  };
}

/** M-01 動画を登録。登録が終わったら、同じダイアログの中身を完了の表示に変える */
export function RegisterDialog({ dialog }: { dialog: VideoDialog & { type: 'register' } }) {
  const { youtubeId } = dialog;
  const formId = useId();
  const [done, setDone] = useState<VideoDetail | null>(null);
  const lookup = useYouTubeLookup(youtubeId);
  const { create } = useVideoMutations(youtubeId ?? '');
  const data = lookup.data;
  const cancel = (
    <Button variant="secondary" onClick={closeVideoDialog}>
      {copy.cancel}
    </Button>
  );

  if (!youtubeId) {
    return (
      <Dialog
        title={t.title}
        onClose={closeVideoDialog}
        footer={
          <>
            {cancel}
            <Button type="submit" form={formId} variant="primary">
              {t.next}
            </Button>
          </>
        }
      >
        <UrlForm id={formId} />
      </Dialog>
    );
  }
  if (done) {
    return (
      <Dialog
        title={t.title}
        onClose={closeVideoDialog}
        footer={
          <>
            <Button variant="secondary" onClick={closeVideoDialog}>
              {t.another}
            </Button>
            <ButtonLink variant="primary" href={watchHref(youtubeId, done.instruments[0])}>
              {t.practice}
            </ButtonLink>
          </>
        }
      >
        <div role="status" className="flex flex-col items-center py-4 text-center">
          <CircleCheck size={40} aria-hidden className="text-success" />
          <p className="mt-2 text-section font-bold">{t.done}</p>
          <p className="mt-2 font-bold break-words">{done.songTitle}</p>
          <p className="mt-1 text-body text-muted">{t.doneNote}</p>
        </div>
      </Dialog>
    );
  }
  if (data?.registered) {
    const { registered } = data;
    return (
      <Dialog
        title={t.title}
        onClose={closeVideoDialog}
        footer={
          <>
            {registered.status === 'active' &&
              registered.instruments.length < INSTRUMENTS.length && (
                <Button
                  variant="secondary"
                  onClick={() => openVideoDialog({ type: 'instruments', youtubeId })}
                >
                  {copy.video.addInstrument}
                </Button>
              )}
            <ButtonLink variant="primary" href={watchHref(youtubeId, registered.instruments[0])}>
              {t.open}
            </ButtonLink>
          </>
        }
      >
        <VideoPreview
          youtubeId={youtubeId}
          title={registered.songTitle}
          note={registered.artist.name}
        />
        <p className="mt-3 text-body">{t.already}</p>
      </Dialog>
    );
  }
  return (
    <Dialog
      title={t.title}
      onClose={closeVideoDialog}
      footer={
        <>
          {cancel}
          <Button
            type="submit"
            form={formId}
            variant="primary"
            loading={create.isPending}
            disabled={!data?.registrable}
          >
            {create.isError ? copy.errors.retry : t.submit}
          </Button>
        </>
      }
    >
      {lookup.error && !data ? (
        <InlineError message={lookup.error.message} onRetry={() => void lookup.refetch()} />
      ) : !data ? (
        <div aria-label={copy.loading} className="flex flex-col gap-4">
          <Skeleton className="h-20" />
          <Skeleton className="h-16" />
          <Skeleton className="h-16" />
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          <VideoPreview
            youtubeId={youtubeId}
            title={data.ytTitle || t.youtubeVideo}
            note={data.ytChannel ? `${data.ytChannel} · YouTube` : 'YouTube'}
          />
          {data.unavailableMessage ? (
            <InlineError message={data.unavailableMessage} />
          ) : (
            <VideoForm
              id={formId}
              dialog={dialog}
              initial={initialValues(data)}
              auto
              disabled={create.isPending}
              onSubmit={(input) => create.mutate(input, { onSuccess: setDone })}
            />
          )}
          {create.error && !create.isPending && (
            <div role="alert" className="text-body text-danger">
              <p className="font-bold">{t.failed}</p>
              <p>{create.error.message}</p>
              <p className="text-meta">{t.kept}</p>
            </div>
          )}
        </div>
      )}
    </Dialog>
  );
}

/** ヘッダーの「動画を登録」から開いたとき */
function UrlForm({ id }: { id: string }) {
  const [url, setUrl] = useState('');
  const [error, setError] = useState<string>();
  return (
    <form
      id={id}
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        const youtubeId = extractYoutubeId(url);
        if (youtubeId) openVideoDialog({ type: 'register', youtubeId });
        else setError(t.badUrl);
      }}
    >
      <TextField
        autoFocus
        label={t.url}
        type="url"
        autoComplete="off"
        placeholder="https://www.youtube.com/watch?v=…"
        value={url}
        error={error}
        onChange={(e) => {
          setUrl(e.target.value);
          setError(undefined);
        }}
      />
      <p className="mt-3 text-meta text-muted">{t.urlNote}</p>
    </form>
  );
}
