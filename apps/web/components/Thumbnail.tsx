'use client';

import { Music } from 'lucide-react';
import { useState } from 'react';
import { cx } from '@/lib/cx';

/** YouTube のサムネイル。曲名は隣に必ず出すので alt は空にする */
export function Thumbnail({ youtubeId, className }: { youtubeId: string; className?: string }) {
  const [failedId, setFailedId] = useState<string | null>(null);
  if (failedId === youtubeId) {
    return (
      <div className={cx('flex items-center justify-center bg-surface text-muted', className)}>
        <Music size={20} aria-hidden />
      </div>
    );
  }
  return (
    // 静的書き出しでは next/image の最適化が使えない
    <img
      src={`https://i.ytimg.com/vi/${youtubeId}/mqdefault.jpg`}
      alt=""
      width={320}
      height={180}
      loading="lazy"
      decoding="async"
      onError={() => setFailedId(youtubeId)}
      className={cx('bg-surface object-cover', className)}
    />
  );
}
