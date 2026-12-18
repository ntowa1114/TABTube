'use client';

/**
 * 描画の前に動かす固定のスクリプト。利用者の入力は渡さないこと。
 * 画面の遷移で作り直されたときに React が警告しないよう、ブラウザ側では type を変える
 * （Next.js のガイド preventing-flash-before-hydration の書き方）。
 */
export function InlineScript({ html }: { html: string }) {
  return (
    <script
      type={typeof window === 'undefined' ? 'text/javascript' : 'text/plain'}
      suppressHydrationWarning
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}
