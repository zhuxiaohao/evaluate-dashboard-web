import type { RefObject } from 'react'
import { Button, Select, message } from 'antd'
import { CameraOutlined, FilterOutlined, ShareAltOutlined } from '@ant-design/icons'
import { SCREEN } from '../../../constants/theme'
import { copyText } from '../../../utils/format'
import { Clock } from '../ScreenPrimitives'

interface ScreenTopBarProps {
  rootRef: RefObject<HTMLDivElement | null>
  filterSummary: string
  screenLoading: boolean
  screenErrorMsg?: string | null
  capturing?: boolean
  cityName?: string
  isSmallScreen: boolean
  carouselSec: 0 | 15 | 30
  onCarouselSecChange: (val: 0 | 15 | 30) => void
  carouselPaused: boolean
  onToggleCarouselPause: () => void
  autoRefreshSec: 0 | 60 | 300
  onAutoRefreshSecChange: (val: 0 | 60 | 300) => void
  onRetry?: () => void
  onExitCityDrill?: () => void
  onExportScreenshot: () => void
  onOpenFilter: () => void
}

/** 大屏顶部元信息栏、轮询/轮播控制与导出/分享入口 */
export default function ScreenTopBar({
  rootRef,
  filterSummary,
  screenLoading,
  screenErrorMsg,
  capturing = false,
  cityName,
  isSmallScreen,
  carouselSec,
  onCarouselSecChange,
  carouselPaused,
  onToggleCarouselPause,
  autoRefreshSec,
  onAutoRefreshSecChange,
  onRetry,
  onExitCityDrill,
  onExportScreenshot,
  onOpenFilter,
}: ScreenTopBarProps) {
  return (
    <div className="screen-meta">
      <div className="screen-meta__left">
        <h1 className="screen-meta__view" style={{ margin: 0 }}>
          运营大屏
        </h1>
        <span className="screen-meta__filter">
          {filterSummary}
          {screenLoading ? ' · 数据同步中…' : screenErrorMsg ? ` · ${screenErrorMsg}` : ''}
          {screenErrorMsg && !screenLoading && (
            <Button size="small" type="link" onClick={onRetry} style={{ padding: '0 4px', height: 22 }}>
              重试
            </Button>
          )}
        </span>
        {cityName && (
          <Button
            size="small"
            type="link"
            onClick={onExitCityDrill}
            style={{ color: SCREEN.brand, padding: '0 4px', height: 22 }}
          >
            退出城市下钻（{cityName}）×
          </Button>
        )}
      </div>
      <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
        {!isSmallScreen && (
          <>
            <Select
              size="small"
              aria-label="设置自动轮播间隔"
              value={carouselSec}
              onChange={(v) => onCarouselSecChange(v)}
              getPopupContainer={() => rootRef.current ?? document.body}
              style={{ width: 108 }}
              options={[
                { label: '轮播：关闭', value: 0 },
                { label: '轮播：15秒', value: 15 },
                { label: '轮播：30秒', value: 30 },
              ]}
            />
            {carouselSec > 0 && (
              <Button size="small" ghost className="screen-meta__btn" onClick={onToggleCarouselPause}>
                {carouselPaused ? '继续轮播' : '暂停轮播'}
              </Button>
            )}
            <Select
              size="small"
              aria-label="设置自动轮询间隔"
              value={autoRefreshSec}
              onChange={(v) => onAutoRefreshSecChange(v)}
              getPopupContainer={() => rootRef.current ?? document.body}
              style={{ width: 108 }}
              options={[
                { label: '轮询：关闭', value: 0 },
                { label: '轮询：1分钟', value: 60 },
                { label: '轮询：5分钟', value: 300 },
              ]}
            />
          </>
        )}
        <Button
          size="small"
          ghost
          className="screen-meta__btn"
          icon={<CameraOutlined aria-hidden="true" />}
          loading={capturing}
          disabled={capturing}
          onClick={onExportScreenshot}
        >
          导出截图
        </Button>
        <Button
          size="small"
          ghost
          className="screen-meta__btn"
          icon={<ShareAltOutlined aria-hidden="true" />}
          onClick={() => {
            void copyText(window.location.href)
              .then(() => message.success('已复制大屏分享链接'))
              .catch(() => message.warning('复制失败，请手动复制浏览器地址栏'))
          }}
        >
          分享
        </Button>
        <Button
          size="small"
          ghost
          className="screen-meta__btn"
          icon={<FilterOutlined aria-hidden="true" />}
          onClick={onOpenFilter}
        >
          筛选条件
        </Button>
        <Clock />
      </div>
    </div>
  )
}
