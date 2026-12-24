import type { ReactNode } from 'react'
import {
  AlertOutlined,
  AppstoreOutlined,
  BlockOutlined,
  BookOutlined,
  CloudSyncOutlined,
  DesktopOutlined,
  EnvironmentOutlined,
  IdcardOutlined,
  SwapOutlined,
  TableOutlined,
  TeamOutlined,
  UserOutlined,
} from '@ant-design/icons'

/** 全站左侧分组导航视图键 */
export type ViewMode =
  | 'overview'
  | 'compare'
  | 'content'
  | 'zhjx'
  | 'activity'
  | 'gardenLogin'
  | 'parent'
  | 'region'
  | 'detail'
  | 'risk'
  | 'screen'
  | 'ops'

/** 单个导航菜单项定义 */
export interface NavItemConfig {
  key: ViewMode
  label: string
  tooltip: string
  icon: ReactNode
}

/** 左侧分组导航组定义 */
export interface NavGroupConfig {
  key: string
  title: string
  items: NavItemConfig[]
}

/** 导航图标与分组配置（2 组 11 项，全部基于真实后端接口） */
export const NAV_GROUPS: NavGroupConfig[] = [
  {
    key: 'analytics',
    title: '数据分析',
    items: [
      {
        key: 'overview',
        label: '运营概览',
        tooltip: '全盘核心指标、趋势与生命周期漏斗',
        icon: <AppstoreOutlined />,
      },
      {
        key: 'compare',
        label: '数据对比',
        tooltip: '全模块同比、环比与自定义周期对比',
        icon: <SwapOutlined />,
      },
      {
        key: 'content',
        label: '模块与内容',
        tooltip: '成长档案风格、学期覆盖与六维能力对比',
        icon: <BlockOutlined />,
      },
      {
        key: 'zhjx',
        label: '智慧教学',
        tooltip: '课程、园所、教师使用明细与访问流水',
        icon: <BookOutlined />,
      },
      {
        key: 'activity',
        label: '用户活跃',
        tooltip: 'DAU/MAU、留存率、分时活跃与实时在线',
        icon: <UserOutlined />,
      },
      {
        key: 'gardenLogin',
        label: '园所活跃用户',
        tooltip: '各园所教师与家长活跃覆盖、人天与脱敏名单',
        icon: <IdcardOutlined />,
      },
      {
        key: 'parent',
        label: '家长参与',
        tooltip: '家长绑定率、可见记录、成长档案与分享',
        icon: <TeamOutlined />,
      },
      {
        key: 'region',
        label: '区域分析',
        tooltip: '省市区域运营表现排行与下钻筛选',
        icon: <EnvironmentOutlined />,
      },
      {
        key: 'detail',
        label: '园所明细',
        tooltip: '逐园核对健康度、登录与四模块产出',
        icon: <TableOutlined />,
      },
      {
        key: 'risk',
        label: '预警与诊断',
        tooltip: 'C/D 预警、健康象限诊断、健康分变动与推送规则',
        icon: <AlertOutlined />,
      },
      {
        key: 'screen',
        label: '运营大屏',
        tooltip: '全屏深色投屏查看全盘运营态势',
        icon: <DesktopOutlined />,
      },
    ],
  },
  {
    key: 'ops',
    title: '平台运维',
    items: [
      {
        key: 'ops',
        label: '同步与运维',
        tooltip: '日汇总同步状态、手动补算、时效与采集健康',
        icon: <CloudSyncOutlined />,
      },
    ],
  },
]

const VALID_VIEW_SET = new Set<ViewMode>([
  'overview',
  'compare',
  'content',
  'zhjx',
  'activity',
  'gardenLogin',
  'parent',
  'region',
  'detail',
  'risk',
  'screen',
  'ops',
])

/** 视图键中文标签映射（用于埋点与页面展示） */
export const VIEW_LABELS: Record<ViewMode, string> = {
  overview: '运营概览',
  compare: '数据对比',
  content: '模块与内容',
  zhjx: '智慧教学',
  activity: '用户活跃',
  gardenLogin: '园所活跃用户',
  parent: '家长参与',
  region: '区域分析',
  detail: '园所明细',
  risk: '预警与诊断',
  screen: '运营大屏',
  ops: '同步与运维',
}

/** 解析 URL 中的 view 参数，兼容历史 chart 深链并默认落在运营概览 */
export function resolveViewMode(raw?: string | null): ViewMode {
  if (!raw) return 'overview'
  if (raw === 'chart') return 'overview'
  if (VALID_VIEW_SET.has(raw as ViewMode)) return raw as ViewMode
  return 'overview'
}
