'use client';

import { Button, ButtonLink } from '@/components/ui/Button';
import { copy } from '@/lib/copy';

export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <div className="flex flex-col items-start gap-4">
      <h1 className="text-title font-bold">{copy.errors.server}</h1>
      <div className="flex gap-2">
        <Button variant="primary" onClick={reset}>
          {copy.errors.retry}
        </Button>
        <ButtonLink href="/home/" variant="secondary">
          {copy.errors.home}
        </ButtonLink>
      </div>
    </div>
  );
}
