import dayjs from 'dayjs'
import { SORT_OPTIONS } from '../constants/copy'
import { resolveViewMode, type ViewMode } from '../constants/nav'
import type { OrganModuleStatsQuery, TimeUnit } from '../types/statistics'

type SortBy = NonNullable<OrganModuleStatsQuery['sortBy']>

/** 每个视图只回答一个问题，标题与提示随视图切换 */
export const VIEW_META: Record<Exclude<ViewMode, 'screen'>, { title: string; hint: string }> = {
  overview: { title: '运营总览', hint: '全盘核心指标、四大模块概况、使用趋势与生命周期漏斗' },
  compare: { title: '周期数据对比', hint: '全模块同比、环比与自定义周期对比' },
  content: {
    title: '四模块全景分析',
    hint: '童影拾光/观察记录/成长档案学期覆盖与分园四模块产出对比',
  },
  zhjx: {
    title: '智慧教学分析',
    hint: '智慧教学课程/主题/活动三级下钻、热榜与六维能力均衡雷达',
  },
  crossModule: {
    title: '四模块交叉渗透',
    hint: '4×4 共现渗透矩阵、模块数量健康分分布与精准推广名单',
  },
  featureHot: {
    title: '功能热度榜',
    hint: '各端模块与页面行为访问量 (PV) / 独立用户 (UV) 热度排行及低频功能诊断',
  },
  activity: { title: '用户活跃与留存', hint: 'DAU/MAU、留存率、模块热度、分时活跃与实时在线' },
  gardenLogin: { title: '园所登录与活跃', hint: '统计周期内各园所教师与家长活跃覆盖、人天与脱敏名单' },
  parent: { title: '家长参与分析', hint: '家长绑定率、家长可见记录、成长档案与家园分享' },
  region: { title: '区域分析', hint: '省市区域运营表现排行、地图热力与下钻筛选' },
  detail: { title: '园所明细台账', hint: '机构与园所的健康分、负责人汇总与四模块使用明细' },
  risk: { title: '风险预警与诊断', hint: 'C/D 预警清单、健康象限诊断、健康分变动与推送规则' },
  onboarding: { title: '新园冷启动', hint: '新开园所 30 天激活里程碑、新老留存对比与停滞预警' },
  ownerBoard: { title: '运营负责人看板', hint: '负责人健康分层分布、四模块产出贡献与 D 级跟进覆盖' },
  ops: { title: '数据同步与运维', hint: '日汇总同步状态、手动补算、时效口径与采集健康监控' },
  userManage: { title: '账号与权限管理', hint: '开通独立账号、启停状态管理与分组菜单权限配置' },
}

export function resolveInitialPortalMode(hasToken = false): 'platform' | 'principal' | 'login' {
  const hash = window.location.hash
  const sp = new URLSearchParams(window.location.search)
  const hasWxCallback = Boolean(sp.get('code') && sp.get('state')?.startsWith('dash_'))
  if (sp.get('portal') === 'principal' || hash.startsWith('#/principal')) return 'principal'
  if (sp.get('login') === '1' || sp.get('wxTicket') || hasWxCallback || hash.startsWith('#/login'))
    return 'login'
  return hasToken ? 'platform' : 'login'
}

export function resolveInitialLoginTargetPortal(): 'admin' | 'principal' {
  const sp = new URLSearchParams(window.location.search)
  if (sp.get('portal') === 'principal' || window.location.hash.startsWith('#/principal')) {
    return 'principal'
  }
  try {
    if (window.sessionStorage.getItem('dash_wx_target_portal') === 'principal') {
      return 'principal'
    }
  } catch {
    // 忽略存储访问异常
  }
  return 'admin'
}

export function resolveInitialDateRange(
  initialSearch: URLSearchParams,
  fallbackRange: [string, string],
): [string, string] | null {
  if (initialSearch.get('range') === 'all') return null
  const start = initialSearch.get('start')
  const end = initialSearch.get('end')
  const datePattern = /^\d{4}-\d{2}-\d{2}$/
  if (
    start &&
    end &&
    datePattern.test(start) &&
    datePattern.test(end) &&
    dayjs(start).isValid() &&
    dayjs(end).isValid() &&
    dayjs(start).format('YYYY-MM-DD') === start &&
    dayjs(end).format('YYYY-MM-DD') === end &&
    start <= end
  ) {
    return [start, end]
  }
  return fallbackRange
}

export function parseInitialFilters(initialSearch: URLSearchParams) {
  const unit = initialSearch.get('unit')
  const timeUnit: TimeUnit = unit === 'MONTH' || unit === 'YEAR' ? unit : 'DAY'
  const p = Number(initialSearch.get('page'))
  const pageNum = Number.isInteger(p) && p > 0 ? p : 1
  const s = Number(initialSearch.get('size'))
  const pageSize = s === 10 || s === 20 || s === 50 || s === 100 ? s : 20
  const sortRaw = initialSearch.get('sort') as SortBy | null
  const sortBy: SortBy = sortRaw && SORT_OPTIONS.some((o) => o.value === sortRaw) ? sortRaw : 'activeDesc'
  const tierRaw = initialSearch.get('tier')
  const healthTier: 'A' | 'B' | 'C' | 'D' | undefined =
    tierRaw === 'A' || tierRaw === 'B' || tierRaw === 'C' || tierRaw === 'D' ? tierRaw : undefined
  const viewMode: ViewMode = resolveViewMode(initialSearch.get('view'))
  return { timeUnit, pageNum, pageSize, sortBy, healthTier, viewMode }
}

export function readStarredOrgans(): string[] {
  try {
    const raw = localStorage.getItem('dashboard.starred-organs.v1')
    const parsed = raw ? JSON.parse(raw) : []
    return Array.isArray(parsed) ? parsed.map(String) : []
  } catch {
    return []
  }
}

export function saveStarredOrgans(list: string[]): void {
  try {
    localStorage.setItem('dashboard.starred-organs.v1', JSON.stringify(list))
  } catch {
    // 隐私模式下忽略持久化
  }
}
