import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['**/*.{test,spec}.ts'],
    exclude: ['**/node_modules/**', '**/dist/**', '**/build/**'],
    globals: true,
    environment: 'node',
    pool: 'threads',
    poolOptions: {
      threads: {
        maxWorkers: 1,
      },
    },
  },
});