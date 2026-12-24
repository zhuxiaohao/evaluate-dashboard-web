// 验收补充探针：数据口径深挖（地址由环境变量提供，不再硬编码内网 IP，issues/125 Q-02）
const BASE = process.env.DASHBOARD_PROBE_BASE || 'http://127.0.0.1:5173/api/system/organ/statistics'
const DIRECT = process.env.DASHBOARD_PROBE_DIRECT || 'http://127.0.0.1:8080/system/organ/statistics'

async function get(path, params = {}, base = BASE) {
  const u = new URL(`${base}/${path}`)
  for (const [k, v] of Object.entries(params))
    if (v !== undefined && v !== null && v !== '') u.searchParams.set(k, String(v))
  try {
    const res = await fetch(u, { signal: AbortSignal.timeout(30000) })
    const text = await res.text()
    let j = null
    try {
      j = JSON.parse(text)
    } catch {
      return { __http: res.status, __raw: text.slice(0, 200) }
    }
    return {
      __http: res.status,
      __code: j.code,
      __msg: j.msg,
      ...(j && 'data' in j ? { __data: j.data } : { __data: j }),
    }
  } catch (e) {
    return { __http: 'ERR', __error: String(e.message || e) }
  }
}
const asRows = (v) =>
  Array.isArray(v) ? v : Array.isArray(v?.rows) ? v.rows : Array.isArray(v?.data) ? v.data : []

console.log('=== A. 模块趋势 20 个周期的计数分布 ===')
const trend = asRows((await get('trend/open', { timeUnit: 'DAY' })).__data)
const keys = [
  'statPeriod',
  'loginCount',
  'activeTeachers',
  'zhjxCount',
  'tysgRecordCount',
  'jncPageCount',
  'gcjlCount',
  'aiUseCount',
]
for (const r of trend) console.log('  ' + keys.map((k) => `${k}=${r[k] ?? '-'}`).join(' '))
const nonZero = trend.filter((r) =>
  ['zhjxCount', 'tysgRecordCount', 'jncPageCount', 'gcjlCount'].some((k) => Number(r[k]) > 0),
)
console.log(`  >>> 有模块数据的周期: ${nonZero.length}/${trend.length}`)

console.log('\n=== B. 全局智慧教学明细（字段 + 前 3 行）===')
const zhjx = asRows((await get('zhjx/open', { timeUnit: 'DAY' })).__data)
console.log('  字段:', Object.keys(zhjx[0] ?? {}).join(', '))
zhjx.slice(0, 3).forEach((r) => console.log('  ' + JSON.stringify(r)))

console.log('\n=== C. 园所矩阵 organId 与 zhjx 明细 organId 筛选验证 ===')
const mx = await get('organMatrix/open', { timeUnit: 'DAY', pageNum: 1, pageSize: 20, sortBy: 'activeDesc' })
const rows = asRows(mx.__data)
console.log(`  矩阵 total=${mx.__data?.total} rows=${rows.length}`)
const ids = rows.map((r) => r.organId).filter((v) => v != null)
console.log('  organId 列表:', ids.join(', '))
let hit = 0
for (const id of ids) {
  const r = asRows((await get('zhjx/open', { timeUnit: 'DAY', organId: id })).__data)
  if (r.length) {
    hit++
    console.log(`  organId=${id} -> ${r.length} 行 (${rows.find((x) => x.organId === id)?.organName ?? ''})`)
  }
}
console.log(`  >>> 20 个园所中有智慧教学明细的: ${hit}`)
console.log(`  >>> 说明: 全局明细 ${zhjx.length} 行，筛选命中 ${hit} 个园所`)

console.log('\n=== D. 班级占位明细（jnc / gcjl）===')
for (const key of ['jnc', 'gcjl']) {
  const list = asRows((await get(`${key}/open`, { timeUnit: 'DAY' })).__data)
  const bad = list.filter((r) => /^班级#\d+/.test(String(r.className ?? '')))
  console.log(`  ${key}: ${list.length} 行，占位 ${bad.length} 行`)
  bad.forEach((r) => console.log('    ' + JSON.stringify(r)))
}

console.log('\n=== E. 业务员汇总 ===')
const sp = asRows((await get('salespersonSummary/open', { timeUnit: 'DAY' })).__data)
sp.forEach((r) => console.log('  ' + JSON.stringify(r)))

console.log('\n=== F. 直连后端对照（绕过 Vite 代理）===')
for (const [name, path, params] of [
  ['salespersonSummary', 'salespersonSummary/open', { timeUnit: 'DAY' }],
  ['funnel', 'funnel/open', { timeUnit: 'DAY' }],
  ['trend', 'trend/open', { timeUnit: 'DAY' }],
  ['organMatrix', 'organMatrix/open', { timeUnit: 'DAY', pageNum: 1, pageSize: 20 }],
]) {
  const viaProxy = await get(path, params)
  const direct = await get(path, params, DIRECT)
  const pRows = asRows(viaProxy.__data).length
  const dRows = asRows(direct.__data).length
  console.log(
    `  ${name.padEnd(20)} proxy=${viaProxy.__http}/${viaProxy.__code} rows=${pRows} | direct=${direct.__http}/${direct.__code} rows=${dRows} ${direct.__error ?? ''}`,
  )
}
