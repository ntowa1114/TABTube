'use client';

import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { useAuth } from '@/components/auth/AuthProvider';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { TextField } from '@/components/ui/Form';
import { InlineError } from '@/components/ui/States';
import { setAddTarget } from '@/lib/add-target';
import { api, unwrap } from '@/lib/api/client';
import { copy } from '@/lib/copy';
import { leaveFlash } from '@/lib/flash';

const t = copy.settings;

/** M-07 アカウントを削除 */
export function DeleteAccountDialog({ onClose }: { onClose: () => void }) {
  const { signOut } = useAuth();
  const [word, setWord] = useState('');
  const remove = useMutation({
    mutationFn: () => unwrap(api.me.$delete()),
    onSuccess: async () => {
      setAddTarget(null);
      leaveFlash(t.deleted);
      // ログアウトでトップへ移る。失敗しても、利用者はもういないので読み込み直せばよい
      await signOut().catch(() => window.location.replace('/'));
    },
  });
  const ready = word.trim() === t.deleteWord;
  // 消したあとは、トップへ移るまで待ってもらう
  const busy = remove.isPending || remove.isSuccess;
  return (
    <Dialog
      title={t.deleteAccount}
      onClose={busy ? undefined : onClose}
      footer={
        <>
          <Button variant="secondary" disabled={busy} onClick={onClose}>
            {copy.cancel}
          </Button>
          <Button
            variant="danger"
            disabled={!ready}
            loading={busy}
            className="border-danger! bg-danger! text-bg!"
            onClick={() => remove.mutate()}
          >
            {t.deleteSubmit}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <p className="text-body font-bold text-danger">{t.deleteWarning}</p>
        <p className="text-body">{t.deleteBody}</p>
        <TextField
          label={t.deleteConfirm}
          autoComplete="off"
          value={word}
          onChange={(e) => setWord(e.target.value)}
        />
        {remove.error && <InlineError message={t.deleteFailed} />}
      </div>
    </Dialog>
  );
}
