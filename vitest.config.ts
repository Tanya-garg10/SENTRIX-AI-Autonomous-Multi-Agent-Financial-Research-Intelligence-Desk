import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['src/**/*.test.{ts,tsx}', 'server/**/*.test.ts'],
    // Run files sequentially: the jsdom component suite is heavy and
    // parallel workers can time out on constrained machines.
    fileParallelism: false,
  },
});
