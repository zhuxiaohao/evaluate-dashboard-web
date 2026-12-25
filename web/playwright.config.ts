import { defineConfig, devices } from '@playwright/test'

const isCI = !!process.env.CI
const e2ePort = Number(process.env.E2E_PORT ?? 4173)
const e2eBaseUrl = `http://127.0.0.1:${e2ePort}`

export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  forbidOnly: isCI,
  retries: isCI ? 2 : 0,
  // 本地与 CI 统一 2 worker：7 档视口遍历 7 个视图时避免与后端联调争抢 CPU 导致 30s 超时
  workers: 2,
  timeout: 30_000,
  expect: {
    timeout: 8_000,
  },
  reporter: isCI
    ? [['github'], ['html', { open: 'never', outputFolder: 'playwright-report' }]]
    : [['list'], ['html', { open: 'never', outputFolder: 'playwright-report' }]],
  use: {
    baseURL: e2eBaseUrl,
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
    video: 'retain-on-failure',
    locale: 'zh-CN',
    timezoneId: 'Asia/Shanghai',
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
  ],
  webServer: {
    command: `npm run preview -- --host 127.0.0.1 --port ${e2ePort} --strictPort`,
    url: e2eBaseUrl,
    reuseExistingServer: !isCI,
    timeout: 60_000,
  },
})
