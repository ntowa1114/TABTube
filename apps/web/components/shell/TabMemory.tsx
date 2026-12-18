'use client';

import { usePathname } from 'next/navigation';
import { useLayoutEffect, useEffect } from 'react';
import { rememberPlace, takeRestoreScroll } from '@/lib/tab-memory';

/** 画面を離れる直前の位置を覚え、タブで戻ったときに復元する */
export function TabMemory() {
  const pathname = usePathname();

  useEffect(() => {
    // どの移動も click か submit から始まるので、移動が動き出す前（capture）に記録できる
    document.addEventListener('click', rememberPlace, true);
    document.addEventListener('submit', rememberPlace, true);
    return () => {
      document.removeEventListener('click', rememberPlace, true);
      document.removeEventListener('submit', rememberPlace, true);
    };
  }, []);

  useLayoutEffect(() => {
    const scroll = takeRestoreScroll();
    if (scroll !== null) window.scrollTo(0, scroll);
  }, [pathname]);

  return null;
}
