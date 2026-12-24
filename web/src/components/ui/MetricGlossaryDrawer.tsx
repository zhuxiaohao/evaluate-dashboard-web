import { useState } from 'react'
import { Button, Collapse, Drawer, Input, Tag, Tooltip } from 'antd'
import { QuestionCircleOutlined } from '@ant-design/icons'
import { METRIC_GLOSSARY, type GlossaryEntry } from '../../constants/glossary'

function EntryBody({ entry }: { entry: GlossaryEntry }) {
  return (
    <div className="glossary-entry">
      <div className="glossary-entry__definition">{entry.definition}</div>
      <dl className="glossary-entry__meta">
        <div>
          <dt>计算</dt>
          <dd>{entry.formula ?? '直接统计'}</dd>
        </div>
        <div>
          <dt>单位</dt>
          <dd>{entry.unit}</dd>
        </div>
        <div>
          <dt>粒度</dt>
          <dd>{entry.scope}</dd>
        </div>
        <div>
          <dt>来源</dt>
          <dd>{entry.source}</dd>
        </div>
      </dl>
      {entry.note && <div className="glossary-entry__note">{entry.note}</div>}
    </div>
  )
}

interface MetricGlossaryDrawerProps {
  open?: boolean
  onOpenChange?: (open: boolean) => void
  hideTrigger?: boolean
}

export default function MetricGlossaryDrawer({
  open: controlledOpen,
  onOpenChange,
  hideTrigger = false,
}: MetricGlossaryDrawerProps = {}) {
  const [innerOpen, setInnerOpen] = useState(false)
  const open = controlledOpen ?? innerOpen
  const setOpen = (next: boolean) => {
    if (controlledOpen === undefined) setInnerOpen(next)
    onOpenChange?.(next)
  }
  const [keyword, setKeyword] = useState('')
  const [activeKeys, setActiveKeys] = useState<string[]>([METRIC_GLOSSARY[0].title])
  const [expandedEntries, setExpandedEntries] = useState<Record<string, string[]>>({})

  const normalizedKeyword = keyword.trim().toLowerCase()
  const groups = METRIC_GLOSSARY.map((group) => ({
    ...group,
    entries: group.entries.filter((entry) =>
      `${entry.term}${entry.definition}${entry.formula ?? ''}${entry.scope}${entry.source}${entry.note ?? ''}`
        .toLowerCase()
        .includes(normalizedKeyword),
    ),
  })).filter((group) => group.entries.length > 0)

  const collapseItems = groups.map((group) => ({
    key: group.title,
    label: (
      <span>
        {group.title} <Tag bordered={false}>{group.entries.length}</Tag>
      </span>
    ),
    children: (
      <Collapse
        activeKey={
          normalizedKeyword ? group.entries.map((entry) => entry.term) : (expandedEntries[group.title] ?? [])
        }
        onChange={(keys) => {
          if (normalizedKeyword) return
          const next = Array.isArray(keys) ? keys.map(String) : [String(keys)]
          setExpandedEntries((prev) => ({ ...prev, [group.title]: next }))
        }}
        items={group.entries.map((entry) => ({
          key: entry.term,
          label: entry.term,
          children: <EntryBody entry={entry} />,
        }))}
        ghost
      />
    ),
  }))

  return (
    <>
      {!hideTrigger && (
        <Tooltip title="查看全部指标的定义、口径与数据来源">
          <Button
            className="topbar-icon-btn"
            icon={<QuestionCircleOutlined />}
            onClick={() => setOpen(true)}
            aria-label="指标口径说明"
          />
        </Tooltip>
      )}
      <Drawer
        title="指标口径说明"
        open={open}
        onClose={() => setOpen(false)}
        width="min(560px, 100vw)"
        destroyOnHidden={false}
        extra={
          <Button type="text" disabled={!keyword} onClick={() => setKeyword('')}>
            清空筛选
          </Button>
        }
      >
        <p className="glossary-intro">
          同一指标在不同视图保持一致口径。带「混合口径」的指标由不同量纲相加，仅用于趋势参考。
        </p>
        <Input.Search
          allowClear
          placeholder="搜索指标，例如「健康分」「操作量」"
          value={keyword}
          onChange={(event) => setKeyword(event.target.value)}
          style={{ marginBottom: 16 }}
        />
        {groups.length ? (
          <Collapse
            items={collapseItems}
            activeKey={normalizedKeyword ? groups.map((group) => group.title) : activeKeys}
            onChange={(keys) => setActiveKeys(Array.isArray(keys) ? keys : [keys])}
            ghost
          />
        ) : (
          <div className="glossary-empty">没有匹配的指标</div>
        )}
      </Drawer>
    </>
  )
}
