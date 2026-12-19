'use client';

import { REPORT_REASONS, type ReportReason } from '@tabtube/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { ChoiceRow, TextArea } from '@/components/ui/Form';
import { InlineError } from '@/components/ui/States';
import { useToast } from '@/components/ui/Toast';
import { api, unwrap } from '@/lib/api/client';
import { ApiRequestError } from '@/lib/api/errors';
import { copy } from '@/lib/copy';
import { useLibrary } from '@/lib/use-library';
import { errorMessage } from '@/lib/use-playlists';
import { closeVideoDialog, type VideoDialog } from '@/lib/video-dialog';

const t = copy.report;

/** M-05 通報する（1人1動画1回） */
export function ReportDialog({ dialog }: { dialog: Extract<VideoDialog, { type: 'report' }> }) {
  const { youtubeId } = dialog;
  const param = { youtubeId };
  const queryKey = ['me', 'reported', youtubeId];
  const client = useQueryClient();
  const toast = useToast();
  const name = useLibrary().data?.videoById.get(youtubeId)?.songTitle;
  const [reason, setReason] = useState<ReportReason | null>(null);
  const [note, setNote] = useState('');

  const mine = useQuery({
    queryKey,
    queryFn: async () =>
      (await unwrap(api.videos[':youtubeId'].reports.mine.$get({ param }))).reported,
  });
  const send = useMutation({
    mutationFn: (value: ReportReason) =>
      unwrap(
        api.videos[':youtubeId'].reports.$post({
          param,
          json: { reason: value, note: note.trim() || undefined },
        }),
      ),
    onSuccess: () => {
      client.setQueryData(queryKey, true);
      toast({ message: t.thanks });
      closeVideoDialog();
    },
    onError: (error) => {
      if (error instanceof ApiRequestError && error.code === 'conflict')
        client.setQueryData(queryKey, true);
    },
  });

  return (
    <Dialog
      title={t.title}
      onClose={closeVideoDialog}
      footer={
        <>
          <Button variant="secondary" onClick={closeVideoDialog}>
            {copy.cancel}
          </Button>
          <Button
            variant="primary"
            disabled={!reason || mine.data === true}
            loading={send.isPending}
            onClick={() => reason && send.mutate(reason)}
          >
            {t.submit}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        {mine.data ? (
          <p role="status" className="text-body font-bold">
            {t.already}
          </p>
        ) : (
          <>
            <p className="text-body wrap-anywhere">{t.body(name ?? copy.register.youtubeVideo)}</p>
            <fieldset className="flex flex-col gap-2">
              <legend className="sr-only">{t.reason}</legend>
              {REPORT_REASONS.map((value) => (
                <ChoiceRow
                  key={value}
                  type="radio"
                  name="reason"
                  label={t.reasons[value]}
                  checked={reason === value}
                  onChange={() => setReason(value)}
                />
              ))}
            </fieldset>
            <TextArea
              label={t.note}
              placeholder={t.notePlaceholder}
              maxLength={200}
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
            {send.error && <InlineError message={errorMessage(send.error)} />}
          </>
        )}
      </div>
    </Dialog>
  );
}
