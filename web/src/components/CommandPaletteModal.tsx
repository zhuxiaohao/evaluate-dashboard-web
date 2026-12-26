import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Input, Modal, type InputRef } from 'antd'
import {
  BgColorsOutlined,
  CompassOutlined,
  FilterOutlined,
  QuestionCircleOutlined,
  SearchOutlined,
  TeamOutlined,
} from '@ant-design/icons'
import { NAV_GROUPS, type ViewMode } from '../constants/nav'

/** 命令面板单项定义 */
interface CommandItem {
  id: string
  group: string
  label: string
  desc: string
  tag: string
  keywords: string
  icon: ReactNode
  action: () => void
}

/** 全局命令面板入参 */
interface CommandPaletteModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  onSelectView: (mode: ViewMode) => void
  onJumpZhjxBand: () => void
  onOpenPrincipal?: () => void
  onOpenFilterDrawer?: () => void
  onOpenGlossary: () => void
  isDark: boolean
  onToggleTheme: () => void
}

function isEditableElement(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false
  const tag = target.tagName.toLowerCase()
  return tag === 'input' || tag === 'textarea' || tag === 'select' || target.isContentEditable
}

/** 全局命令面板（⌘K / Ctrl+K）：支持视图跳转、分区定位与快捷工具 */
export default function CommandPaletteModal({
  open,
  onOpenChange,
  onSelectView,
  onJumpZhjxBand,
  onOpenPrincipal,
  onOpenFilterDrawer,
  onOpenGlossary,
  isDark,
  onToggleTheme,
}: CommandPaletteModalProps) {
  const [keyword, setKeyword] = useState('')
  const [activeIndex, setActiveIndex] = useState(0)
  const inputRef = useRef<InputRef>(null)
  const listRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        if (!open && isEditableElement(event.target)) return
        event.preventDefault()
        onOpenChange(!open)
      } else if (event.key === 'Escape' && open) {
        event.preventDefault()
        onOpenChange(false)
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [open, onOpenChange])

  useEffect(() => {
    if (!open) {
      setKeyword('')
      setActiveIndex(0)
      return
    }
    const timer = window.setTimeout(() => inputRef.current?.focus(), 60)
    return () => window.clearTimeout(timer)
  }, [open])

  const allItems = useMemo<CommandItem[]>(() => {
    const viewItems: CommandItem[] = NAV_GROUPS.flatMap((group) =>
      group.items.map((item) => ({
        id: `view-${item.key}`,
        group: '主视图',
        label: item.label,
        desc: item.tooltip,
        tag: group.title,
        keywords: `${item.key} ${item.label} ${item.tooltip}`,
        icon: item.icon,
        action: () => onSelectView(item.key),
      })),
    )
    if (onOpenPrincipal) {
      viewItems.push({
        id: 'view-principal',
        group: '主视图',
        label: '园长工作台',
        desc: '单园专属视角、班级对比与幼儿三模块督办',
        tag: '工作台',
        keywords: 'principal 园长 工作台 班级 幼儿',
        icon: <TeamOutlined />,
        action: onOpenPrincipal,
      })
    }
    const sectionItems: CommandItem[] = [
      {
        id: 'section-zhjx-band',
        group: '二级分区',
        label: '定位分区：智慧教学深度分析（模块与内容）',
        desc: '跳转模块与内容视图并滚动至智慧教学深度分析区',
        tag: '分区直达',
        keywords: 'zhjx 智慧教学 课程 主题 活动 授课 模块与内容',
        icon: <CompassOutlined />,
        action: onJumpZhjxBand,
      },
    ]
    const toolItems: CommandItem[] = [
      ...(onOpenFilterDrawer
        ? [
            {
              id: 'tool-filter',
              group: '快捷工具',
              label: '打开高级筛选抽屉',
              desc: '按负责人、城市、统计周期、机构与健康等级筛选',
              tag: '工具',
              keywords: 'filter 筛选 负责人 城市 周期 健康等级',
              icon: <FilterOutlined />,
              action: onOpenFilterDrawer,
            },
          ]
        : []),
      {
        id: 'tool-glossary',
        group: '快捷工具',
        label: '打开指标口径说明',
        desc: '查看全站健康分、漏斗与四模块统计口径定义',
        tag: '工具',
        keywords: 'glossary 口径 说明 定义 健康分 漏斗',
        icon: <QuestionCircleOutlined />,
        action: onOpenGlossary,
      },
      {
        id: 'tool-theme',
        group: '快捷工具',
        label: isDark ? '切换为浅色主题' : '切换为深色主题',
        desc: '联动 CSS Tokens、Ant Design 5 与 ECharts 图表配色',
        tag: '外观',
        keywords: 'theme dark light 主题 深色 浅色 暗黑',
        icon: <BgColorsOutlined />,
        action: onToggleTheme,
      },
    ]
    return [...viewItems, ...sectionItems, ...toolItems]
  }, [
    isDark,
    onJumpZhjxBand,
    onOpenFilterDrawer,
    onOpenGlossary,
    onOpenPrincipal,
    onSelectView,
    onToggleTheme,
  ])

  const filtered = useMemo(() => {
    const kw = keyword.trim().toLowerCase()
    if (!kw) return allItems
    return allItems.filter((item) =>
      `${item.label} ${item.desc} ${item.tag} ${item.keywords}`.toLowerCase().includes(kw),
    )
  }, [allItems, keyword])

  useEffect(() => {
    setActiveIndex(0)
  }, [keyword])

  useEffect(() => {
    if (!open) return
    const activeEl = listRef.current?.querySelector<HTMLElement>(`[data-cmd-index="${activeIndex}"]`)
    activeEl?.scrollIntoView?.({ block: 'nearest' })
  }, [activeIndex, open])

  const runItem = (item: CommandItem) => {
    onOpenChange(false)
    item.action()
  }

  const handleInputKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (!filtered.length) return
    if (event.key === 'ArrowDown') {
      event.preventDefault()
      setActiveIndex((prev) => (prev + 1) % filtered.length)
    } else if (event.key === 'ArrowUp') {
      event.preventDefault()
      setActiveIndex((prev) => (prev - 1 + filtered.length) % filtered.length)
    } else if (event.key === 'Enter') {
      event.preventDefault()
      const target = filtered[activeIndex] ?? filtered[0]
      if (target) runItem(target)
    }
  }

  const grouped = useMemo(() => {
    const order: string[] = []
    const map = new Map<string, CommandItem[]>()
    for (const item of filtered) {
      if (!map.has(item.group)) {
        order.push(item.group)
        map.set(item.group, [])
      }
      map.get(item.group)?.push(item)
    }
    return order.map((group) => ({ group, items: map.get(group) ?? [] }))
  }, [filtered])

  let cursor = -1
  return (
    <Modal
      open={open}
      onCancel={() => onOpenChange(false)}
      footer={null}
      closable={false}
      width="min(560px, calc(100vw - 24px))"
      className="command-palette-modal"
      styles={{ wrapper: { paddingTop: 'min(10vh, 72px)' } }}
      destroyOnHidden={false}
    >
      <div className="cmd-palette__search">
        <SearchOutlined className="cmd-palette__icon" aria-hidden="true" />
        <Input
          ref={inputRef}
          variant="borderless"
          className="cmd-palette__input"
          aria-label="全局命令搜索"
          placeholder="搜索视图、智慧教学分区、筛选或主题…"
          value={keyword}
          onChange={(e) => setKeyword(e.target.value)}
          onKeyDown={handleInputKeyDown}
        />
        <span className="topbar-cmd-btn__kbd">ESC</span>
      </div>
      <div ref={listRef} className="cmd-palette__list" role="listbox" aria-label="可执行命令列表">
        {grouped.length === 0 ? (
          <div className="cmd-palette__empty">未找到匹配项，请尝试输入「智慧教学」「明细」或「深色」</div>
        ) : (
          grouped.map(({ group, items }) => (
            <div key={group}>
              <div className="cmd-palette__group-title">{group}</div>
              {items.map((item) => {
                cursor += 1
                const idx = cursor
                const active = idx === activeIndex
                return (
                  <button
                    key={item.id}
                    type="button"
                    data-cmd-index={idx}
                    role="option"
                    aria-selected={active}
                    className={`cmd-palette__item${active ? ' cmd-palette__item--active' : ''}`}
                    onMouseEnter={() => setActiveIndex(idx)}
                    onClick={() => runItem(item)}
                  >
                    <span className="cmd-palette__item-main">
                      <span aria-hidden="true">{item.icon}</span>
                      <span className="cmd-palette__item-label">{item.label}</span>
                      <span className="cmd-palette__item-desc">{item.desc}</span>
                    </span>
                    <span className="cmd-palette__item-tag">{item.tag}</span>
                  </button>
                )
              })}
            </div>
          ))
        )}
      </div>
    </Modal>
  )
}
