'use client';

import { extractYoutubeId } from '@tabtube/shared';
import { ChevronRight, History, User } from 'lucide-react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { InstrumentFilter } from '@/components/InstrumentFilter';
import { LoadError } from '@/components/LoadError';
import { PagedVideos } from '@/components/PagedVideos';
import { PageHeading } from '@/components/PageHeading';
import { SortSelect } from '@/components/SortSelect';
import { SearchInput } from '@/components/ui/SearchInput';
import { SectionHeader } from '@/components/ui/SectionHeader';
import { EmptyState, Skeleton } from '@/components/ui/States';
import { copy } from '@/lib/copy';
import {
  findArtist,
  popularArtists,
  searchVideos,
  SORTS,
  type Library,
  type SortOrMatch,
} from '@/lib/library';
import { artistHref } from '@/lib/links';
import { addRecentSearch, useRecentSearches } from '@/lib/recent-searches';
import { useLibrary } from '@/lib/use-library';
import { replaceQuery, useFilterParam } from '@/lib/use-url';
import { useVideoActions } from '@/lib/use-video-actions';
import { UrlRegister, YouTubeSearch } from './YouTubeSearch';

/** 入力が落ち着いてから URL に書く（1文字ごとに書くと、Safari の回数制限に当たる） */
const URL_DELAY_MS = 300;

function useQueryText(): [string, (value: string) => void] {
  const fromUrl = useSearchParams().get('q') ?? '';
  const [text, setText] = useState(fromUrl);
  const [seen, setSeen] = useState(fromUrl);
  const [written, setWritten] = useState(fromUrl);
  // 戻る・進むやリンクで URL が変わったときだけ、入力欄を合わせる
  if (fromUrl !== seen) {
    setSeen(fromUrl);
    if (fromUrl !== written) {
      setWritten(fromUrl);
      setText(fromUrl);
    }
  }
  useEffect(() => {
    if (text === written) return;
    const timer = window.setTimeout(() => {
      setWritten(text);
      replaceQuery({ q: text });
    }, URL_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [text, written]);
  return [text, setText];
}

/** S-02 検索 */
export function Search() {
  const params = useSearchParams();
  const [text, setText] = useQueryText();
  const [filter, setFilter] = useFilterParam();
  const { data: library, error, refetch } = useLibrary();
  const videoActions = useVideoActions();
  const inputRef = useRef<HTMLInputElement>(null);

  const q = useDeferredValue(text.trim());
  const sortParam = SORTS.find((s) => s === params.get('sort'));
  const sort: SortOrMatch = sortParam ?? (q ? 'match' : 'new');
  // 「もっと見る」から来たとき（検索語なしで並び順だけある）は、全件の一覧を出す
  const browsing = q !== '' || sortParam !== undefined || filter !== 'all';

  const pastedId = q.includes('/') ? extractYoutubeId(q) : null;
  const results = useMemo(() => {
    if (!library || !browsing || pastedId) return undefined;
    return searchVideos(library, { q, filter, sort });
  }, [library, browsing, pastedId, q, filter, sort]);
  const artist = library && q ? findArtist(library, q) : null;

  useEffect(() => {
    // スマホでは、開いた途端にキーボードが出ると候補が隠れる
    const canHover = window.matchMedia('(hover: hover)').matches;
    if (canHover && inputRef.current?.value === '') inputRef.current.focus({ preventScroll: true });
  }, []);

  return (
    <div className="flex flex-col gap-6">
      <PageHeading title={copy.nav.search} description={copy.library.searchDescription} />
      <SearchInput
        inputRef={inputRef}
        size="lg"
        value={text}
        onChange={setText}
        onSubmit={(value) => {
          addRecentSearch(value);
          inputRef.current?.blur(); // スマホのキーボードを閉じる
        }}
      />
      <InstrumentFilter value={filter} onChange={setFilter} />

      {error && !library ? (
        <LoadError error={error} onRetry={() => void refetch()} />
      ) : pastedId ? (
        <UrlRegister youtubeId={pastedId} library={library} />
      ) : !browsing ? (
        <BeforeSearch library={library} onPick={setText} />
      ) : (
        <>
          {artist && (
            <Link
              href={artistHref(artist.id)}
              className="flex h-[42px] items-center gap-2 rounded-control border border-border bg-surface px-3 hover:border-accent pointer-coarse:h-11"
            >
              <User size={16} aria-hidden className="shrink-0 text-muted" />
              <span className="truncate font-bold text-accent">{artist.name}</span>
              <span className="ml-auto inline-flex shrink-0 items-center gap-1 text-meta text-muted">
                {copy.library.artistCount(artist.videoCount)}
                <ChevronRight size={14} aria-hidden />
              </span>
            </Link>
          )}
          <section
            className="flex flex-col gap-4"
            onClickCapture={(e) => {
              if ((e.target as Element).closest('a')) addRecentSearch(q);
            }}
          >
            <SectionHeader title={copy.library.results}>
              <div className="ml-auto flex items-center gap-3">
                <p role="status" className="text-meta text-muted">
                  {results && copy.library.count(results.length)}
                </p>
                <SortSelect
                  value={sort}
                  withMatch={q !== ''}
                  onChange={(value) => replaceQuery({ sort: value === 'match' ? null : value })}
                />
              </div>
            </SectionHeader>
            {results?.length === 0 ? (
              <EmptyState title={copy.library.noResults}>
                {q ? copy.library.noResultsHint : copy.library.noFilteredHint}
              </EmptyState>
            ) : (
              <PagedVideos
                pageKey={JSON.stringify([q, filter, sort])}
                videos={results}
                layout="list"
                filter={filter}
                {...videoActions}
              />
            )}
          </section>
          {/* 先に出すと、あとから一覧が割り込んで位置がずれる */}
          {q !== '' && results && (
            <YouTubeSearch q={q} library={library} emphasized={results.length === 0} />
          )}
        </>
      )}
    </div>
  );
}

function BeforeSearch({
  library,
  onPick,
}: {
  library: Library | undefined;
  onPick: (q: string) => void;
}) {
  const recent = useRecentSearches();
  return (
    <>
      {recent.length > 0 && (
        <section className="flex flex-col gap-3">
          <SectionHeader title={copy.library.recentSearches} />
          <div className="flex flex-wrap gap-2">
            {recent.map((q) => (
              <button
                key={q}
                type="button"
                onClick={() => onPick(q)}
                className="inline-flex h-8 max-w-full items-center gap-1.5 rounded-pill border border-border bg-bg px-3 text-[13px] hover:bg-surface pointer-coarse:h-11"
              >
                <History size={14} aria-hidden className="shrink-0 text-muted" />
                <span className="truncate">{q}</span>
              </button>
            ))}
          </div>
        </section>
      )}
      <section className="flex flex-col gap-3">
        <SectionHeader title={copy.library.popularArtists} />
        {library ? (
          <ul className="grid grid-cols-1 gap-x-6 lg:grid-cols-2">
            {popularArtists(library, 10).map((artist) => (
              <li key={artist.id} className="border-b border-border">
                <Link
                  href={artistHref(artist.id)}
                  className="flex h-11 items-center justify-between gap-3 px-2 hover:bg-surface"
                >
                  <span className="truncate font-semibold">{artist.name}</span>
                  <span className="inline-flex shrink-0 items-center gap-1 text-meta text-muted">
                    {copy.library.count(artist.videoCount)}
                    <ChevronRight size={14} aria-hidden />
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <Skeleton className="h-55" />
        )}
      </section>
    </>
  );
}
