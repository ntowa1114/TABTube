import type { Metadata } from 'next';
import { copy } from '@/lib/copy';
import { Settings } from './Settings';

export const metadata: Metadata = { title: copy.titles.settings, robots: { index: false } };

export default function SettingsPage() {
  // 表示と再生の設定はゲストでも使える。アカウントのカードだけログインを求める（#72）
  return <Settings />;
}
