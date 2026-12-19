import type { ReactNode } from 'react';
import { Thumbnail } from '@/components/Thumbnail';

interface VideoPreviewProps {
  youtubeId: string;
  title: string;
  note?: string;
  /** 右端（狭い画面では下）に置くもの */
  children?: ReactNode;
}

/** サムネイルと題名の1行。登録・編集の対象を示すのに使う */
export function VideoPreview({ youtubeId, title, note, children }: VideoPreviewProps) {
  return (
    <div className="flex flex-wrap items-center gap-3 rounded-control border border-border bg-surface p-3">
      <Thumbnail youtubeId={youtubeId} className="h-[54px] w-24 shrink-0 rounded-[4px]" />
      <div className="min-w-0 flex-1 basis-40">
        <p title={title} className="line-clamp-2 text-body font-bold break-words">
          {title}
        </p>
        {note && <p className="truncate text-meta text-muted">{note}</p>}
      </div>
      {children}
    </div>
  );
}
