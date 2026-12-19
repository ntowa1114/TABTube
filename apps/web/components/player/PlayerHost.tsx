'use client';

import dynamic from 'next/dynamic';
import { Suspense } from 'react';
import { usePlayerUi } from '@/lib/player/ui';

const PlayerScreen = dynamic(() => import('./PlayerScreen').then((m) => m.PlayerScreen), {
  ssr: false,
});

/**
 * プレイヤーの画面を置く場所。iframe は DOM から外すと読み込み直しになるので、
 * 別の画面では隠すだけにする（05 §5）。一度も開いていなければ、何も読み込まない。
 */
export function PlayerHost({ active }: { active: boolean }) {
  const opened = usePlayerUi((s) => s.target !== null);
  return (
    <div hidden={!active}>
      {(active || opened) && (
        <Suspense>
          <PlayerScreen active={active} />
        </Suspense>
      )}
    </div>
  );
}
