import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { createPortal } from 'react-dom'
import { useEChart, type EChartOption } from '../dashboard/echarts'

const ScreenPanelFocusedContext = createContext(false)

function formatClock(date: Date): string {
  return date.toLocaleTimeString('zh-CN', {
    hour12: false,
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  })
}

/** 时钟独立刷新：每秒只重渲染这一小块，不再触发 KPI / 面板 / ECharts 比较。 */
export function Clock() {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 1000)
    return () => window.clearInterval(timer)
  }, [])
  const dateTime = now.toISOString()
  return (
    <span className="screen-meta__clock" aria-live="off">
      <time className="screen-meta__date" dateTime={dateTime}>
        {now.toLocaleDateString('zh-CN', {
          year: 'numeric',
          month: '2-digit',
          day: '2-digit',
          weekday: 'long',
        })}
      </time>
      <time className="screen-meta__time tabular-nums" dateTime={dateTime}>
        {formatClock(now)}
      </time>
    </span>
  )
}

/** 大屏图表统一容器：无数据时给中文空态，避免深色画布上出现一块纯黑。 */
export function ScreenChart({
  option,
  onClick,
  disableAnimation,
}: {
  option: EChartOption | null
  onClick?: (params: Record<string, unknown>) => void
  disableAnimation?: boolean
}) {
  const panelFocused = useContext(ScreenPanelFocusedContext)
  const shouldDisableAnimation = disableAnimation ?? panelFocused
  const chartRef = useEChart(option, onClick, shouldDisableAnimation ? { disableAnimation: true } : undefined)
  if (!option) return <div className="screen-empty">暂无数据</div>
  return <div className="screen-chart" ref={chartRef} />
}

export function ScreenPanel({
  title,
  meta,
  extra,
  className,
  externalFocused,
  onFocusedChange,
  children,
}: {
  title: string
  meta?: string
  extra?: ReactNode
  className?: string
  externalFocused?: boolean
  onFocusedChange?: (next: boolean) => void
  children: ReactNode
}) {
  const [innerFocused, setInnerFocused] = useState(false)
  const focused = externalFocused !== undefined ? externalFocused : innerFocused
  const setFocused = useCallback(
    (next: boolean | ((prev: boolean) => boolean)) => {
      const resolved = typeof next === 'function' ? next(focused) : next
      setInnerFocused(resolved)
      onFocusedChange?.(resolved)
    },
    [focused, onFocusedChange],
  )
  const panelRef = useRef<HTMLDivElement | null>(null)
  const focusBtnRef = useRef<HTMLButtonElement | null>(null)
  const focusId = useId()

  useEffect(() => {
    if (!focused) return
    document.documentElement.classList.add('panel-zoom-lock')
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        const hasOpenDrawer = Boolean(document.querySelector('.ant-drawer-open'))
        const hasVisibleModal = Array.from(document.querySelectorAll<HTMLElement>('.ant-modal-wrap')).some(
          (el) => el.getClientRects().length > 0 && window.getComputedStyle(el).display !== 'none',
        )
        if (hasOpenDrawer || hasVisibleModal) return
        setFocused(false)
      } else if (event.key === 'Tab' && panelRef.current) {
        const focusables = Array.from(
          panelRef.current.querySelectorAll<HTMLElement>(
            'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])',
          ),
        ).filter(
          (el) =>
            el.getClientRects().length > 0 ||
            (el instanceof HTMLInputElement && el.type === 'radio' && el.checked),
        )
        if (focusables.length === 0) return
        const first = focusables[0]
        const last = focusables[focusables.length - 1]
        if (!panelRef.current.contains(document.activeElement)) {
          event.preventDefault()
          first.focus()
        } else if (event.shiftKey && document.activeElement === first) {
          event.preventDefault()
          last.focus()
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault()
          first.focus()
        }
      }
    }
    const focusBtn = focusBtnRef.current
    const restoreBtnRef = focusBtnRef
    focusBtn?.focus({ preventScroll: true })
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('keydown', onKeyDown)
      document.documentElement.classList.remove('panel-zoom-lock')
      window.requestAnimationFrame(() => restoreBtnRef.current?.focus({ preventScroll: true }))
    }
  }, [focused, setFocused])

  const panelNode = (
    <ScreenPanelFocusedContext.Provider value={focused}>
      <div
        ref={panelRef}
        role={focused ? 'dialog' : undefined}
        aria-modal={focused || undefined}
        aria-label={focused ? title : undefined}
        className={`screen-panel${className ? ` ${className}` : ''}${focused ? ' screen-panel--focused' : ''}`}
      >
        <div className="screen-panel__head">
          <h2>{title}</h2>
          {meta && <span>{meta}</span>}
          {extra && (
            <div
              style={{
                marginLeft: 'auto',
                display: 'inline-flex',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: 6,
                maxWidth: '100%',
              }}
            >
              {extra}
            </div>
          )}
          <button
            ref={focusBtnRef}
            type="button"
            className="screen-panel__focus"
            style={extra ? { marginLeft: 4 } : undefined}
            onClick={() => setFocused((value) => !value)}
            aria-label={focused ? `退出聚焦${title}` : `聚焦查看${title}`}
            title={focused ? '退出聚焦（Esc）' : '聚焦查看图表'}
          >
            {focused ? '⤡' : '⤢'}
          </button>
        </div>
        {children}
      </div>
    </ScreenPanelFocusedContext.Provider>
  )

  if (focused && typeof document !== 'undefined') {
    return (
      <>
        <div
          className={`screen-panel${className ? ` ${className}` : ''}`}
          style={{ visibility: 'hidden' }}
          aria-hidden="true"
        />
        {createPortal(
          <>
            <div
              className="screen-panel-backdrop"
              onClick={() => setFocused(false)}
              data-focus-id={focusId}
              aria-hidden="true"
            />
            {panelNode}
          </>,
          document.body,
        )}
      </>
    )
  }

  return panelNode
}
