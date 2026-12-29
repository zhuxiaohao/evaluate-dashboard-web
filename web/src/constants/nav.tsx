import type { ReactNode } from 'react'
import {
  AlertOutlined,
  AppstoreOutlined,
  BlockOutlined,
  CloudSyncOutlined,
  DesktopOutlined,
  EnvironmentOutlined,
  FireOutlined,
  FundOutlined,
  IdcardOutlined,
  RocketOutlined,
  SafetyOutlined,
  SolutionOutlined,
  SwapOutlined,
  TableOutlined,
  TeamOutlined,
  UserOutlined,
  DeploymentUnitOutlined,
} from '@ant-design/icons'

export const ENABLE_ONBOARDING_VIEW = true

/** 全站左侧分组导航视图键 */
export type ViewMode =
  | 'overview'
  | 'compare'
  | 'content'
  | 'zhjx'
  | 'crossModule'
  | 'featureHot'
  | 'activity'
  | 'gardenLogin'
  | 'parent'
  | 'region'
  | 'detail'
  | 'risk'
  | 'onboarding'
  | 'ownerBoard'
  | 'screen'
  | 'ops'
  | 'userManage'

/** 单个导航菜单项定义 */
export interface NavItemConfig {
  key: ViewMode
  label: string
  tooltip: string
  /** 除视图键/标签/说明外的额外命令面板搜索关键词 */
  keywords?: string
  icon: ReactNode
}

/** 左侧分组导航组定义 */
export interface NavGroupConfig {
  key: string
  title: string
  items: NavItemConfig[]
}

/** 导航图标与分组配置（5 组 17 项，全部基于真实后端接口） */
export const NAV_GROUPS: NavGroupConfig[] = [
  {
    key: 'overviewGroup',
    title: '全局概览',
    items: [
      {
        key: 'overview',
        label: '运营总览',
        tooltip: '全盘核心指标、四大模块概况、趋势与生命周期漏斗',
        icon: <AppstoreOutlined />,
      },
      {
        key: 'compare',
        label: '周期数据对比',
        tooltip: '全模块同比、环比与自定义周期对比',
        icon: <SwapOutlined />,
      },
    ],
  },
  {
    key: 'modulesGroup',
    title: '核心模块使用分析',
    items: [
      {
        key: 'content',
        label: '四模块全景分析',
        tooltip: '童影拾光/观察记录/成长档案学期覆盖与分园四模块产出对比（智慧教学已独立下钻）',
        icon: <BlockOutlined />,
      },
      {
        key: 'zhjx',
        label: '智慧教学分析',
        tooltip: '智慧教学课程/主题/活动下钻、热榜与六维能力雷达',
        keywords: 'zhjx 智慧教学 课程 主题 活动 授课 雷达 六维',
        icon: <FundOutlined />,
      },
      {
        key: 'crossModule',
        label: '四模块交叉渗透',
        tooltip: '4×4 共现渗透矩阵、模块数量分布与精准推广名单',
        icon: <DeploymentUnitOutlined />,
      },
      {
        key: 'featureHot',
        label: '功能热度榜',
        tooltip: '模块与页面访问热度排行及低频功能诊断',
        icon: <FireOutlined />,
      },
    ],
  },
  {
    key: 'usersGroup',
    title: '用户与家校参与',
    items: [
      {
        key: 'activity',
        label: '用户活跃与留存',
        tooltip: '日活/月活 (DAU/MAU)、留存率、分时活跃与实时在线',
        icon: <UserOutlined />,
      },
      {
        key: 'gardenLogin',
        label: '园所登录与活跃',
        tooltip: '各园所教师与家长活跃覆盖、人天与脱敏名单',
        icon: <IdcardOutlined />,
      },
      {
        key: 'parent',
        label: '家长参与分析',
        tooltip: '家长绑定率、可见记录、成长档案与分享',
        icon: <TeamOutlined />,
      },
    ],
  },
  {
    key: 'gardensGroup',
    title: '园所与区域诊断',
    items: [
      {
        key: 'region',
        label: '区域分析',
        tooltip: '省市区域运营表现排行、地图热力与下钻筛选',
        icon: <EnvironmentOutlined />,
      },
      {
        key: 'detail',
        label: '园所明细台账',
        tooltip: '逐园核对健康分、登录与四模块产出',
        icon: <TableOutlined />,
      },
      {
        key: 'risk',
        label: '风险预警与诊断',
        tooltip: 'C/D 预警、健康象限诊断、健康分变动与推送规则',
        icon: <AlertOutlined />,
      },
      ...(ENABLE_ONBOARDING_VIEW
        ? [
            {
              key: 'onboarding' as const,
              label: '新园冷启动',
              tooltip: '新开通园所 30 天激活里程碑、留存对比与停滞预警',
              icon: <RocketOutlined />,
            },
          ]
        : []),
      {
        key: 'ownerBoard',
        label: '运营负责人看板',
        tooltip: '负责人名下园所健康分层、四模块产出与 D 级跟进覆盖',
        icon: <SolutionOutlined />,
      },
    ],
  },
  {
    key: 'systemGroup',
    title: '大屏与系统管理',
    items: [
      {
        key: 'screen',
        label: '运营大屏',
        tooltip: '全屏深色投屏查看全盘运营态势',
        icon: <DesktopOutlined />,
      },
      {
        key: 'ops',
        label: '数据同步与运维',
        tooltip: '日汇总同步状态、手动补算、时效与采集健康',
        icon: <CloudSyncOutlined />,
      },
      {
        key: 'userManage',
        label: '账号与权限管理',
        tooltip: '开通独立账号、启停状态管理与分组菜单权限配置',
        keywords: '用户 账号 权限 菜单 管理员 开通 密码',
        icon: <SafetyOutlined />,
      },
    ],
  },
]

const VALID_VIEW_SET = new Set<ViewMode>([
  'overview',
  'compare',
  'content',
  'zhjx',
  'crossModule',
  'featureHot',
  'activity',
  'gardenLogin',
  'parent',
  'region',
  'detail',
  'risk',
  ...(ENABLE_ONBOARDING_VIEW ? (['onboarding'] as ViewMode[]) : []),
  'ownerBoard',
  'screen',
  'ops',
  'userManage',
])

/** 视图键中文标签映射（用于埋点与页面展示） */
export const VIEW_LABELS: Record<ViewMode, string> = {
  overview: '运营总览',
  compare: '周期数据对比',
  content: '四模块全景分析',
  zhjx: '智慧教学分析',
  crossModule: '四模块交叉渗透',
  featureHot: '功能热度榜',
  activity: '用户活跃与留存',
  gardenLogin: '园所登录与活跃',
  parent: '家长参与分析',
  region: '区域分析',
  detail: '园所明细台账',
  risk: '风险预警与诊断',
  onboarding: '新园冷启动',
  ownerBoard: '运营负责人看板',
  screen: '运营大屏',
  ops: '数据同步与运维',
  userManage: '账号与权限管理',
}

/** 单视图支持的全局筛选维度（false 表示该视图不消费此筛选，界面隐藏且不计入已生效条件） */
export interface ViewFilterCapabilities {
  dateRange: boolean
  timeUnit: boolean
  healthTier: boolean
}

/** 仅园所明细矩阵与运营大屏消费全局健康等级筛选（与 useUrlFilterSync.effectiveHealthTier 共用判定） */
export function supportsHealthTier(viewMode: ViewMode): boolean {
  return viewMode === 'detail' || viewMode === 'screen'
}

const DEFAULT_FILTER_CAPABILITIES: ViewFilterCapabilities = {
  dateRange: true,
  timeUnit: true,
  healthTier: false,
}

/** 按视图声明的筛选能力矩阵（默认不展示健康等级，仅支持该维度的视图显式开启） */
export const VIEW_FILTER_CAPABILITIES: Record<ViewMode, ViewFilterCapabilities> = {
  overview: { ...DEFAULT_FILTER_CAPABILITIES },
  compare: { ...DEFAULT_FILTER_CAPABILITIES },
  content: { ...DEFAULT_FILTER_CAPABILITIES },
  zhjx: { ...DEFAULT_FILTER_CAPABILITIES },
  crossModule: { ...DEFAULT_FILTER_CAPABILITIES },
  featureHot: { ...DEFAULT_FILTER_CAPABILITIES, timeUnit: false },
  activity: { ...DEFAULT_FILTER_CAPABILITIES },
  gardenLogin: { ...DEFAULT_FILTER_CAPABILITIES },
  parent: { ...DEFAULT_FILTER_CAPABILITIES },
  region: { ...DEFAULT_FILTER_CAPABILITIES },
  detail: { ...DEFAULT_FILTER_CAPABILITIES, healthTier: supportsHealthTier('detail') },
  risk: { ...DEFAULT_FILTER_CAPABILITIES },
  onboarding: { dateRange: false, timeUnit: false, healthTier: false },
  ownerBoard: { ...DEFAULT_FILTER_CAPABILITIES, timeUnit: false },
  screen: { ...DEFAULT_FILTER_CAPABILITIES, healthTier: supportsHealthTier('screen') },
  ops: { ...DEFAULT_FILTER_CAPABILITIES },
  userManage: { dateRange: false, timeUnit: false, healthTier: false },
}

/** 解析 URL 中的 view 参数，兼容历史 chart 深链并默认落在运营总览 */
export function resolveViewMode(raw?: string | null): ViewMode {
  if (!raw) return 'overview'
  if (raw === 'chart') return 'overview'
  if (VALID_VIEW_SET.has(raw as ViewMode)) return raw as ViewMode
  return 'overview'
}
