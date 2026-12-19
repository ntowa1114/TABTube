import type { Instrument } from '@tabtube/shared';
import { useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { useAuth } from '@/components/auth/AuthProvider';
import { api, unwrap } from '../api/client';
import { writeGuestHistory } from '../history';
import { meKeys } from '../use-me';
import { player } from './controller';

/** 開いたとき・止めたとき・離れるときに、再生履歴と位置を残す */
export function useRecordHistory(youtubeId: string | null, instrument: Instrument | null): void {
  const { status } = useAuth();
  const client = useQueryClient();

  useEffect(() => {
    if (!youtubeId || !instrument || status === 'loading') return;
    let last = '';
    const save = () => {
      const state = player.store.get();
      if (state.youtubeId !== youtubeId || state.status !== 'ready') return;
      const positionSec = Math.floor(state.currentTime * 10) / 10;
      if (last === String(positionSec)) return;
      last = String(positionSec);
      if (status === 'signedIn') {
        // 記録できなくても練習は続けられるので、失敗は知らせない
        unwrap(
          api.me.history[':youtubeId'].$put(
            { param: { youtubeId }, json: { instrument, positionSec } },
            { init: { keepalive: true } },
          ),
        )
          .then(() => client.invalidateQueries({ queryKey: meKeys.history }))
          .catch(() => undefined);
      } else {
        writeGuestHistory({
          youtubeId,
          instrument,
          positionSec,
          openedAt: new Date().toISOString(),
        });
        void client.invalidateQueries({ queryKey: meKeys.guestHistory });
      }
    };

    let { status: wasStatus, playing: wasPlaying } = player.store.get();
    save();
    const off = player.store.subscribe(() => {
      const now = player.store.get();
      const opened = now.status === 'ready' && wasStatus !== 'ready';
      const stopped = wasPlaying && !now.playing;
      wasStatus = now.status;
      wasPlaying = now.playing;
      if (opened || stopped) save();
    });
    const onHide = () => {
      if (document.visibilityState === 'hidden') save();
    };
    document.addEventListener('visibilitychange', onHide);
    return () => {
      save();
      off();
      document.removeEventListener('visibilitychange', onHide);
    };
  }, [youtubeId, instrument, status, client]);
}
