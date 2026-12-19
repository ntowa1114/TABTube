'use client';

import { playlistVisibilitySchema, type PlaylistVisibility } from '@tabtube/shared';
import { Link2, Share } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { ChoiceRow, TextField } from '@/components/ui/Form';
import { InlineError } from '@/components/ui/States';
import { useToast } from '@/components/ui/Toast';
import { copy } from '@/lib/copy';
import { playlistHref } from '@/lib/links';
import { errorMessage, type Playlist, type usePlaylistMutations } from '@/lib/use-playlists';

const t = copy.playlist;

interface ShareDialogProps {
  playlist: Playlist;
  update: ReturnType<typeof usePlaylistMutations>['update'];
  onClose: () => void;
}

/** M-06 プレイリストの共有設定 */
export function ShareDialog({ playlist, update, onClose }: ShareDialogProps) {
  const toast = useToast();
  const [visibility, setVisibility] = useState(playlist.visibility);
  const changed = visibility !== playlist.visibility;
  const url = window.location.origin + playlistHref(playlist.id);

  const save = () =>
    update.mutate(
      { visibility },
      {
        onSuccess: () => {
          toast({ message: copy.toast.saved });
          // 共有にしたときは、続けてリンクをコピーできるように開いたままにする
          if (visibility === 'private') onClose();
        },
      },
    );
  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(url);
      toast({ message: t.linkCopied });
    } catch {
      toast({ message: t.copyFailed, tone: 'error' });
    }
  };

  return (
    <Dialog
      title={t.shareTitle}
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            {changed ? copy.cancel : copy.close}
          </Button>
          <Button variant="primary" disabled={!changed} loading={update.isPending} onClick={save}>
            {t.saveShare}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <p className="text-body font-bold wrap-anywhere">{playlist.name}</p>
        <fieldset className="flex flex-col gap-2">
          <legend className="sr-only">{t.shareTitle}</legend>
          {playlistVisibilitySchema.options.map((value: PlaylistVisibility) => (
            <ChoiceRow
              key={value}
              type="radio"
              name="visibility"
              label={t.visibility[value]}
              description={t.visibilityNote[value]}
              checked={visibility === value}
              onChange={() => setVisibility(value)}
            />
          ))}
        </fieldset>
        {visibility === 'link' && (
          <div className="flex flex-col gap-2">
            <TextField label={t.link} readOnly value={url} onFocus={(e) => e.target.select()} />
            {changed && <p className="text-meta text-muted">{t.linkUnsaved}</p>}
            <Button
              variant="secondary"
              icon={Link2}
              disabled={changed}
              onClick={() => void copyLink()}
            >
              {t.copyLink}
            </Button>
            {'share' in navigator && (
              <Button
                variant="secondary"
                icon={Share}
                disabled={changed}
                // 共有をやめたときも例外になる
                onClick={() =>
                  void navigator.share({ title: playlist.name, url }).catch(() => undefined)
                }
              >
                {t.shareDevice}
              </Button>
            )}
          </div>
        )}
        <p className="text-meta text-muted">{t.shareNote}</p>
        {update.error && <InlineError message={errorMessage(update.error)} />}
      </div>
    </Dialog>
  );
}
