'use client';

import { Moon, Sun } from 'lucide-react';
import { copy } from '@/lib/copy';
import { themeSetting } from '@/lib/theme';
import { headerIcon } from './header-icon';

/** ライトとダークの切り替え。「端末に合わせる」には設定の画面で戻す */
export function ThemeToggle() {
  return (
    <button
      type="button"
      aria-label={copy.header.theme}
      title={copy.header.theme}
      // 今の見た目は <html data-theme> が持つ（「端末に合わせる」のときも正しい）
      onClick={() =>
        themeSetting.set(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark')
      }
      className={headerIcon}
    >
      <Moon size={18} aria-hidden className="dark:hidden" />
      <Sun size={18} aria-hidden className="hidden dark:block" />
    </button>
  );
}
