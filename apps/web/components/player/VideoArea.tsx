'use client';

import { CircleAlert } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useEffect, useLayoutEffect, useRef } from 'react';
import { Thumbnail } from '@/components/Thumbnail';
import { Button, buttonClass } from '@/components/ui/Button';
import { copy } from '@/lib/copy';
import { cx } from '@/lib/cx';
import { player, usePlayer } from '@/lib/player/controller';
import { largeVideoSetting } from '@/lib/player/large';
import { prefersReducedMotion, takeLaunch } from '@/lib/player/launch';
import { useStoredValue } from '@/lib/stored-value';

/** 動画。規約により、再生できる間はこの上に何も重ねない */
export function VideoArea({ youtubeId, onReport }: { youtubeId: string; onReport: () => void }) {
  const router = useRouter();
  const boxRef = useRef<HTMLDivElement>(null);
  const hostRef = useRef<HTMLDivElement>(null);
  const status = usePlayer((s) => (s.youtubeId === youtubeId ? s.status : 'loading'));
  const failed = status === 'unavailable' || status === 'offline';
  const ready = status === 'ready';
  const large = useStoredValue(largeVideoSetting) === 'on';

  useEffect(() => (hostRef.current ? player.attach(hostRef.current) : undefined), []);

  // 押したカードのサムネイルから広げる
  useLayoutEffect(() => {
    const from = takeLaunch(youtubeId);
    const box = boxRef.current;
    if (!from || !box || prefersReducedMotion()) return;
    const to = box.getBoundingClientRect();
    if (to.width === 0) return;
    box.animate(
      [
        {
          transformOrigin: '0 0',
          transform: `translate(${from.left - to.left}px, ${from.top - to.top}px) scale(${from.width / to.width}, ${from.height / to.height})`,
        },
        { transformOrigin: '0 0', transform: 'none' },
      ],
      { duration: 280, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)' },
    );
  }, [youtubeId]);

  return (
    <div
      ref={boxRef}
      className={cx(
        'relative mx-auto aspect-video w-full overflow-hidden bg-video-bg lg:rounded-control',
        // 高さの上限で縦に収める。大きく表示のときは外し、左の列の幅いっぱいまで広げる
        !large && 'lg:max-w-[max(356px,calc((100dvh-366px)*16/9))]',
      )}
    >
      {/* iframe は React の外で差し込む。この中には何も描かない */}
      <div
        ref={hostRef}
        aria-label={copy.player.video}
        className={cx('size-full [&>iframe]:size-full', !ready && 'invisible')}
      />
      {!ready && !failed && (
        <div aria-busy="true" className="absolute inset-0">
          <Thumbnail youtubeId={youtubeId} className="size-full opacity-60" />
        </div>
      )}
      {failed && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 overflow-y-auto bg-surface p-4 text-center">
          <CircleAlert size={24} aria-hidden className="shrink-0 text-danger" />
          <div role="alert">
            <p className="text-item font-bold">
              {status === 'offline' ? copy.errors.network : copy.player.unavailableTitle}
            </p>
            {status === 'unavailable' && (
              <p className="mt-1 hidden text-body text-muted sm:block">
                {copy.player.unavailableBody}
              </p>
            )}
          </div>
          <div className="flex flex-wrap justify-center gap-2">
            {status === 'offline' ? (
              <Button variant="secondary" onClick={() => player.retry()}>
                {copy.errors.retry}
              </Button>
            ) : (
              <>
                <a
                  href={`https://www.youtube.com/watch?v=${youtubeId}`}
                  target="_blank"
                  rel="noreferrer"
                  className={buttonClass('secondary')}
                >
                  {copy.player.openYouTube}
                </a>
                <Button variant="secondary" onClick={onReport}>
                  {copy.video.report}
                </Button>
                <Button variant="secondary" onClick={() => router.back()}>
                  {copy.player.goBack}
                </Button>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
