import type { Metadata } from 'next';
import { LoginGate } from '@/components/auth/LoginGate';
import { copy } from '@/lib/copy';
import { Settings } from './Settings';

export const metadata: Metadata = { title: copy.titles.settings };

export default function SettingsPage() {
  return (
    <LoginGate>
      <Settings />
    </LoginGate>
  );
}
