'use client';

import { usePathname } from 'next/navigation';
import { useEffect, useRef } from 'react';
import { useAuth, usePendingAction } from '@/components/auth/AuthProvider';
import {
  closeVideoDialog,
  openVideoDialog,
  readFormDraft,
  useVideoDialog,
} from '@/lib/video-dialog';
import { EditDialog, InstrumentsDialog } from './EditDialogs';
import { PlaylistsDialog } from './PlaylistsDialog';
import { RegisterDialog } from './RegisterDialog';
import { ReportDialog } from './ReportDialog';

/** M-01〜M-05 の置き場所。どの画面からも openVideoDialog で開く */
export function VideoDialogs() {
  const pathname = usePathname();
  const { status } = useAuth();
  const dialog = useVideoDialog();
  const lastPath = useRef(pathname);

  usePendingAction('registerVideo', ({ youtubeId }) =>
    openVideoDialog({ type: 'register', youtubeId }),
  );
  usePendingAction('addInstruments', ({ youtubeId }) =>
    openVideoDialog({ type: 'instruments', youtubeId }),
  );
  usePendingAction('addToPlaylist', ({ youtubeId, instrument }) =>
    openVideoDialog({ type: 'playlists', youtubeId, instrument }),
  );
  usePendingAction('report', ({ youtubeId }) => openVideoDialog({ type: 'report', youtubeId }));
  // 入力の途中で再ログインしたとき
  useEffect(() => {
    const draft = status === 'signedIn' ? readFormDraft() : null;
    if (draft) openVideoDialog(draft.dialog);
  }, [status]);
  // 画面を移ったら閉じる
  useEffect(() => {
    if (lastPath.current === pathname) return;
    lastPath.current = pathname;
    closeVideoDialog();
  }, [pathname]);

  if (!dialog || status !== 'signedIn') return null;
  switch (dialog.type) {
    case 'register':
      return <RegisterDialog dialog={dialog} />;
    case 'edit':
      return <EditDialog dialog={dialog} />;
    case 'instruments':
      return <InstrumentsDialog dialog={dialog} />;
    case 'playlists':
      return <PlaylistsDialog dialog={dialog} />;
    case 'report':
      return <ReportDialog dialog={dialog} />;
  }
}
