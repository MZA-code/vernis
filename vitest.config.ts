import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    // Render tests mostly wait for Chromium: a few at once per file, without filling the machine.
    maxConcurrency: 4,
    include: ['tests/**/*.test.ts'],
    environment: 'node',
  },
});
