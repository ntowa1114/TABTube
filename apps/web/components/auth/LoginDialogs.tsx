'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import type { PendingAction } from '@/lib/auth/pending-action';
import { copy, loginTitles } from '@/lib/copy';
import { GoogleLoginButton } from './GoogleLoginButton';
import { LoginConsent } from './LoginConsent';

function ErrorText({ message }: { message: string | null }) {
  return message ? (
    <p role="alert" className="mt-3 text-body text-danger">
      {message}
    </p>
  ) : null;
}

/** M-10 ログインのお願い */
export function LoginDialog({
  action,
  onLogin,
  onClose,
}: {
  action: PendingAction;
  onLogin: () => Promise<void>;
  onClose: () => void;
}) {
  const [error, setError] = useState<string | null>(null);
  return (
    <Dialog
      title={loginTitles[action.type] ?? copy.login.defaultTitle}
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" className="h-11" onClick={onClose}>
            {copy.login.later}
          </Button>
          <GoogleLoginButton onLogin={onLogin} onError={setError} />
        </>
      }
    >
      <p className="text-body">{copy.login.body}</p>
      <LoginConsent className="mt-3" />
      <ErrorText message={error} />
    </Dialog>
  );
}

/** M-08 再ログインのお願い（閉じられない） */
export function ReloginDialog({ onLogin }: { onLogin: () => Promise<void> }) {
  const [error, setError] = useState<string | null>(null);
  return (
    <Dialog
      title={copy.relogin.title}
      footer={
        <GoogleLoginButton label={copy.relogin.google} onLogin={onLogin} onError={setError} />
      }
    >
      <p className="text-body">{copy.relogin.body}</p>
      <p className="mt-2 text-meta text-muted">{copy.relogin.note}</p>
      <ErrorText message={error} />
    </Dialog>
  );
}
