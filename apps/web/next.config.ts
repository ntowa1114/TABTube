import type { NextConfig } from 'next';

/**
 * S3 ＋ CloudFront で配信する静的書き出し（docs/adr/0003-static-export.md）。
 * /home → /home/index.html。動的な値はパスではなくクエリ文字列で受け取る。
 */
const nextConfig: NextConfig = {
  output: 'export',
  trailingSlash: true,
  images: { unoptimized: true },
  transpilePackages: ['@tabtube/shared'],
  poweredByHeader: false,
};

export default nextConfig;
