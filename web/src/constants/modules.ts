import { CSS_PALETTE, DARK_PALETTE, PALETTE } from './theme'
import type { ModuleKey, SalespersonSummaryVO } from '../types/statistics'

/**
 * 模块元数据：
 * - `cssColor` 供 DOM 内联样式使用，走 CSS 变量自动适配深浅主题；
 * - 图表 Canvas 色值统一通过 `getModulePalette(isDark)` 获取，避免静态浅色泄漏。
 */
export const MODULES: Record<ModuleKey, { label: string; short: string; cssColor: string }> = {
  zhjx: { label: '智慧教学', short: '教', cssColor: CSS_PALETTE.moduleZhjx },
  tysg: { label: '童影拾光', short: '拾', cssColor: CSS_PALETTE.moduleTysg },
  jnc: { label: '成长档案', short: '档', cssColor: CSS_PALETTE.moduleJnc },
  gcjl: { label: '观察记录', short: '观', cssColor: CSS_PALETTE.moduleGcjl },
}

/** 图表用模块色：Canvas 无法读取 CSS 变量，按深浅主题返回对应色值 */
export function getModulePalette(isDark: boolean): Record<ModuleKey, string> {
  if (isDark) {
    return {
      zhjx: DARK_PALETTE.info,
      tysg: DARK_PALETTE.success,
      jnc: DARK_PALETTE.violet,
      gcjl: DARK_PALETTE.warning,
    }
  }
  return {
    zhjx: PALETTE.info,
    tysg: PALETTE.moduleTysg,
    jnc: PALETTE.violet,
    gcjl: PALETTE.moduleGcjl,
  }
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
  10000: '运营管理后台',
  10001: '园所工作台',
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
  10000: CSS_PALETTE.brand,
  10001: CSS_PALETTE.slate,
  10002: CSS_PALETTE.teal,
  10003: CSS_PALETTE.violet,
  10004: CSS_PALETTE.warning,
  10005: CSS_PALETTE.info,
  10006: CSS_PALETTE.brand,
  10007: CSS_PALETTE.success,
  10008: CSS_PALETTE.info,
  10009: CSS_PALETTE.success,
  10010: CSS_PALETTE.warning,
  10011: CSS_PALETTE.violet,
  10012: CSS_PALETTE.success,
  10013: CSS_PALETTE.brand,
  20001: CSS_PALETTE.warning,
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
