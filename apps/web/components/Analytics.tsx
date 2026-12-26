'use client';

import { usePathname } from 'next/navigation';
import { useEffect } from 'react';
import { SITE_HOST } from '@/lib/site';

/** サイトの番号。公開ページに載る値なので、秘密ではない */
const TOKEN = '07fcab34ab1341e2a83021aa98a2b440';

/**
 * Cloudflare Web Analytics（90 の L-03）。Cookie を使わず、ページの URL の ? より後ろは送られない。
 * 本番のドメインだけで読み込む（CSP でも本番だけ許可している）。
 * ログインから戻る画面は一時的なコードが URL に付くので、抜けてから読み込む。
 * 読み込んだあとの画面の移動は、スクリプトが自分で数える
 */
export function Analytics() {
  const callback = usePathname().startsWith('/auth/');
  useEffect(() => {
    if (location.hostname !== SITE_HOST || callback) return;
    if (document.querySelector('script[data-cf-beacon]')) return;
    const script = document.createElement('script');
    script.type = 'module';
    script.src = 'https://static.cloudflareinsights.com/beacon.min.js';
    script.dataset.cfBeacon = JSON.stringify({ token: TOKEN });
    document.body.append(script);
  }, [callback]);
  return null;
}
