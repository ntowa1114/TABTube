import type { Instrument } from '@tabtube/shared';

/** 静的書き出しなので、ID はすべてクエリで渡す（02 §1） */
export function watchHref(youtubeId: string, instrument?: Instrument, playlistId?: string) {
  const query = new URLSearchParams({ v: youtubeId });
  if (instrument) query.set('i', instrument);
  if (playlistId) query.set('list', playlistId);
  return `/watch/?${query}`;
}

export const artistHref = (artistId: string) => `/artist/?${new URLSearchParams({ id: artistId })}`;
