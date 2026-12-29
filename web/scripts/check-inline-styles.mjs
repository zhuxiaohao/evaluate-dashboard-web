import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const scriptDir = path.dirname(fileURLToPath(import.meta.url))
const componentsDir = path.resolve(scriptDir, '../src/components')
const viewsDir = path.resolve(componentsDir, 'views')
const limits = {
  'RegionView.tsx': 1,
  'OpsView.tsx': 0,
}

const dynamicOnlyPatterns = [/^\{\s*['"]--[a-zA-Z0-9-]+['"]\s*:/, /^\{\s*background\s*:\s*part\.color\s*\}$/]

function countInlineStyles(content) {
  let total = 0
  let staticCount = 0
  const re = /style=\{\{([\s\S]*?)\}\}/g
  let match = re.exec(content)
  while (match) {
    total += 1
    const inner = `{${match[1].trim()}}`
    const isDynamicOnly = dynamicOnlyPatterns.some((pat) => pat.test(inner))
    if (!isDynamicOnly) staticCount += 1
    match = re.exec(content)
  }
  return { total, staticCount }
}

const files = readdirSync(viewsDir)
  .filter((name) => name.endsWith('.tsx'))
  .sort()

let failed = false
console.log('[inline-style-audit] src/components/views/')
for (const file of files) {
  const content = readFileSync(path.join(viewsDir, file), 'utf8')
  const { total, staticCount } = countInlineStyles(content)
  const limit = file in limits ? limits[file] : null
  const status =
    limit === null ? '' : total <= limit ? ` (limit <= ${limit} OK)` : ` (EXCEEDS limit ${limit})`
  console.log(`  ${file}: ${total} (static: ${staticCount})${status}`)
  if (limit !== null && total > limit) {
    failed = true
  }
}

if (failed) {
  process.exitCode = 1
}
