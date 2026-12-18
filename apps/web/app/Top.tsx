'use client';

import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { useAuth } from '@/components/auth/AuthProvider';
import { LegalLinks } from '@/components/shell/LegalLinks';
import { ButtonLink } from '@/components/ui/Button';
import { copy } from '@/lib/copy';

// このタブで最初に開いたのがトップかどうか。ロゴを押して来たときは、ホームへ移さない
let landedOnTop = typeof window !== 'undefined' && window.location.pathname === '/';

/** S-00 の仮の中身（P5-3 で作り込む）。ログイン済みで直接開いたら、ホームへ置き換え遷移する */
export function Top() {
  const { status } = useAuth();
  const router = useRouter();
  useEffect(() => {
    if (status !== 'signedIn' || !landedOnTop) return;
    landedOnTop = false;
    router.replace('/home/');
  }, [status, router]);

  return (
    <div className="mx-auto flex max-w-[1040px] flex-col items-center px-4 py-20 text-center">
      <h1 className="text-[32px] leading-snug font-bold lg:text-hero">
        {copy.top.heading.map((line) => (
          <span key={line} className="block">
            {line}
          </span>
        ))}
      </h1>
      <p className="mt-4 text-item text-muted">{copy.top.note}</p>
      <ButtonLink href="/home/" variant="primary" size="lg" className="mt-8 px-8">
        {copy.top.start}
      </ButtonLink>
      <p className="mt-4 text-meta text-muted">{copy.top.loginNote}</p>
      <LegalLinks className="mt-20 flex-wrap justify-center gap-x-4" />
      <p className="mt-2 text-meta text-muted">{copy.legal.youtubeApi}</p>
    </div>
  );
}
