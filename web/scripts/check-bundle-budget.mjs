import { readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'

const assetsDir = join(process.cwd(), 'dist/assets')
const files = readdirSync(assetsDir)

const BUDGETS_KB = {
  'index-': 180,
  'react-core-': 200,
  'utils-vendor-': 120,
  'antd-icons-': 260,
}

let failed = false
for (const file of files) {
  if (!file.endsWith('.js')) continue
  const sizeKb = +(statSync(join(assetsDir, file)).size / 1024).toFixed(1)
  const hasBr = files.includes(`${file}.br`)
  const hasGz = files.includes(`${file}.gz`)
  if (sizeKb >= 1 && (!hasBr || !hasGz)) {
    console.error(`[BUDGET FAIL] ${file} 缺少 .gz 或 .br 预压缩文件`)
    failed = true
  }
  for (const [prefix, limit] of Object.entries(BUDGETS_KB)) {
    if (file.startsWith(prefix) && sizeKb > limit) {
      console.error(`[BUDGET FAIL] ${file} = ${sizeKb}KB > 上限 ${limit}KB`)
      failed = true
    }
  }
}
if (failed) process.exit(1)
console.log('[BUDGET PASS] 所有 JS chunk 体积与 .gz/.br 预压缩产物均符合预算。')
