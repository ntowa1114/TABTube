import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vitest/config';

// Next と同じく、画像の import を { src, width, height } にする（next/image が大きさを読むため）
const staticImages: Plugin = {
  name: 'static-images',
  enforce: 'pre',
  load(id) {
    if (!/\.(png|jpe?g|webp|svg)$/.test(id)) return null;
    return `export default { src: ${JSON.stringify(id)}, width: 1, height: 1 };`;
  },
};

export default defineConfig({
  plugins: [staticImages, react()],
  resolve: { alias: { '@': fileURLToPath(new URL('.', import.meta.url)) } },
  test: {
    environment: 'jsdom',
    environmentOptions: { jsdom: { url: 'http://localhost:3000/' } },
    include: ['test/**/*.test.{ts,tsx}'],
    setupFiles: ['test/setup.ts'],
    restoreMocks: true,
  },
});
