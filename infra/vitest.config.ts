import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['test/**/*.test.ts'],
    // CDK の synth は1回あたり数秒かかる
    testTimeout: 60_000,
  },
});
