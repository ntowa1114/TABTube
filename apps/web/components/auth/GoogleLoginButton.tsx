'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/Button';
import { copy } from '@/lib/copy';
import { GoogleIcon } from './GoogleIcon';

interface Props {
  label?: string;
  onLogin: () => Promise<void>;
  onError: (message: string | null) => void;
}

/** 押したら Google へ移動するので、成功したときは処理中の表示のままにする */
export function GoogleLoginButton({ label = copy.login.google, onLogin, onError }: Props) {
  const [loading, setLoading] = useState(false);
  return (
    <Button
      variant="primary"
      className="h-11"
      loading={loading}
      onClick={async () => {
        setLoading(true);
        onError(null);
        try {
          await onLogin();
        } catch {
          onError(copy.login.failed);
          setLoading(false);
        }
      }}
    >
      <GoogleIcon />
      {label}
    </Button>
  );
}
