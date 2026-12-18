'use client';

import { Hub } from 'aws-amplify/utils';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { useAuth } from '@/components/auth/AuthProvider';
import { GoogleLoginButton } from '@/components/auth/GoogleLoginButton';
import { ButtonLink } from '@/components/ui/Button';
import { takeReturnTo } from '@/lib/auth/pending-action';
import { copy } from '@/lib/copy';

/** 通常は1〜2秒で終わる。何かの理由で返事がないときに、待ち続けないための時間 */
const TIMEOUT_MS = 15_000;

/** Google から戻ってくるページ。code の交換は Amplify が行い、終わったら元の画面へ移る */
export function Callback() {
  const { status, signIn } = useAuth();
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (status === 'signedIn') router.replace(takeReturnTo() ?? '/home/');
  }, [status, router]);

  useEffect(() => {
    const fail = () => setError(copy.login.failed);
    const off = Hub.listen('auth', ({ payload }) => {
      if (payload.event === 'signInWithRedirect_failure') fail();
    });
    const timer = window.setTimeout(fail, TIMEOUT_MS);
    return () => {
      off();
      window.clearTimeout(timer);
    };
  }, []);

  return (
    <div className="mx-auto flex max-w-[536px] flex-col items-center gap-4 px-4 py-20 text-center">
      {error && status !== 'signedIn' ? (
        <>
          <p role="alert" className="text-item">
            {error}
          </p>
          <GoogleLoginButton
            onLogin={() => signIn({ returnTo: takeReturnTo() ?? '/home/' })}
            onError={(message) => message && setError(message)}
          />
          <ButtonLink href="/home/" variant="ghost">
            {copy.errors.home}
          </ButtonLink>
        </>
      ) : (
        <p role="status" className="text-item text-muted">
          {copy.login.working}
        </p>
      )}
    </div>
  );
}
