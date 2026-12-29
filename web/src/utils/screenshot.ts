import { downloadBlob, exportFilename } from './download'

/** 缓存动态加载的 html-to-image 模块，避免首屏解析和重复导入 */
let htmlToImagePromise: Promise<typeof import('html-to-image')> | null = null
function loadHtmlToImage() {
  if (!htmlToImagePromise) {
    htmlToImagePromise = import('html-to-image').catch((err) => {
      htmlToImagePromise = null
      throw err
    })
  }
  return htmlToImagePromise
}

/** 将指定 DOM 容器完整渲染为高清 PNG 图片并触发下载 */
export async function captureElementAsPng(
  target: HTMLElement | null,
  filenamePrefix: string,
  backgroundColor?: string,
): Promise<boolean> {
  if (!target) return false
  let fontTimerId: number | undefined
  try {
    if (document.fonts?.ready) {
      await Promise.race([
        document.fonts.ready,
        new Promise((resolve) => {
          fontTimerId = window.setTimeout(resolve, 1500)
        }),
      ])
    }
  } catch {
    // 忽略字体就绪检测异常，继续截图
  } finally {
    if (fontTimerId !== undefined) window.clearTimeout(fontTimerId)
  }
  const width = Math.max(target.scrollWidth, target.offsetWidth)
  const height = Math.max(target.scrollHeight, target.offsetHeight)
  if (width <= 0 || height <= 0) return false
  const MAX_DIM = 14000
  const MAX_PIXELS = 64_000_000
  let pixelRatio = Math.min(window.devicePixelRatio || 2, 2)
  if (width * pixelRatio > MAX_DIM || height * pixelRatio > MAX_DIM) {
    pixelRatio = Math.min(pixelRatio, MAX_DIM / Math.max(width, height))
  }
  if (width * height * pixelRatio * pixelRatio > MAX_PIXELS) {
    pixelRatio = Math.min(pixelRatio, Math.sqrt(MAX_PIXELS / (width * height)))
  }
  pixelRatio = Math.max(0.5, Number(pixelRatio.toFixed(2)))
  const resolvedBg = backgroundColor || window.getComputedStyle(target).backgroundColor || undefined
  const baseOptions = {
    width,
    height,
    pixelRatio,
    backgroundColor: resolvedBg,
    cacheBust: false,
    filter: (node: HTMLElement) => {
      if (!(node instanceof HTMLElement)) return true
      if (node.dataset?.screenshotIgnore === 'true') return false
      if (node.classList?.contains('ant-message') || node.classList?.contains('ant-tooltip')) {
        return false
      }
      return true
    },
    style: {
      overflow: 'visible',
      maxHeight: 'none',
    },
  }
  const { toBlob } = await loadHtmlToImage()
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
