import { INSTRUMENTS, normalize, type Instrument } from '@tabtube/shared';
import { useState } from 'react';
import { useArtists, useDeleteVideo, usePatchVideo, type Artist, type VideoStatus } from './api';
import { ArtistField, Button, Dialog, ErrorText, Field } from './ui';

export const INSTRUMENT_LABELS: Record<Instrument, string> = {
  guitar: 'ギター',
  bass: 'ベース',
  drums: 'ドラム',
  keyboard: 'キーボード',
  other: 'その他',
};

interface Video {
  youtubeId: string;
  songTitle: string;
  artist: { id: string; name: string };
  status: VideoStatus;
  instruments: Instrument[];
}

export const findArtist = (artists: readonly Artist[], name: string) =>
  artists.find((a) => [a.name, ...a.aliases].some((n) => normalize(n) === normalize(name)));

/** 動画の確認・編集・非表示・再表示・削除 */
export function VideoActions({ video, onHide }: { video: Video; onHide?: () => void }) {
  const [open, setOpen] = useState<'edit' | 'delete' | null>(null);
  const patch = usePatchVideo();
  const remove = useDeleteVideo();
  const { youtubeId, status } = video;
  const close = () => setOpen(null);
  return (
    <>
      <a
        href={`https://www.youtube.com/watch?v=${youtubeId}`}
        target="_blank"
        rel="noreferrer"
        className="inline-flex h-9 items-center px-2 text-body font-bold text-accent hover:underline pointer-coarse:h-11"
      >
        動画を確認
      </a>
      <Button onClick={() => setOpen('edit')}>編集</Button>
      {status === 'hidden' ? (
        <Button
          disabled={patch.isPending}
          onClick={() => patch.mutate({ youtubeId, status: 'active' })}
        >
          再表示
        </Button>
      ) : (
        <Button
          disabled={patch.isPending}
          onClick={() => patch.mutate({ youtubeId, status: 'hidden' }, { onSuccess: onHide })}
        >
          非表示
        </Button>
      )}
      <Button variant="danger" onClick={() => setOpen('delete')}>
        削除
      </Button>
      <ErrorText error={patch.error} />
      {open === 'edit' && <EditVideo video={video} onClose={close} />}
      {open === 'delete' && (
        <Dialog
          title="動画を削除"
          submit="削除する"
          danger
          busy={remove.isPending}
          error={remove.error}
          onClose={close}
          onSubmit={() => remove.mutate(youtubeId, { onSuccess: close })}
        >
          <p className="text-body">
            「{video.songTitle}
            」を削除します。元に戻せません。一時的に隠すだけなら「非表示」を使ってください。
          </p>
        </Dialog>
      )}
    </>
  );
}

function EditVideo({ video, onClose }: { video: Video; onClose: () => void }) {
  const { data: artists = [] } = useArtists();
  const patch = usePatchVideo();
  const [songTitle, setSongTitle] = useState(video.songTitle);
  const [artist, setArtist] = useState(video.artist.name);
  const [instruments, setInstruments] = useState(video.instruments);

  const name = artist.trim();
  const found = findArtist(artists, name);
  const artistChanged = name !== video.artist.name && found?.id !== video.artist.id;
  const changes = {
    ...(songTitle.trim() !== video.songTitle && { songTitle: songTitle.trim() }),
    ...(artistChanged && { artist: found ? { id: found.id } : { name } }),
    ...(instruments.join() !== video.instruments.join() && { instruments }),
  };
  return (
    <Dialog
      title="動画の編集"
      submit="保存"
      busy={patch.isPending}
      disabled={
        !songTitle.trim() || !name || instruments.length === 0 || Object.keys(changes).length === 0
      }
      error={patch.error}
      onClose={onClose}
      onSubmit={() =>
        patch.mutate({ youtubeId: video.youtubeId, ...changes }, { onSuccess: onClose })
      }
    >
      <Field
        label="曲名"
        maxLength={100}
        value={songTitle}
        onChange={(e) => setSongTitle(e.target.value)}
      />
      <ArtistField
        label="アーティスト"
        maxLength={100}
        artists={artists}
        value={artist}
        onChange={(e) => setArtist(e.target.value)}
      />
      {artistChanged && name && (
        <p className="text-meta text-muted">
          {found ? `「${found.name}」にします` : '新しいアーティストとして登録します'}
        </p>
      )}
      <fieldset className="flex flex-wrap gap-x-4 gap-y-1">
        <legend className="mb-1 text-body font-bold">楽器</legend>
        {INSTRUMENTS.map((i) => (
          <label key={i} className="inline-flex min-h-9 items-center gap-2 text-body">
            <input
              type="checkbox"
              checked={instruments.includes(i)}
              onChange={(e) =>
                setInstruments(
                  INSTRUMENTS.filter((x) => (x === i ? e.target.checked : instruments.includes(x))),
                )
              }
            />
            {INSTRUMENT_LABELS[i]}
          </label>
        ))}
      </fieldset>
    </Dialog>
  );
}
