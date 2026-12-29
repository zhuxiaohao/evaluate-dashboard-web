import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  test: {
    environment: 'jsdom',
    css: { include: [/\?raw/] },
    setupFiles: ['src/test/setup.ts'],
    include: ['src/**/*.test.{ts,tsx}', 'tracker/**/*.test.mjs'],
    // 覆盖率默认关闭；安装 @vitest/coverage-v8 后可用 npm test -- --coverage 开启（issues/125 Q-01）
    coverage: {
      provider: 'v8',
      enabled: false,
      include: ['src/**/*.{ts,tsx}', 'tracker/*.js'],
      exclude: ['src/**/*.test.{ts,tsx}', 'src/test/**'],
      thresholds: {
        lines: 40,
        functions: 35,
        branches: 30,
      },
    },
  },
})
