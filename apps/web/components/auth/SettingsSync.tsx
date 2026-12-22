'use client';

import { useEffect } from 'react';
import { startSettingsSync } from '@/lib/settings-sync';
import { useAuth } from './AuthProvider';

/** ログイン中だけ、設定をアカウントと合わせる（#72） */
export function SettingsSync() {
  const auth = useAuth();
  const sub = auth.status === 'signedIn' ? auth.user.sub : null;
  useEffect(() => (sub ? startSettingsSync() : undefined), [sub]);
  return null;
}
