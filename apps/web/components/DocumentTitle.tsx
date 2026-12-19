'use client';

import { useEffect } from 'react';
import { copy } from '@/lib/copy';

/** 読み込んだデータでタブ名を決める。Next.js が画面の移動後に既定の名前へ書き換えるので、その都度戻す */
export function DocumentTitle({ name }: { name: string }) {
  useEffect(() => {
    const title = `${name} | ${copy.appName}`;
    const apply = () => {
      if (document.title !== title) document.title = title;
    };
    apply();
    const observer = new MutationObserver(apply);
    observer.observe(document.head, { childList: true, subtree: true, characterData: true });
    return () => observer.disconnect();
  }, [name]);
  return null;
}
