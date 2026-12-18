import type { NextConfig } from 'next';
import { PHASE_DEVELOPMENT_SERVER } from 'next/constants';

const base: NextConfig = {
  images: { unoptimized: true },
  transpilePackages: ['@tabtube/shared'],
  poweredByHeader: false,
};

/**
 * S3 ＋ CloudFront で配信する静的書き出し（docs/adr/0003-static-export.md）。
 * /home → /home/index.html。動的な値はパスではなくクエリ文字列で受け取る。
 *
 * `next dev` のときだけ書き出しをやめ、/api と /catalog を dev 環境へ転送する。
 * ブラウザからは本番と同じ「同じドメイン」に見えるので、CORS や向き先の分岐がいらない。
 */
export default function config(phase: string): NextConfig {
  if (phase !== PHASE_DEVELOPMENT_SERVER) {
    return { ...base, output: 'export', trailingSlash: true };
  }
  const origin = process.env.TABTUBE_DEV_ORIGIN;
  return {
    ...base,
    trailingSlash: true,
    // /api/v1/me → /api/v1/me/ に飛ばされると API に届かない
    skipTrailingSlashRedirect: true,
    rewrites: async () =>
      origin
        ? ['/api/:path*', '/catalog/:path*'].map((source) => ({
            source,
            destination: `${origin}${source}`,
          }))
        : [],
  };
}
