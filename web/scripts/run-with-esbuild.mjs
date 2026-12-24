// 统一 Vite(esbuild 0.25) 与 Vitest(esbuild 0.21) 的二进制路径，避免 Windows 下 esbuild 版本冲突/路径被拦（issues/125 Q-02）
import { spawnSync } from 'node:child_process'
import { copyFileSync, existsSync, readFileSync, realpathSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('..', import.meta.url))
const [tool, ...args] = process.argv.slice(2)
if (!tool || !['vite', 'vitest'].includes(tool)) {
  console.error('用法：node scripts/run-with-esbuild.mjs <vite|vitest> [args...]')
  process.exit(1)
}

if (process.platform === 'win32') {
  const isVitest = tool === 'vitest'
  const pkgDir = join(
    root,
    'node_modules',
    ...(isVitest ? ['vitest', 'node_modules', 'esbuild'] : ['esbuild']),
  )
  const version = JSON.parse(readFileSync(join(pkgDir, 'package.json'), 'utf8')).version
  const src = join(
    root,
    'node_modules',
    ...(isVitest ? ['vitest', 'node_modules', '@esbuild'] : ['@esbuild']),
    'win32-x64',
    'esbuild.exe',
  )
  // 用真实长路径而非 8.3 短路径，避免 esbuild 启动器校验失败
  const tempRoot = realpathSync(tmpdir())
  const dest = join(tempRoot, `evaluate-dashboard-esbuild-${version}.exe`)
  if (existsSync(src)) {
    if (!existsSync(dest)) copyFileSync(src, dest)
    process.env.ESBUILD_BINARY_PATH = dest
  }
}

const entry = join(root, 'node_modules', tool, tool === 'vitest' ? 'vitest.mjs' : 'bin/vite.js')
const result = spawnSync(process.execPath, [entry, ...args], {
  cwd: root,
  stdio: 'inherit',
  env: process.env,
})
process.exit(result.status ?? 1)
