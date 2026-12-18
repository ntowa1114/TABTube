'use client';

import type { ComponentProps } from 'react';
import { copy } from '@/lib/copy';
import { useShownCount } from '@/lib/use-url';
import { Button } from './ui/Button';
import { Videos } from './VideoSection';

/** 20件ずつ出す一覧。pageKey は検索条件（変わると最初の20件に戻る） */
export function PagedVideos({
  pageKey,
  videos,
  ...rest
}: ComponentProps<typeof Videos> & { pageKey: string }) {
  const [shown, more] = useShownCount(pageKey);
  return (
    <div className="flex flex-col gap-4">
      <Videos {...rest} videos={videos?.slice(0, shown)} />
      {videos && videos.length > shown && (
        <Button variant="secondary" className="h-11 self-center px-8" onClick={more}>
          {copy.library.more(videos.length - shown)}
        </Button>
      )}
    </div>
  );
}
