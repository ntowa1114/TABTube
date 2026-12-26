import type { MetadataRoute } from 'next';
import { SITE_URL } from '@/lib/site';

export const dynamic = 'force-static';

/** 検索結果に出すページ。noindex のページと、URL の ?以降で中身が決まるページ（プレイヤーなど）は載せない */
const PATHS = ['/', '/home/', '/search/', '/terms/', '/privacy/'];

export default function sitemap(): MetadataRoute.Sitemap {
  return PATHS.map((path) => ({ url: `${SITE_URL}${path}` }));
}
