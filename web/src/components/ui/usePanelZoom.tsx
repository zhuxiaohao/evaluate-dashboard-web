import { useCallback, useEffect, useRef, useState, type ReactNode, type Ref } from 'react'
import { Button, Modal } from 'antd'
import { FullscreenOutlined } from '@ant-design/icons'

/** 放大弹窗统一宽度：图表卡与内容三卡共用同一尺寸，避免同类交互出现两种弹窗 */
export const PANEL_ZOOM_WIDTH = 1120

interface PanelZoomTriggerProps {
  onOpen: () => void
  /** 读屏用模块名，拼成「放大xx」 */
  label: string
  buttonRef?: Ref<HTMLButtonElement>
}

/**
 * 全站唯一的放大按钮：内容生产与使用三卡、健康诊断各面板都用它，
 * 尺寸 / 图标 / 悬浮色统一由 .panel-zoom-btn 控制，不要在各处再写内联样式。
 */
export function PanelZoomTrigger({ onOpen, label, buttonRef }: PanelZoomTriggerProps) {
  return (
    <Button
      ref={buttonRef}
      type="text"
      size="small"
      className="panel-zoom-btn"
      icon={<FullscreenOutlined />}
      onClick={onOpen}
      aria-label={`放大${label}`}
      title="放大查看全量"
    />
  )
}

interface PanelZoomModalProps {
  open: boolean
  onClose: () => void
  title?: ReactNode
  /**
   * fill：图表 / 列表类面板，撑满固定高度；
   * panel：内容比图表短的面板（漏斗），按内容高度出窗，避免下半屏空一大片；
   * card（默认）：内容生产与使用的卡片。
   */
  variant?: 'fill' | 'panel' | 'card'
  /** 关闭动画完成后再归还焦点（传给 Modal afterClose），避免与 antd 焦点恢复产生竞态 */
  afterClose?: () => void
  children: ReactNode
}

/**
 * 放大弹窗的滚动锁：antd Modal 只把 overflow 加在 body 上，
 * 手机端页面实际由 documentElement 承担滚动，遮罩层触摸仍会把背后的列表带着滑。
 * 这里给 html 挂一个 class 同时锁住 html + body（CSS 里用 !important 覆盖 antd 的内联样式），
 * 不去写 body 的 inline style，避免和 antd 自己的 overflow 还原互相踩。
 * 模块级计数保证多个放大入口叠加时不会提前解锁。
 */
let zoomLockCount = 0

function lockPageScroll(): void {
  if (zoomLockCount === 0) {
    // 起锁前量一次滚动条宽度：弹窗打开后 html 会被锁成 hidden，滚动条消失，
    // 若不等量补回，body 会凭空宽出这几个像素，auto-fit 网格 / 容器查询断点重排，
    // 表现为「放大/关闭瞬间背景页面抖一下」。antd 自己的 scrollLocker 因为检测到
    // body 已是 hidden 会跳过宽度补偿，所以这里必须自己补。
    const scrollBarWidth = window.innerWidth - document.documentElement.clientWidth
    document.documentElement.style.setProperty(
      '--zoom-sb-comp',
      scrollBarWidth > 0 ? `${scrollBarWidth}px` : '0px',
    )
  }
  zoomLockCount += 1
  document.documentElement.classList.add('zoom-scroll-locked')
}

function unlockPageScroll(): void {
  if (zoomLockCount === 0) return
  zoomLockCount -= 1
  if (zoomLockCount === 0) {
    document.documentElement.classList.remove('zoom-scroll-locked')
    document.documentElement.style.removeProperty('--zoom-sb-comp')
  }
}

/** 全站唯一的放大弹窗外壳：遮罩、圆角、宽度、进出场动画都在这里定义，调用方只管塞内容。 */
export function PanelZoomModal({
  open,
  onClose,
  title,
  variant = 'card',
  afterClose,
  children,
}: PanelZoomModalProps) {
  useEffect(() => {
    if (!open) return
    lockPageScroll()
    return unlockPageScroll
  }, [open])

  return (
    <Modal
      open={open}
      centered
      footer={null}
      title={title}
      width="min(1120px, calc(100vw - 24px))"
      className={`panel-zoom-modal panel-zoom-modal--${variant}${variant !== 'card' ? ' panel-zoom-modal--sr-title' : ''}`}
      onCancel={onClose}
      afterClose={afterClose}
      destroyOnHidden
    >
      {children}
    </Modal>
  )
}

export interface PanelZoom {
  zoomed: boolean
  /**
   * 面板渲染函数：摘要位渲染一份、弹窗里再渲染一份（与内容三卡放大同一套做法）。
   * 摘要位那份始终留在页面上，放大只是「多开一个更大的副本」，
   * 所以页面高度 / 滚动位置 / 原来那块内容都不会动 —— 开合都不抖、不会白一块。
   * 带图表的面板要给两份副本各自一个 echarts ref（用 expanded 选），否则后挂载的会把前一个实例顶掉。
   */
  wrap: (render: (expanded: boolean) => ReactNode) => ReactNode
  zoomButton: ReactNode
  close: () => void
}

/**
 * 子模块放大：统一走 PanelZoomModal（与内容三卡同一套遮罩 / 动画 / 圆角 / 宽度）。
 * 弹窗内容是面板的第二份实例，不是把原节点搬走，因此不会出现
 * 「原位置变白块 → 弹窗淡入」的闪跳，也不会重排整页栅格。
 * @param label 面板名，仅用于按钮的读屏文案「放大xx」
 * @param fill 面板内容是否需要撑满弹窗高度（图表 / 列表要，漏斗这类内容短的不要）
 */
export function usePanelZoom(label = '模块', options?: { fill?: boolean }): PanelZoom {
  const fill = options?.fill ?? true
  const [open, setOpen] = useState(false)
  const triggerRef = useRef<HTMLButtonElement | null>(null)
  const everOpenedRef = useRef(false)

  const openZoom = useCallback(() => {
    everOpenedRef.current = true
    setOpen(true)
  }, [])

  const close = useCallback(() => setOpen(false), [])

  const handleAfterClose = useCallback(() => {
    if (everOpenedRef.current) {
      triggerRef.current?.focus({ preventScroll: true })
    }
  }, [])

  const wrap = useCallback(
    (render: (expanded: boolean) => ReactNode) => (
      <>
        {render(false)}
        <PanelZoomModal
          open={open}
          onClose={close}
          afterClose={handleAfterClose}
          title={<span className="sr-only">{label}</span>}
          variant={fill ? 'fill' : 'panel'}
        >
          {render(true)}
        </PanelZoomModal>
      </>
    ),
    [open, close, handleAfterClose, label, fill],
  )

  return {
    zoomed: open,
    wrap,
    // 始终保留：放大时摘要位那份还在页面上，按钮一旦卸载，面板头部会跟着矮一截、
    // 图表撑高再缩不回来（页面「抖」一下）。弹窗里的那份由 CSS 隐藏，不会出现两个按钮。
    zoomButton: <PanelZoomTrigger onOpen={openZoom} label={label} buttonRef={triggerRef} />,
    close,
  }
}
