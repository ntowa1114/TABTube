import type { Instrument } from '@tabtube/shared';
import type { InstrumentFilterValue } from './instruments';
import type { Sort } from './library';

/** 静的書き出しなので、ID はすべてクエリで渡す（02 §1） */
export function watchHref(youtubeId: string, instrument?: Instrument, playlistId?: string) {
  const query = new URLSearchParams({ v: youtubeId });
  if (instrument) query.set('i', instrument);
  if (playlistId) query.set('list', playlistId);
  return `/watch/?${query}`;
}

export const artistHref = (artistId: string) => `/artist/?${new URLSearchParams({ id: artistId })}`;

export function searchHref(options: { q?: string; filter?: InstrumentFilterValue; sort?: Sort }) {
  const query = new URLSearchParams();
  if (options.q) query.set('q', options.q);
  if (options.filter && options.filter !== 'all') query.set('i', options.filter);
  if (options.sort) query.set('sort', options.sort);
  const text = query.toString();
  return text ? `/search/?${text}` : '/search/';
}
