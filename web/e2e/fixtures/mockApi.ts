import type { Page, Route } from '@playwright/test'

export interface MockAuthOptions {
  authenticated?: boolean
  portal?: 'admin' | 'principal'
}

const SAMPLE_MATRIX_ROWS = [
  {
    organId: 1001,
    gardenId: 2001,
    organName: '未来星教育集团',
    gardenName: '未来星第一幼儿园',
    provinceName: '浙江省',
    cityName: '杭州市',
    areaName: '西湖区',
    salesperson: '张运营',
    branchGardenQuantity: 2,
    teacherCount: 28,
    studentCount: 320,
    boundStudentCount: 260,
    healthScore: 86,
    healthTier: 'A',
    activeTeachers: 24,
    aiUseCount: 18,
    loginCount: 240,
    zhjxCount: 120,
    tysgRecordCount: 85,
    tysgPhotoCount: 620,
    tysgVideoCount: 12,
    jncPageCount: 160,
    jncAiCount: 10,
    gcjlCount: 48,
  },
  {
    organId: 1002,
    gardenId: 2002,
    organName: '向阳花托育集团',
    gardenName: '向阳花滨江园',
    provinceName: '浙江省',
    cityName: '杭州市',
    areaName: '滨江区',
    salesperson: '李运营',
    branchGardenQuantity: 1,
    teacherCount: 18,
    studentCount: 180,
    boundStudentCount: 95,
    healthScore: 22,
    healthTier: 'D',
    activeTeachers: 3,
    aiUseCount: 1,
    loginCount: 12,
    zhjxCount: 4,
    tysgRecordCount: 2,
    tysgPhotoCount: 12,
    tysgVideoCount: 0,
    jncPageCount: 0,
    jncAiCount: 0,
    gcjlCount: 1,
  },
  {
    organId: 1003,
    gardenId: 2003,
    organName: '晨曦幼教联盟',
    gardenName: '晨曦浦东园',
    provinceName: '上海市',
    cityName: '上海市',
    areaName: '浦东新区',
    salesperson: '王运营',
    branchGardenQuantity: 1,
    teacherCount: 22,
    studentCount: 240,
    boundStudentCount: 140,
    healthScore: 18,
    healthTier: 'D',
    activeTeachers: 2,
    aiUseCount: 0,
    loginCount: 8,
    zhjxCount: 2,
    tysgRecordCount: 0,
    tysgPhotoCount: 0,
    tysgVideoCount: 0,
    jncPageCount: 0,
    jncAiCount: 0,
    gcjlCount: 0,
  },
  {
    organId: 1004,
    gardenId: 2004,
    organName: '青禾幼儿园',
    gardenName: '青禾南京园',
    provinceName: '江苏省',
    cityName: '南京市',
    areaName: '鼓楼区',
    salesperson: '张运营',
    branchGardenQuantity: 1,
    teacherCount: 15,
    studentCount: 160,
    boundStudentCount: 100,
    healthScore: 25,
    healthTier: 'D',
    activeTeachers: 2,
    aiUseCount: 0,
    loginCount: 10,
    zhjxCount: 3,
    tysgRecordCount: 1,
    tysgPhotoCount: 5,
    tysgVideoCount: 0,
    jncPageCount: 0,
    jncAiCount: 0,
    gcjlCount: 1,
  },
]

const SAMPLE_TREND = Array.from({ length: 14 }, (_, i) => {
  const day = String(i + 1).padStart(2, '0')
  return {
    statPeriod: `2026-12-${day}`,
    loginCount: 180 + i * 8,
    activeTeachers: 60 + i * 2,
    zhjxCount: 90 + i * 5,
    tysgRecordCount: 50 + i * 3,
    tysgPhotoCount: 300 + i * 20,
    tysgVideoCount: 10 + i,
    jncPageCount: 70 + i * 4,
    gcjlCount: 30 + i * 2,
    aiUseCount: 25 + i * 2,
    loginOrganCount: 18 + (i % 5),
    activeOrganCount: 14 + (i % 4),
  }
})

const SAMPLE_SALESPERSON = [
  {
    salesperson: '张运营',
    totalOrgans: 12,
    activeOrgans: 9,
    tierA: 3,
    tierB: 4,
    tierC: 3,
    tierD: 2,
    loginCount: 420,
    zhjxCount: 210,
    tysgCount: 140,
    jncCount: 180,
    gcjlCount: 90,
    aiUseCount: 42,
  },
  {
    salesperson: '李运营',
    totalOrgans: 8,
    activeOrgans: 5,
    tierA: 1,
    tierB: 2,
    tierC: 2,
    tierD: 3,
    loginCount: 260,
    zhjxCount: 120,
    tysgCount: 80,
    jncCount: 95,
    gcjlCount: 45,
    aiUseCount: 18,
  },
]

const SAMPLE_FUNNEL = {
  l1TotalOrgans: 120,
  l2AuthorizedOrgans: 96,
  l3LoginOrgans: 80,
  l4ActiveOrgans: 64,
  l5DeepOrgans: 32,
}

const SAMPLE_INSIGHTS = {
  sampleCount: 120,
  activeOrgans: 64,
  globalHealthAvg: 58.4,
  activeHealthAvg: 71.2,
  totalTysgPhoto: 3200,
  totalTysgVideo: 140,
  healthySampleSize: 55,
  riskSampleSize: 35,
  healthyLoginAvg: 180,
  riskLoginAvg: 15,
  healthyZhjxAvg: 90,
  riskZhjxAvg: 5,
  healthyTysgAvg: 60,
  riskTysgAvg: 2,
  healthyJncAvg: 110,
  riskJncAvg: 3,
  healthyGcjlAvg: 45,
  riskGcjlAvg: 1,
  healthyAiAvg: 16,
  riskAiAvg: 1,
  cities: [
    { province: '浙江省', city: '杭州市', total: 40, healthyCount: 24, riskCount: 8, activeCount: 30, totalDeliverables: 1800, avgHealth: 72.5 },
    { province: '上海市', city: '上海市', total: 30, healthyCount: 14, riskCount: 10, activeCount: 18, totalDeliverables: 1200, avgHealth: 56.3 },
    { province: '江苏省', city: '南京市', total: 25, healthyCount: 11, riskCount: 9, activeCount: 16, totalDeliverables: 950, avgHealth: 54.0 },
  ],
  riskOrgans: SAMPLE_MATRIX_ROWS.filter((r) => r.healthTier === 'D'),
  benchmarkOrgans: SAMPLE_MATRIX_ROWS.filter((r) => r.healthTier === 'A'),
  scatterPoints: SAMPLE_MATRIX_ROWS.map((r) => ({
    organId: r.organId,
    gardenId: r.gardenId,
    organName: r.organName,
    gardenName: r.gardenName,
    provinceName: r.provinceName,
    cityName: r.cityName,
    salesperson: r.salesperson,
    healthScore: r.healthScore,
    healthTier: r.healthTier,
    teacherCount: r.teacherCount,
    loginCount: r.loginCount,
    zhjxCount: r.zhjxCount,
    tysgRecordCount: r.tysgRecordCount,
    jncPageCount: r.jncPageCount,
    gcjlCount: r.gcjlCount,
    aiUseCount: r.aiUseCount,
  })),
}

const SAMPLE_ACT_TREND = SAMPLE_TREND.map((t) => ({
  statPeriod: t.statPeriod,
  activeUsers: 120,
  activeTeachers: 70,
  activeParents: 50,
  avgDurationMinutes: 14.5,
  totalDurationMinutes: 1740,
}))

const SAMPLE_TEACHERS = [
  {
    teacherId: 3001,
    gardenId: 2001,
    gardenName: '未来星第一幼儿园',
    teacherName: '陈老师',
    classNames: '小一班',
    loginCount: 28,
    firstLoginTime: '2026-12-01 08:10:00',
    lastActiveTime: '2026-12-24 17:45:00',
    estimatedActiveMinutes: 180,
    realActiveMinutes: 95.5,
    zhjxCount: 16,
    tysgRecordCount: 12,
    tysgPhotoCount: 80,
    tysgVideoCount: 2,
    jncPageCount: 24,
    gcjlCount: 8,
    aiUseCount: 5,
    totalOps: 60,
    primaryAction: '观察记录',
  },
]

const SAMPLE_CLASSES = [
  {
    classId: 4001,
    className: '小一班',
    stageName: '小班',
    gardenId: 2001,
    gardenName: '未来星第一幼儿园',
    studentCount: 28,
    boundStudentCount: 24,
    teachers: [{ classId: 4001, teacherId: 3001, teacherName: '陈老师', director: 1 }],
    tysgRecordCount: 24,
    tysgGardenShareCount: 18,
    tysgHomeShareCount: 6,
    tysgPhotoCount: 180,
    tysgVideoCount: 4,
    jncPageCount: 38,
    gcjlCount: 14,
    totalOutput: 76,
  },
]

const CONTENT_SEMESTER = {
  schoolYearId: 2026,
  semesterType: 1,
  semesterLabel: '2026-2027 上学期',
  current: true,
}

const SAMPLE_JNC_STYLES = [
  { styleId: 11, styleName: '温馨成长', styleAnotherName: 'A', styleAnotherOrd: 1, recordCount: 30, gardenCount: 14, classCount: 18, studentCount: 96 },
  { styleId: 12, styleName: '自然探索', styleAnotherName: 'A', styleAnotherOrd: 2, recordCount: 24, gardenCount: 12, classCount: 15, studentCount: 78 },
  { styleId: 13, styleName: '快乐运动', recordCount: 20, gardenCount: 10, classCount: 12, studentCount: 64 },
  { styleId: 14, styleName: '艺术创想', styleAnotherName: 'B', styleAnotherOrd: 1, recordCount: 16, gardenCount: 8, classCount: 9, studentCount: 52 },
  { styleId: 15, styleName: '生活自理', recordCount: 10, gardenCount: 6, classCount: 6, studentCount: 32 },
  { styleId: 16, styleName: '阅读分享', recordCount: 8, gardenCount: 4, classCount: 5, studentCount: 24 },
]

function jncStyleUsageData() {
  const semester = {
    ...CONTENT_SEMESTER,
    totalRecords: 120,
    styledRecords: 108,
    styledRate: 90,
    gardenCount: 18,
    classCount: 24,
    styledClassCount: 21,
    studentCount: 320,
    styleCount: SAMPLE_JNC_STYLES.length,
    totalPages: 960,
    editedPages: 880,
    aiUsedPages: 420,
    pagesPerClass: 40,
    pageCompletionRate: 91.7,
    aiPageRate: 43.8,
    lastPageDate: '2026-12-24',
    penetrationRate: 15,
    classCoverageRate: 87.5,
    inSchoolClassCount: 24,
    zeroClassCount: 1,
    silentGardenCount: 2,
    weeklyPageCounts: [88, 96, 104, 112, 120, 128, 136, 176],
    prevWeeklyPageCounts: [80, 84, 90, 96, 100, 108, 112, 120],
    prevPeriodPageCount: 790,
    pageDelta: 21.5,
    styles: [
      ...SAMPLE_JNC_STYLES,
      { styleId: null, styleName: '未设置风格', recordCount: 12, gardenCount: 2, classCount: 3, studentCount: 20 },
    ],
  }
  return {
    totalRecords: 120,
    styledRecords: 108,
    styledRate: 90,
    gardenCount: 18,
    classCount: 24,
    styledClassCount: 21,
    studentCount: 320,
    styleCount: SAMPLE_JNC_STYLES.length,
    totalPages: 960,
    editedPages: 880,
    aiUsedPages: 420,
    pagesPerClass: 40,
    pageCompletionRate: 91.7,
    aiPageRate: 43.8,
    lastPageDate: '2026-12-24',
    totalGardenCount: 120,
    currentSemesterKey: '2026-1',
    semesters: [semester],
    styles: SAMPLE_JNC_STYLES,
  }
}

function moduleCoverageData(module: string) {
  const isTysg = module !== 'GCJL'
  const semester = {
    ...CONTENT_SEMESTER,
    recordCount: 680,
    gardenCount: 28,
    classCount: 12,
    perClassAvg: 56.7,
    lastRecordDate: '2026-12-24',
    prevPeriodRecordCount: 560,
    recordDelta: 21.4,
    prevPerClassAvg: 51.2,
    penetrationRate: 23.3,
    classCoverageRate: 75,
    inSchoolClassCount: 16,
    zeroClassCount: 2,
    silentGardenCount: 4,
    weeklyRecordCounts: [60, 72, 80, 88, 96, 104, 84, 96],
    prevWeeklyRecordCounts: [50, 60, 64, 70, 78, 84, 74, 80],
    studentCount: 180,
    perStudent: 3.8,
    ...(isTysg
      ? {
          inGardenRate: 64.7,
          inGardenCount: 440,
          homeCount: 240,
          teacherCount: 22,
          mediaCount: 1200,
          photoCount: 900,
          videoCount: 300,
          mediaPerRecord: 1.8,
        }
      : {
          parentVisibleCount: 560,
          parentVisibleRate: 82.4,
          aiAdoptionCount: 420,
          aiAdoptionRate: 61.8,
          strategyFullCount: 380,
          strategyRate: 55.9,
        }),
  }
  return {
    module,
    moduleName: isTysg ? '童影拾光' : '观察记录',
    recordCount: 1200,
    gardenCount: 40,
    classCount: 20,
    perClassAvg: 60,
    studentCount: 320,
    perStudent: 3.75,
    lastRecordDate: '2026-12-24',
    totalGardenCount: 120,
    currentSemesterKey: '2026-1',
    semesters: [semester],
  }
}

function jsonOk(route: Route, data: unknown) {
  return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ code: 200, msg: 'ok', data }) })
}

function jsonPage(route: Route, rows: unknown[], total = rows.length) {
  return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ code: 200, msg: 'ok', rows, total }) })
}

/** 注入登录态与离线 API Mock，覆盖全站所有核心接口 */
export async function setupMockApi(page: Page, options: MockAuthOptions = {}) {
  const { authenticated = true, portal = 'admin' } = options

  await page.addInitScript(
    ({ isAuth }) => {
      if (isAuth) {
        window.sessionStorage.setItem('dashboard.auth.token', 'e2e-mock-token')
        window.sessionStorage.setItem('dashboard.auth.token.issuedAt', String(Date.now()))
      } else {
        window.sessionStorage.clear()
        window.localStorage.removeItem('dashboard.auth.token')
        window.localStorage.removeItem('satoken')
      }
    },
    { isAuth: authenticated },
  )

  await page.route(/(\/api\/|\/evaluate\/(system|auth)\/)/, async (route) => {
    const reqUrl = new URL(route.request().url())
    const path = reqUrl.pathname.replace(/\/open$/, '')

    if (path.endsWith('/auth/pwdLogin') || path.endsWith('/auth/smsLogin') || path.endsWith('/auth/refreshToken')) {
      return jsonOk(route, 'e2e-mock-token')
    }
    if (path.endsWith('/auth/me')) {
      return jsonOk(route, {
        id: 1,
        username: 'admin',
        displayName: 'E2E 管理员',
        role: portal === 'principal' ? 'PRINCIPAL' : 'SUPER_ADMIN',
        status: 1,
        menuPermissions: [],
      })
    }
    if (path.endsWith('/auth/wxQrUrl')) {
      return jsonOk(route, { state: 'mock-state', qrUrl: 'https://data.21weixiao.com/mock-qr', expireSeconds: 300 })
    }
    if (path.endsWith('/auth/wxQrStatus')) {
      return jsonOk(route, { status: 'PENDING' })
    }
    if (path.includes('/export')) {
      return route.fulfill({
        status: 200,
        contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        headers: { 'Content-Disposition': 'attachment; filename="mock.xlsx"', 'download-filename': 'mock.xlsx' },
        body: Buffer.from('PK\x03\x04mock-xlsx'),
      })
    }
    if (path.endsWith('/salespersonSummary')) return jsonOk(route, SAMPLE_SALESPERSON)
    if (path.endsWith('/funnel')) return jsonOk(route, SAMPLE_FUNNEL)
    if (path.endsWith('/trend') && path.includes('/organ/statistics')) return jsonOk(route, SAMPLE_TREND)
    if (path.endsWith('/loginTrend')) {
      return jsonOk(route, SAMPLE_TREND.map((t) => ({ statPeriod: t.statPeriod, loginPv: t.loginCount, activeTeacherUv: t.activeTeachers })))
    }
    if (path.endsWith('/organMatrix')) return jsonPage(route, SAMPLE_MATRIX_ROWS, SAMPLE_MATRIX_ROWS.length)
    if (path.endsWith('/organMatrixRow')) return jsonOk(route, SAMPLE_MATRIX_ROWS[0])
    if (path.endsWith('/cockpitInsights')) return jsonOk(route, SAMPLE_INSIGHTS)
    if (path.endsWith('/riskDigest')) return jsonOk(route, SAMPLE_MATRIX_ROWS.filter((r) => r.healthTier === 'D'))
    if (path.endsWith('/onboarding')) {
      return jsonOk(route, {
        totalNewOrgans: 3,
        day7ActivatedRate: 66.7,
        day30FullModuleRate: 33.3,
        stalledOrganCount: 1,
        milestones: [
          { stepKey: 'class_setup', stepLabel: 'D1 建班导入', reachedCount: 3, totalCount: 3, rate: 100.0 },
          { stepKey: 'teacher_login', stepLabel: '教师首次登录', reachedCount: 2, totalCount: 3, rate: 66.7 },
          { stepKey: 'parent_bind_60', stepLabel: 'D7 家长绑定 ≥60%', reachedCount: 2, totalCount: 3, rate: 66.7 },
          { stepKey: 'first_content', stepLabel: 'D14 首条童影/观察', reachedCount: 1, totalCount: 3, rate: 33.3 },
          { stepKey: 'first_zhjx', stepLabel: 'D30 首次智慧教学', reachedCount: 1, totalCount: 3, rate: 33.3 },
        ],
        retentionCompare: [
          { dayOffset: 1, newOrganRetention: 80.0, matureOrganRetention: 85.0 },
          { dayOffset: 3, newOrganRetention: 66.7, matureOrganRetention: 82.0 },
          { dayOffset: 7, newOrganRetention: 55.0, matureOrganRetention: 79.0 },
          { dayOffset: 14, newOrganRetention: 45.0, matureOrganRetention: 76.0 },
          { dayOffset: 21, newOrganRetention: 40.0, matureOrganRetention: 74.0 },
          { dayOffset: 30, newOrganRetention: 33.3, matureOrganRetention: 72.0 },
        ],
        gardens: [
          {
            organId: 9001,
            organName: '未来星新开园',
            province: '浙江省',
            city: '杭州市',
            salesperson: '张三',
            openedAt: '2026-12-12',
            openedDays: 15,
            classSetupDone: true,
            parentBindDone: true,
            firstContentDone: true,
            firstZhjxDone: true,
            stageStatus: 'ACTIVATED',
          },
          {
            organId: 9002,
            organName: '启明星示范园',
            province: '江苏省',
            city: '苏州市',
            salesperson: '李四',
            openedAt: '2026-12-08',
            openedDays: 19,
            classSetupDone: true,
            parentBindDone: false,
            firstContentDone: false,
            firstZhjxDone: false,
            stageStatus: 'STALLED',
          },
        ],
      })
    }
    if (path.endsWith('/riskWebhook')) return jsonOk(route, { enabled: false, webhookUrl: '', configured: false })
    if (path.endsWith('/healthDelta')) return jsonOk(route, [])
    if (path.endsWith('/organBenchmark')) {
      return jsonOk(route, { organId: 1001, gardenId: 2001, cityName: '杭州市', cityAvgHealth: 72.5, citySampleSize: 40, scaleLabel: '10-29名教师', scaleAvgHealth: 66.2, scaleSampleSize: 32 })
    }
    if (path.endsWith('/periodCompare')) {
      return jsonOk(route, {
        currFunnel: SAMPLE_FUNNEL,
        prevFunnel: SAMPLE_FUNNEL,
        currInsights: SAMPLE_INSIGHTS,
        prevInsights: SAMPLE_INSIGHTS,
        currParent: { studentCount: 320, boundStudentCount: 260, bindRate: 81.3, parentVisibleRecordCount: 48, homeShareCount: 12, contentViewCount: 520, interactionCount: 80, dataStatus: 'READY' },
        prevParent: { studentCount: 310, boundStudentCount: 240, bindRate: 77.4, parentVisibleRecordCount: 40, homeShareCount: 10, contentViewCount: 450, interactionCount: 65, dataStatus: 'READY' },
        currSalespersons: SAMPLE_SALESPERSON,
        prevSalespersons: SAMPLE_SALESPERSON,
        currTrend: SAMPLE_TREND,
        prevTrend: SAMPLE_TREND,
        currActTrend: SAMPLE_ACT_TREND,
        prevActTrend: SAMPLE_ACT_TREND,
        currActSummary: { dau: 120, wau: 280, mau: 520, activeTeachers: 70, activeParents: 50, avgDurationMinutes: 14.5, onlineUserCount: 12 },
        prevActSummary: { dau: 110, wau: 260, mau: 490, activeTeachers: 65, activeParents: 45, avgDurationMinutes: 12.8, onlineUserCount: 10 },
        currRetention: { nextDayRate: 62.5, day7Rate: 48.0, day30Rate: 35.0 },
        prevRetention: { nextDayRate: 59.0, day7Rate: 45.2, day30Rate: 33.1 },
      })
    }
    if (path.endsWith('/organComparePage')) return jsonPage(route, [], 0)
    if (path.endsWith('/teachers')) return jsonPage(route, SAMPLE_TEACHERS)
    if (path.endsWith('/teacherTimeline')) return jsonOk(route, [{ actionTime: '2026-12-24 10:15:00', moduleName: '观察记录', actionType: '新增记录', title: '区域活动观察' }])
    if (path.endsWith('/parentEngagement')) {
      return jsonOk(route, { studentCount: 320, boundStudentCount: 260, bindRate: 81.3, parentVisibleRecordCount: 48, homeShareCount: 12, contentViewCount: 520, interactionCount: 80, dataStatus: 'READY', behaviorSource: 'BEHAVIOR_LOG' })
    }
    if (path.endsWith('/parentEngagementTrend')) {
      return jsonOk(route, SAMPLE_TREND.map((t) => ({ statPeriod: t.statPeriod, parentVisibleRecordCount: 12, publishedPageCount: 20, homeShareCount: 5, parentActiveCount: 38, contentViewCount: 85 })))
    }
    if (path.endsWith('/jncStyleUsage')) {
      return jsonOk(route, jncStyleUsageData())
    }
    if (path.endsWith('/moduleSemesterCoverage')) {
      return jsonOk(route, moduleCoverageData(reqUrl.searchParams.get('module') || 'TYSG'))
    }
    if (path.endsWith('/coveredGardens')) return jsonPage(route, [], 0)
    if (path.endsWith('/coveredGardenClasses')) return jsonOk(route, [])
    if (path.endsWith('/followUp')) return jsonOk(route, [])
    if (path.endsWith('/syncStatus')) return jsonOk(route, [{ syncTime: '2026-12-25 02:00:00', days: 7, durationMs: 4200, status: 'SUCCESS', operator: 'scheduler' }])
    if (path.endsWith('/principalScope')) {
      return jsonOk(route, {
        organId: 1001,
        organName: '未来星教育集团',
        defaultGardenId: 2001,
        defaultGardenName: '未来星第一幼儿园',
        roleLabel: portal === 'principal' ? '园长' : '平台预览',
        canSwitchGarden: true,
        gardens: [
          { gardenId: 2001, gardenName: '未来星第一幼儿园', cityName: '杭州市' },
          { gardenId: 2002, gardenName: '未来星第二幼儿园', cityName: '杭州市' },
        ],
      })
    }
    if (path.endsWith('/classSummary')) return jsonOk(route, SAMPLE_CLASSES)
    if (path.endsWith('/principalModuleBoard')) return jsonOk(route, { tysgTrend: [], gcjlTrend: [], jncTrend: [] })
    if (path.endsWith('/classStudents')) return jsonOk(route, [])
    if (path.endsWith('/principalGardenCompare')) return jsonOk(route, [])
    if (path.endsWith('/zhjx') || path.endsWith('/zhjxActivities') || path.endsWith('/zhjxCourses') || path.endsWith('/tysg') || path.endsWith('/jnc') || path.endsWith('/gcjl')) {
      return jsonOk(route, [])
    }
    if (path.endsWith('/zhjx/courseGardens') || path.endsWith('/zhjx/courseTeachers') || path.endsWith('/zhjx/records')) {
      return jsonPage(route, [], 0)
    }
    if (path.endsWith('/zhjx/hourly') || path.endsWith('/zhjx/contentTree')) return jsonOk(route, [])
    if (path.endsWith('/zhjx/tabCounts')) return jsonOk(route, { courseCount: 0, gardenCount: 0, teacherCount: 0, recordCount: 0 })
    if (path.endsWith('/zhjx/overview')) return jsonOk(route, { totalClicks: 120, coveredGardens: 12, activeTeachers: 28 })
    if (path.endsWith('/zhjx/hourlyHeatmap')) return jsonOk(route, { weekday: [], weekend: [], matrix: [] })
    if (path.includes('/activity/stat/summary')) {
      return jsonOk(route, { dau: 120, wau: 280, mau: 520, activeTeachers: 70, activeParents: 50, avgDurationMinutes: 14.5, onlineUserCount: 12 })
    }
    if (path.includes('/activity/stat/retention')) return jsonOk(route, { nextDayRate: 62.5, day7Rate: 48.0, day30Rate: 35.0 })
    if (path.includes('/activity/stat/trend')) return jsonOk(route, SAMPLE_ACT_TREND)
    if (path.includes('/activity/stat/hourly')) {
      return jsonOk(route, Array.from({ length: 24 }, (_, h) => ({ hour: `${String(h).padStart(2, '0')}:00`, activeUsers: h === 9 ? 48 : 10 })))
    }
    if (path.includes('/activity/stat/minuteOnline')) {
      return jsonOk(route, [{ minute: '10:00', onlineCount: 12 }, { minute: '10:01', onlineCount: 14 }])
    }
    if (path.includes('/activity/online/count')) return jsonOk(route, 12)
    if (path.includes('/activity/stat/onlineUsersPage') || path.includes('/activity/stat/activeUsers') || path.includes('/activity/stat/hourlyUsers') || path.includes('/activity/stat/gardenLoginUsersPage')) {
      return jsonPage(route, [], 0)
    }
    if (path.includes('/activity/stat/moduleHot')) {
      return jsonOk(route, [
        { appCode: 10012, bizType: 'TYSG_PUBLISH', bizName: '发布童影拾光', pv: 1840, uv: 320, avgStaySeconds: 185, wowDeltaPct: 12.4 },
        { appCode: 10005, bizType: 'COURSEWARE_VIEW', bizName: '打开课件', pv: 1520, uv: 260, avgStaySeconds: 420, wowDeltaPct: 8.1 },
        { appCode: 10010, bizType: 'GCJL_RECORD_CREATE', bizName: '新增观察记录', pv: 980, uv: 190, avgStaySeconds: 240, wowDeltaPct: -3.5 },
        { appCode: 20001, bizType: 'TYSG_TIMELINE_VIEW', bizName: '浏览童影拾光', pv: 2450, uv: 510, avgStaySeconds: 95, wowDeltaPct: 15.2 },
        { appCode: 10003, bizType: 'JNC_RECORD_VIEW', bizName: '查看成长档案', pv: 4, uv: 2, avgStaySeconds: 30, wowDeltaPct: -20.0 },
      ])
    }
    if (path.includes('/activity/stat/pageHot')) {
      return jsonOk(route, [
        { appCode: 10012, bizType: 'PAGE_VIEW', bizName: '童影首页', pv: 2100, uv: 410 },
        { appCode: 10005, bizType: 'PAGE_VIEW', bizName: '课件预览页', pv: 1200, uv: 230 },
      ])
    }
    if (path.includes('/activity/stat/onlineUsers') || path.includes('/activity/stat/gardenLoginSummary') || path.includes('/activity/stat/gardenLoginUsers') || path.includes('/activity/stat/sdkHealth')) {
      return jsonOk(route, [])
    }
    if (path.includes('/activity/heartbeat') || path.includes('/activity/leave')) return jsonOk(route, null)

    console.warn(`[mockApi] fallback response for ${path}`)
    return jsonOk(route, {})
  })
}
