import type { Metadata } from 'next';
import { LoginGate } from '@/components/auth/LoginGate';
import { PagePlaceholder } from '@/components/PagePlaceholder';
import { LegalLinks } from '@/components/shell/LegalLinks';
import { ButtonLink } from '@/components/ui/Button';
import { copy } from '@/lib/copy';

export const metadata: Metadata = { title: copy.nav.me };

export default function MePage() {
  return (
    <>
      <LoginGate>
        <PagePlaceholder title={copy.nav.me} />
        <ButtonLink href="/me/settings/" variant="secondary" className="mt-4">
          {copy.titles.settings}
        </ButtonLink>
      </LoginGate>
      {/* PC はサイドバーの下にある。スマホはここから辿る */}
      <LegalLinks className="mt-8 flex-wrap gap-x-4 border-t border-border pt-4 lg:hidden" />
    </>
  );
}
