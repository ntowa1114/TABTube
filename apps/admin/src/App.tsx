import { useEffect, useState } from 'react';
import { useReports } from './api';
import { Artists } from './Artists';
import { Ingest } from './Ingest';
import { isAdmin } from './auth';
import { Reports } from './Reports';
import { Videos } from './Videos';

export function App() {
  const [allowed, setAllowed] = useState<boolean | null>(null);
  useEffect(() => {
    void isAdmin().then(setAllowed);
  }, []);
  if (allowed === null) return null;
  return allowed ? <Admin /> : <NotFound />;
}

/** 管理者以外には、Web の 404 と同じ文言だけを見せる */
function NotFound() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-3 px-4 text-center">
      <p className="text-hero font-bold text-muted">404</p>
      <h1 className="text-title font-bold">ページが見つかりません</h1>
      <p className="text-body text-muted">URLが変わったか、ページが削除された可能性があります。</p>
      <a href="/home/" className="mt-2 text-body font-bold text-accent hover:underline">
        ホームへ戻る
      </a>
    </main>
  );
}

const TABS = [
  { id: 'reports', label: '通報', Content: Reports },
  { id: 'videos', label: '動画', Content: Videos },
  { id: 'artists', label: 'アーティスト', Content: Artists },
  { id: 'ingest', label: '取り込み', Content: Ingest },
] as const;

const tabOfUrl = () => TABS.find((t) => `#${t.id}` === window.location.hash) ?? TABS[0];

function Admin() {
  const [tab, setTab] = useState<(typeof TABS)[number]>(tabOfUrl);
  const { data: reports } = useReports();
  useEffect(() => {
    document.title = '管理 | TABTube';
    const onHash = () => setTab(tabOfUrl());
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);
  return (
    <main className="mx-auto flex max-w-[1040px] flex-col gap-5 px-4 py-6">
      <header className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-title font-bold">管理</h1>
          <p className="text-body text-muted">
            通報、動画、アーティスト、チャンネルからの取り込みを管理します。
          </p>
        </div>
        <a href="/home/" className="py-2 text-body font-bold text-accent hover:underline">
          TABTubeへ
        </a>
      </header>
      <nav aria-label="管理の区分" className="flex border-b border-border">
        {TABS.map(({ id, label }) => (
          <a
            key={id}
            href={`#${id}`}
            aria-current={id === tab.id ? 'page' : undefined}
            className={`flex h-11 items-center gap-1.5 border-b-2 px-3 text-body ${
              id === tab.id ? 'border-tab-line font-bold' : 'border-transparent text-muted'
            }`}
          >
            {label}
            {id === 'reports' && reports && reports.length > 0 && (
              <span className="rounded-pill bg-danger px-2 text-meta font-bold text-bg">
                {reports.length}
              </span>
            )}
          </a>
        ))}
      </nav>
      <tab.Content />
    </main>
  );
}
