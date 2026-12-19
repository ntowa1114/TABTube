import { formatTime, type Instrument } from '@tabtube/shared';
import { Bookmark, Play } from 'lucide-react';
import { copy } from '@/lib/copy';
import { watchHref } from '@/lib/links';
import { InstrumentBadge } from './InstrumentBadge';
import { Thumbnail } from './Thumbnail';
import { ButtonLink } from './ui/Button';

interface ContinueCardProps {
  youtubeId: string;
  songTitle: string;
  artistName: string;
  instrument: Instrument;
  positionSec: number;
  durationSec?: number;
  /** 未ログインのときは渡さない */
  loopCount?: number;
}

/** 続きから練習（ホーム） */
export function ContinueCard(props: ContinueCardProps) {
  const { youtubeId, songTitle, artistName, instrument, positionSec, durationSec, loopCount } =
    props;
  const href = watchHref(
    youtubeId,
    instrument,
    undefined,
    // ほぼ最後まで見ていたら、最初から
    durationSec !== undefined && positionSec > durationSec - 5 ? 0 : positionSec,
  );
  const position = [positionSec, durationSec]
    .filter((sec) => sec !== undefined)
    .map((sec) => formatTime(sec, false))
    .join(' / ');

  return (
    <article className="flex flex-col gap-3 rounded-control border border-border bg-surface p-3 lg:flex-row lg:items-center lg:gap-5">
      <div className="flex min-w-0 flex-1 items-center gap-3 lg:gap-5">
        <Thumbnail
          youtubeId={youtubeId}
          className="h-[58px] w-[104px] shrink-0 rounded-[4px] lg:h-[138px] lg:w-[246px]"
        />
        <div className="min-w-0 flex-1">
          <p className="hidden text-meta font-bold text-accent lg:block">
            {copy.continueCard.last}
          </p>
          <h3 title={songTitle} className="truncate text-item font-bold lg:text-title">
            {songTitle}
          </h3>
          <p className="truncate text-meta text-muted lg:text-body">{artistName}</p>
          <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-meta text-muted">
            <InstrumentBadge instrument={instrument} />
            {loopCount !== undefined && (
              <span className="inline-flex items-center gap-1">
                <Bookmark size={13} aria-hidden />
                <span className="lg:hidden">{copy.continueCard.loopsShort(loopCount)}</span>
                <span className="hidden lg:inline">{copy.continueCard.loops(loopCount)}</span>
              </span>
            )}
            <span className="tabular hidden lg:inline">
              {copy.continueCard.position} {position}
            </span>
          </div>
        </div>
      </div>
      <ButtonLink href={href} variant="primary" icon={Play} className="h-11 lg:mr-2">
        <span className="lg:hidden">{copy.continueCard.resumeShort}</span>
        <span className="hidden lg:inline">{copy.continueCard.resume}</span>
      </ButtonLink>
    </article>
  );
}
