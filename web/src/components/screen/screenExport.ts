import { message } from 'antd'
import { SCREEN, hexToRgba } from '../../constants/theme'

/** 导出大屏高清快照（合并 DOM 面板/KPI/榜单文本与 ECharts 画布） */
export function exportScreenSnapshot(stage: HTMLElement | null, filterSummary: string): void {
  if (!stage) return
  const canvases = Array.from(stage.querySelectorAll('canvas'))
  if (canvases.length === 0) {
    message.warning('当前大屏图表尚未渲染完成')
    return
  }
  const stageRect = stage.getBoundingClientRect()
  const scaleX = stage.offsetWidth > 0 ? stage.offsetWidth / stageRect.width : 1
  const scaleY = stage.offsetHeight > 0 ? stage.offsetHeight / stageRect.height : 1
  const out = document.createElement('canvas')
  out.width = stage.offsetWidth || 1920
  out.height = stage.offsetHeight || 1080
  const ctx = out.getContext('2d')
  if (!ctx) return
  ctx.fillStyle = SCREEN.canvas
  ctx.fillRect(0, 0, out.width, out.height)
  ctx.fillStyle = SCREEN.text
  ctx.font = 'bold 26px sans-serif'
  ctx.fillText('智慧教育运营数据中心 · 态势大屏快照', 36, 48)
  ctx.fillStyle = SCREEN.textMuted
  ctx.font = '14px sans-serif'
  ctx.fillText(
    `导出时间：${new Date().toLocaleString('zh-CN', { hour12: false })}  |  ${filterSummary}`,
    36,
    74,
  )
  for (const panelEl of Array.from(stage.querySelectorAll('.screen-panel'))) {
    const pRect = panelEl.getBoundingClientRect()
    if (pRect.width <= 0 || pRect.height <= 0) continue
    const px = (pRect.left - stageRect.left) * scaleX
    const py = (pRect.top - stageRect.top) * scaleY
    const pw = pRect.width * scaleX
    const ph = pRect.height * scaleY
    ctx.fillStyle = hexToRgba(SCREEN.panel, 0.72)
    ctx.fillRect(px, py, pw, ph)
    ctx.strokeStyle = SCREEN.line
    ctx.lineWidth = 1
    ctx.strokeRect(px, py, pw, ph)
    const titleEl = panelEl.querySelector('.screen-panel__head h2')
    const metaEl = panelEl.querySelector('.screen-panel__head span')
    if (titleEl?.textContent) {
      ctx.fillStyle = SCREEN.text
      ctx.font = 'bold 14px sans-serif'
      ctx.fillText(titleEl.textContent, px + 14, py + 24)
    }
    if (metaEl?.textContent) {
      ctx.fillStyle = SCREEN.textMuted
      ctx.font = '11px sans-serif'
      ctx.fillText(metaEl.textContent, px + 14, py + 42)
    }
  }
  for (const kpiEl of Array.from(stage.querySelectorAll('.screen-kpi'))) {
    const kRect = kpiEl.getBoundingClientRect()
    if (kRect.width <= 0 || kRect.height <= 0) continue
    const kx = (kRect.left - stageRect.left) * scaleX
    const ky = (kRect.top - stageRect.top) * scaleY
    const kw = kRect.width * scaleX
    const kh = kRect.height * scaleY
    ctx.fillStyle = hexToRgba(SCREEN.panel, 0.85)
    ctx.fillRect(kx, ky, kw, kh)
    ctx.strokeStyle = SCREEN.line
    ctx.strokeRect(kx, ky, kw, kh)
    const label = kpiEl.querySelector('.screen-kpi__label')?.textContent || ''
    const val = kpiEl.querySelector('.screen-kpi__value')?.textContent || ''
    const sub = kpiEl.querySelector('.screen-kpi__sub')?.textContent || ''
    ctx.fillStyle = SCREEN.textMuted
    ctx.font = '12px sans-serif'
    ctx.fillText(label, kx + 14, ky + 24)
    ctx.fillStyle = SCREEN.text
    ctx.font = 'bold 24px sans-serif'
    ctx.fillText(val, kx + 14, ky + 56)
    ctx.fillStyle = SCREEN.textMuted
    ctx.font = '11px sans-serif'
    ctx.fillText(sub, kx + 14, ky + 78)
  }
  for (const rankEl of Array.from(stage.querySelectorAll('.screen-rank-item')).slice(0, 8)) {
    const rRect = rankEl.getBoundingClientRect()
    if (rRect.width <= 0 || rRect.height <= 0) continue
    const rx = (rRect.left - stageRect.left) * scaleX
    const ry = (rRect.top - stageRect.top) * scaleY
    const nameText = rankEl.querySelector('.screen-rank-item__name')?.textContent || ''
    const idxText = rankEl.querySelector('.screen-rank-item__idx')?.textContent || ''
    ctx.fillStyle = SCREEN.text
    ctx.font = '12px sans-serif'
    ctx.fillText(`${idxText} ${nameText}`.slice(0, 32), rx + 6, ry + 18)
  }
  for (const cv of canvases) {
    const rect = cv.getBoundingClientRect()
    if (rect.width <= 0 || rect.height <= 0) continue
    const x = (rect.left - stageRect.left) * scaleX
    const y = (rect.top - stageRect.top) * scaleY
    const w = rect.width * scaleX
    const h = rect.height * scaleY
    try {
      ctx.drawImage(cv, x, y, w, h)
    } catch {
      // 忽略未就绪画布
    }
  }
  const now = new Date()
  const dateStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
  const link = document.createElement('a')
  link.download = `智慧教育运营态势大屏_${dateStr}.png`
  link.href = out.toDataURL('image/png')
  document.body.appendChild(link)
  link.click()
  link.remove()
  message.success('已导出大屏高清截图')
}
