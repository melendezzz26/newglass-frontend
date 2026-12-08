import { defineConfig } from '@playwright/test'
import process from 'node:process'
import path from 'node:path'
import { PAGES_BASE } from './config/staging.js'

export default defineConfig({
  testDir: './tests/e2e',
  testMatch: '**/published-distributed-v2.pw.js',
  forbidOnly: true,
  workers: 1,
  retries: 0,
  timeout: 150_000,
  reporter: [['list'], ['json', { outputFile: 'test-results/distributed-v2/results.json' }]],
  outputDir: 'test-results/distributed-v2/test-output',
  use: {
    baseURL: `http://127.0.0.1:5173${PAGES_BASE}`,
    channel: process.env.PLAYWRIGHT_CHANNEL || 'chromium',
    ignoreHTTPSErrors: true, // The upstream certificate belongs to this disposable test.
    actionTimeout: 12_000,
    navigationTimeout: 20_000,
    launchOptions: { args: ['--host-resolver-rules=MAP api.newglass.test 127.0.0.1'] },
    serviceWorkers: 'block',
  },
  webServer: [{
    command: 'python -m tests.e2e_server',
    cwd: process.env.NEWGLASS_E2E_BACKEND_DIR || path.resolve('../backend'),
    url: 'http://127.0.0.1:8017/health/ready',
    env: { NEWGLASS_E2E_ISOLATED_DISTRIBUTED: '1', NEWGLASS_REQUIRE_POSTGRES: '1' },
    reuseExistingServer: false,
    gracefulShutdown: { signal: 'SIGTERM', timeout: 24_000 },
    timeout: 120_000,
  }, {
    command: 'node tests/e2e/publishedHttpsProxy.js',
    url: 'https://127.0.0.1:8443/health/live',
    ignoreHTTPSErrors: true,
    reuseExistingServer: false,
    timeout: 120_000,
  }, {
    command: 'npm run preview -- --mode staging --host 127.0.0.1 --port 5173 --strictPort',
    url: `http://127.0.0.1:5173${PAGES_BASE}`,
    reuseExistingServer: false,
  }],
})
