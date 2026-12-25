import type { Metadata } from 'next';
import { Suspense } from 'react';
import { LoginGate } from '@/components/auth/LoginGate';
import { LegalLinks } from '@/components/shell/LegalLinks';
import { copy } from '@/lib/copy';
import { Me } from './Me';

export const metadata: Metadata = { title: copy.nav.me, robots: { index: false } };

export default function MePage() {
  return (
    <>
      <LoginGate>
        <Suspense>
          <Me />
        </Suspense>
      </LoginGate>
      {/* PC はサイドバーの下にある。スマホはここから辿る */}
      <LegalLinks className="mt-8 flex-wrap gap-x-4 border-t border-border pt-4 lg:hidden" />
    </>
  );
}
