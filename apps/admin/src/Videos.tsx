import { useEffect, useState } from 'react';
import { useVideos, type VideoStatus } from './api';
import { inputClass, ListState, rowClass, StatusBadge, statusOptions, Thumb } from './ui';
import { INSTRUMENT_LABELS, VideoActions } from './VideoActions';

export function Videos() {
  const [text, setText] = useState('');
  const [q, setQ] = useState('');
  const [status, setStatus] = useState<VideoStatus | ''>('');
  const videos = useVideos(q, status);
  const { data } = videos;

  // 検索のたびに全件を読むので、入力が止まってから送る
  useEffect(() => {
    const timer = window.setTimeout(() => setQ(text.trim()), 400);
    return () => window.clearTimeout(timer);
  }, [text]);

  return (
    <>
      <div className="flex flex-wrap items-center gap-3">
        <input
          type="search"
          aria-label="動画を検索"
          placeholder="曲名・アーティスト名・動画ID"
          maxLength={100}
          value={text}
          onChange={(e) => setText(e.target.value)}
          className={`${inputClass} max-w-[360px]`}
        />
        <select
          aria-label="状態"
          value={status}
          onChange={(e) => setStatus(e.target.value as VideoStatus | '')}
          className={`${inputClass} w-auto!`}
        >
          <option value="">すべての状態</option>
          {statusOptions.map((s) => (
            <option key={s.value} value={s.value}>
              {s.label}
            </option>
          ))}
        </select>
        {data && (
          <p role="status" className="text-meta text-muted">
            {data.total}件
            {data.total > data.items.length && `（新しい${data.items.length}件を表示）`}
          </p>
        )}
      </div>
      <ListState query={videos} empty={data?.total === 0 && '一致する動画はありません'} />
      <ul className={videos.isPlaceholderData ? 'opacity-60' : undefined}>
        {data?.items.map((video) => (
          <li key={video.youtubeId} className={rowClass}>
            <Thumb youtubeId={video.youtubeId} />
            <div className="min-w-0 flex-1 basis-60">
              <p className="flex flex-wrap items-center gap-2 text-item font-bold">
                {video.songTitle}
                <StatusBadge status={video.status} />
              </p>
              <p className="text-meta text-muted">
                {video.artist.name} ·{' '}
                {video.instruments.map((i) => INSTRUMENT_LABELS[i]).join('・')}
              </p>
              <p className="text-meta text-muted wrap-anywhere">YouTube：{video.ytTitle}</p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <VideoActions video={video} />
            </div>
          </li>
        ))}
      </ul>
    </>
  );
}
