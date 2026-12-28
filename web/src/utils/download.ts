/** 浏览器端文件下载工具：统一 Blob 下载与带 UTF-8 BOM 的 CSV 导出（issues/125 F-01） */

function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = filename
  anchor.style.display = 'none'
  document.body.appendChild(anchor)
  anchor.click()
  document.body.removeChild(anchor)
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

/** 下载后端返回的 Excel/文件流 */
export function downloadBlob(blob: Blob, filename: string): void {
  triggerDownload(blob, filename)
}

function escapeCsvCell(value: unknown): string {
  if (value === null || value === undefined) return ''
  const raw = String(value)
  const safe = typeof value === 'string' && /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw
  if (/[",\r\n]/.test(safe)) return `"${safe.replace(/"/g, '""')}"`
  return safe
}

/** 导出轻量 CSV（UTF-8 BOM 防 Excel 中文乱码） */
export function downloadCsv<T>(
  rows: T[],
  columns: Array<{ title: string; render: (row: T) => unknown }>,
  filename: string,
): void {
  const lines = [
    columns.map((c) => escapeCsvCell(c.title)).join(','),
    ...rows.map((row) => columns.map((c) => escapeCsvCell(c.render(row))).join(',')),
  ]
  const blob = new Blob([`\uFEFF${lines.join('\r\n')}`], { type: 'text/csv;charset=utf-8' })
  triggerDownload(blob, filename)
}

/** 生成带本地时间戳的导出文件名 */
export function exportFilename(prefix: string, ext: 'xlsx' | 'csv' | 'png'): string {
  const now = new Date()
  const pad = (n: number) => String(n).padStart(2, '0')
  const stamp = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`
  return `${prefix}-${stamp}.${ext}`
}
