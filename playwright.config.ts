import { defineConfig } from '@playwright/test'
export default defineConfig({
  testDir: 'tests',
  testMatch: '**/*.spec.ts',
  workers: 1,
  use: { baseURL: 'http://127.0.0.1:16528', trace: 'retain-on-failure' },
  webServer: {
    command: process.env.CI ? 'cargo run --locked --release' : 'cargo run --locked',
    timeout: 120000,
    port: 16528,
    env: { PORT: '16528', NEXT_DESK_FILE: 'test-results/board.json' },
  },
})
