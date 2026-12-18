import type { Instrument } from './instruments';
import type { VideoStatus } from './schemas';

/** 一覧やカードに出す動画1本分（decide_docs/03-components.md） */
export interface VideoSummary {
  youtubeId: string;
  songTitle: string;
  artist: { id: string; name: string };
  /** 1〜5個。並び順は INSTRUMENTS の順 */
  instruments: Instrument[];
  favoriteCount: number;
  /** YouTube から取れていないときは undefined（長さの表示を省く） */
  durationSec?: number;
  status: VideoStatus;
  /** ISO 8601 */
  createdAt: string;
}
