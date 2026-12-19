import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import { loadEnv } from 'vite';
import { defineConfig } from 'vitest/config';

// 公開値（Cognito の ID など）は Web と同じものを使う
const envDir = fileURLToPath(new URL('../web', import.meta.url));

export default defineConfig(({ command, mode }) => {
  const origin = loadEnv(mode, envDir, '').TABTUBE_DEV_ORIGIN;
  return {
    // 置くパスは推測しにくい文字列にして、環境変数で渡す（公開リポジトリには書かない）
    base: command === 'build' ? `/${process.env.TABTUBE_ADMIN_PATH || 'admin'}/` : '/',
    envDir,
    envPrefix: 'NEXT_PUBLIC_',
    plugins: [react()],
    server: {
      // ログインは Web のものを使う。localhost:3000 でログインしてから、Web の代わりに起動する
      port: 3000,
      strictPort: true,
      proxy: origin ? { '/api': { target: origin, changeOrigin: true } } : undefined,
    },
    test: {
      environment: 'jsdom',
      include: ['test/**/*.test.tsx'],
      setupFiles: ['test/setup.ts'],
      restoreMocks: true,
    },
  };
});
