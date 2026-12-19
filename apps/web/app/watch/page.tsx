import type { Metadata } from 'next';
import { copy } from '@/lib/copy';

export const metadata: Metadata = { title: copy.nav.player };

/** 中身は components/player/PlayerHost。別の画面へ移っても iframe を残すため、骨組みの側に置いている */
export default function WatchPage() {
  return null;
}
