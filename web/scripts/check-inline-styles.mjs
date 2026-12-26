import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'

const viewsDir = path.resolve(process.cwd(), 'src/components/views')
const limits = {
  'RegionView.tsx': 1,
  'OpsView.tsx': 0,
}

const files = readdirSync(viewsDir)
  .filter((name) => name.endsWith('.tsx'))
  .sort()

let failed = false
console.log('[inline-style-audit] src/components/views/')
for (const file of files) {
  const content = readFileSync(path.join(viewsDir, file), 'utf8')
  const matches = content.match(/style=\{\{/g) ?? []
  const count = matches.length
  const limit = file in limits ? limits[file] : null
  const status =
    limit === null ? '' : count <= limit ? ` (limit <= ${limit} OK)` : ` (EXCEEDS limit ${limit})`
  console.log(`  ${file}: ${count}${status}`)
  if (limit !== null && count > limit) {
    failed = true
  }
}

if (failed) {
  process.exitCode = 1
}
