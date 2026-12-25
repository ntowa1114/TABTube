import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import appleIcon from '@/assets/brand/apple-icon.png';
import icon from '@/assets/brand/icon.svg';
import { Analytics } from '@/components/Analytics';
import { InlineScript } from '@/components/InlineScript';
import { Providers } from '@/components/Providers';
import { AppShell } from '@/components/shell/AppShell';
import { THEME_SCRIPT } from '@/lib/theme-script';
import './globals.css';

export const metadata: Metadata = {
  title: { default: 'TABTube', template: '%s | TABTube' },
  description: 'ギター・ベースの TAB 譜動画を探して練習する',
  // 画像は assets/brand にまとめている（assets/brand/README.md）
  icons: {
    icon: { url: icon.src, type: 'image/svg+xml' },
    apple: { url: appleIcon.src, sizes: '180x180' },
  },
};

export const viewport: Viewport = { viewportFit: 'cover' };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="ja" suppressHydrationWarning>
      <head>
        <InlineScript html={THEME_SCRIPT} />
      </head>
      <body className="min-h-dvh text-body">
        <Providers>
          <AppShell>{children}</AppShell>
        </Providers>
        <Analytics />
      </body>
    </html>
  );
}
