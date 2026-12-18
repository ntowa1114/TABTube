'use client';

import { isYoutubeId } from '@tabtube/shared';
import { Play } from 'lucide-react';
import { useState } from 'react';
import { Thumbnail } from '@/components/Thumbnail';
import { copy } from '@/lib/copy';

const INTRO_VIDEO_ID = process.env.NEXT_PUBLIC_INTRO_VIDEO_ID ?? '';

/** 使い方動画。押すまで YouTube の埋め込みを読み込まない。動画IDが未設定なら出さない */
export function IntroVideo() {
  const [playing, setPlaying] = useState(false);
  if (!isYoutubeId(INTRO_VIDEO_ID)) return null;
  return (
    <section className="mx-auto mt-10 max-w-[640px]">
      <h2 className="mb-3 text-section font-bold">{copy.top.introTitle}</h2>
      <div className="aspect-video overflow-hidden rounded-control bg-video-bg">
        {playing ? (
          <iframe
            src={`https://www.youtube.com/embed/${INTRO_VIDEO_ID}?playsinline=1`}
            title={copy.top.introTitle}
            allow="encrypted-media; picture-in-picture; fullscreen"
            className="size-full"
          />
        ) : (
          <button
            type="button"
            aria-label={copy.top.introPlay}
            onClick={() => setPlaying(true)}
            className="relative size-full"
          >
            <Thumbnail youtubeId={INTRO_VIDEO_ID} className="size-full" />
            <span className="absolute inset-0 m-auto flex h-12 w-17 items-center justify-center rounded-control bg-[#f00] text-white">
              <Play size={24} aria-hidden fill="currentColor" />
            </span>
          </button>
        )}
      </div>
    </section>
  );
}
