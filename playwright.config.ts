import { defineConfig } from '@playwright/test'
export default defineConfig({
  testDir: 'tests',
  testMatch: '**/*.spec.ts',
  workers: 1,
  use: { baseURL: 'http://127.0.0.1:16528', trace: 'retain-on-failure' },
  webServer: {
    command:
      'node scripts/package-plugins.mjs e2e && cargo run --locked' +
      (process.env.CI ? ' --release' : ''),
    timeout: 120000,
    port: 16528,
    env: {
      NEXT_DESK_PLUGINS: 'target/e2e/plugins',
      PORT: '16528',
      NEXT_DESK_FILE: 'test-results/board.json',
    },
  },
})
