'use client';

import { CircleAlert, WifiOff } from 'lucide-react';
import { ErrorMessage } from '@/components/ErrorMessage';
import { Button, ButtonLink } from '@/components/ui/Button';
import { copy } from '@/lib/copy';

export default function ErrorPage({ error, reset }: { error: Error; reset: () => void }) {
  // 画面のファイルを取れなかったときは、描き直しても直らないので読み込み直す
  const chunk = error.name === 'ChunkLoadError';
  const network = chunk || !navigator.onLine;
  const Icon = network ? WifiOff : CircleAlert;
  return (
    <ErrorMessage
      mark={<Icon size={48} />}
      title={network ? copy.errors.network : copy.errors.server}
    >
      <Button variant="primary" onClick={chunk ? () => window.location.reload() : reset}>
        {copy.errors.retry}
      </Button>
      {!network && (
        <ButtonLink href="/home/" variant="secondary">
          {copy.errors.home}
        </ButtonLink>
      )}
    </ErrorMessage>
  );
}
