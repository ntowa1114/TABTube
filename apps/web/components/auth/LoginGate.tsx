'use client';

import { useState, type ReactNode } from 'react';
import { copy } from '@/lib/copy';
import { useAuth } from './AuthProvider';
import { GoogleLoginButton } from './GoogleLoginButton';
import { LoginConsent } from './LoginConsent';

/** ログインが必要な画面。未ログインなら、M-10 と同じ内容をページとして出す */
export function LoginGate({ children }: { children: ReactNode }) {
  const { status, signIn } = useAuth();
  const [error, setError] = useState<string | null>(null);

  if (status === 'signedIn') return children;
  if (status === 'loading') return <div aria-busy="true" className="min-h-40" />;
  return (
    <section className="rounded-control border border-border bg-surface p-5">
      <h1 className="text-section font-bold">{copy.login.defaultTitle}</h1>
      <p className="mt-2 mb-4 text-body text-muted">{copy.login.body}</p>
      <GoogleLoginButton onLogin={() => signIn()} onError={setError} />
      <LoginConsent className="mt-3" />
      {error && (
        <p role="alert" className="mt-3 text-body text-danger">
          {error}
        </p>
      )}
    </section>
  );
}
