import { toBlob } from 'html-to-image'
import { downloadBlob, exportFilename } from './download'

/** 将指定 DOM 容器完整渲染为高清 PNG 图片并触发下载 */
export async function captureElementAsPng(
  target: HTMLElement | null,
  filenamePrefix: string,
  backgroundColor?: string,
): Promise<boolean> {
  if (!target) return false
  try {
    if (document.fonts?.ready) {
      await Promise.race([document.fonts.ready, new Promise((resolve) => window.setTimeout(resolve, 1500))])
    }
  } catch {
    // 忽略字体就绪检测异常，继续截图
  }
  const width = Math.max(target.scrollWidth, target.offsetWidth)
  const height = Math.max(target.scrollHeight, target.offsetHeight)
  const pixelRatio = Math.min(window.devicePixelRatio || 2, 2)
  const resolvedBg = backgroundColor || window.getComputedStyle(target).backgroundColor || undefined
  const baseOptions = {
    width,
    height,
    pixelRatio,
    backgroundColor: resolvedBg,
    cacheBust: false,
    filter: (node: HTMLElement) => {
      if (!(node instanceof HTMLElement)) return true
      return node.dataset?.screenshotIgnore !== 'true'
    },
    style: {
      overflow: 'visible',
      maxHeight: 'none',
    },
  }
  let blob: Blob | null = null
  try {
    blob = await toBlob(target, baseOptions)
  } catch {
    blob = await toBlob(target, { ...baseOptions, skipFonts: true })
  }
  if (!blob) return false
  const safePrefix = filenamePrefix.replace(/[\\/:*?"<>|\s]+/g, '_').replace(/^_+|_+$/g, '') || '页面截图'
  downloadBlob(blob, exportFilename(safePrefix, 'png'))
  return true
}
