'use client';

import { useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { useAuth } from '@/components/auth/AuthProvider';
import { useToast } from '@/components/ui/Toast';
import { api, unwrap } from '@/lib/api/client';
import { takeFlash } from '@/lib/flash';
import { clearGuestHistory, readGuestHistory } from '@/lib/history';
import { meKeys } from '@/lib/use-me';

let importing = false;

/** ログインした直後の履歴の取り込みと、読み込み直したあとのお知らせ */
export function SessionEffects() {
  const { status } = useAuth();
  const client = useQueryClient();
  const toast = useToast();

  useEffect(() => {
    if (status === 'loading') return;
    const message = takeFlash();
    if (message) toast({ message });
  }, [status, toast]);

  useEffect(() => {
    if (status !== 'signedIn' || importing) return;
    const items = readGuestHistory();
    if (items.length === 0) return;
    importing = true;
    unwrap(api.me.history.import.$post({ json: { items } }))
      .then(() => {
        clearGuestHistory();
        return client.invalidateQueries({ queryKey: meKeys.history });
      })
      // 取り込めなければ端末に残るので、次に開いたときにやり直す
      .catch(() => undefined)
      .finally(() => {
        importing = false;
      });
  }, [status, client]);

  return null;
}
