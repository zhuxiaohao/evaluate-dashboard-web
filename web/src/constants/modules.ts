import { PALETTE } from './theme'
import type { ModuleKey, SalespersonSummaryVO } from '../types/statistics'

export const MODULES: Record<ModuleKey, { label: string; short: string; color: string }> = {
  zhjx: { label: '智慧教学', short: '教', color: PALETTE.info },
  tysg: { label: '童影拾光', short: '拾', color: PALETTE.moduleTysg },
  jnc: { label: '成长档案', short: '档', color: PALETTE.violet },
  gcjl: { label: '观察记录', short: '观', color: PALETTE.moduleGcjl },
}

export const MODULE_KEYS = Object.keys(MODULES) as ModuleKey[]

export const SUMMARY_COUNT_KEYS: Record<ModuleKey, keyof SalespersonSummaryVO> = {
  zhjx: 'zhjxCount',
  tysg: 'tysgCount',
  jnc: 'jncCount',
  gcjl: 'gcjlCount',
}

export const APP_LABEL_MAP: Record<number, string> = {
  0: '家长端 / 其他',
  10000: '智慧教育管理后台',
  10001: '智慧教育平台',
  10002: '备授课',
  10003: '成长档案',
  10004: '园本库',
  10005: '智慧教学',
  10006: '公共资源',
  10007: '评估评价（专业版）',
  10008: '园本课程',
  10009: '评估评价（极速版）',
  10010: '观察记录',
  10011: '思维课程',
  10012: '童影拾光',
  10013: 'AI教学助手',
  20001: '家长端',
}

export const APP_COLOR_MAP: Record<number, string> = {
  10000: PALETTE.brand,
  10001: PALETTE.slate,
  10002: PALETTE.teal,
  10003: PALETTE.violet,
  10004: PALETTE.warning,
  10005: PALETTE.info,
  10006: PALETTE.brand,
  10007: PALETTE.success,
  10008: PALETTE.info,
  10009: PALETTE.success,
  10010: PALETTE.moduleGcjl,
  10011: PALETTE.violet,
  10012: PALETTE.moduleTysg,
  10013: PALETTE.brand,
  20001: PALETTE.warning,
}

export const BIZ_TYPE_LABELS: Record<string, string> = {
  COURSE_VIEW: '课程简介',
  GRADE_SELECT: '切换年段',
  THEME_VIEW: '主题查看',
  MODULE_VIEW: '查看板块',
  ACTIVITY_VIEW: '活动详情',
  COURSEWARE_VIEW: '打开课件',
  COURSEWARE_DOWNLOAD: '下载资源',
  ACTIVITY_FAVORITE: '收藏活动',
  ACTIVITY_PREPARE: '加入备课',
  THEME_INTRO_VIEW: '主题简介',
  MODULE_INTRO_VIEW: '板块简介',
  THEME_DOWNLOAD: '下载主题资料',
  ZHJX_DURATION: '课件停留',
  PAGE_VIEW: '页面访问',
  PAGE_DURATION: '页面停留',
  PAGE_LEAVE: '离开结算',
  LOGIN_ENTER: '进入系统',
  PARENT_LOGIN: '家长登录',
  GCJL_RECORD_CREATE: '新增观察记录',
  GCJL_RECORD_VIEW: '查看观察记录',
  JNC_RECORD_VIEW: '查看成长档案',
  JNC_RECORD_DOWNLOAD: '下载成长档案',
  TYSG_PUBLISH: '发布童影拾光',
  TYSG_TIMELINE_VIEW: '浏览童影拾光',
}
