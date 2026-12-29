export interface GlossaryEntry {
  term: string
  definition: string
  formula?: string
  unit: string
  scope: string
  source: string
  note?: string
}

export interface GlossaryGroup {
  title: string
  entries: GlossaryEntry[]
}

/**
 * 全站指标口径说明的唯一来源。界面入口在顶栏「指标口径」按钮，
 * 全站各视图共用这一份数据，避免同一指标在不同面板各写一套解释。
 */
export const METRIC_GLOSSARY: GlossaryGroup[] = [
  {
    title: '产出与操作量',
    entries: [
      {
        term: '四大模块操作量（混合口径）',
        definition: '智慧教学访问次数 + 童影拾光动态条数 + 成长档案页数 + 观察记录篇数，共 4 项相加。',
        formula: 'zhjx + tysgRecord + jncPage + gcjl',
        unit: '次操作',
        scope: '所选周期 · 机构口径',
        source: 'T-1 宽表 / 实时业务表',
        note: '量纲不同（次/条/页/篇），仅用于趋势参考，不可作为同质总量对外引用；不含照片视频与 AI 调用。',
      },
      {
        term: '全部操作量（含照片视频与 AI）',
        definition: '在四大模块操作量基础上，再计入童影拾光照片、视频与智能辅教调用，共 7 项。',
        formula: 'zhjx + tysgRecord + photo + video + jncPage + gcjl + ai',
        unit: '次操作',
        scope: '所选周期 · 机构口径',
        source: '趋势明细接口',
        note: '趋势 tooltip「本期操作总计」使用此口径，数值恒大于或等于「四大模块操作量」，两者不可直接互算。',
      },
      {
        term: 'AI 调用强度（原调用渗透率）',
        definition: '每 100 次四大模块操作对应的 AI 辅教调用次数（反映调用强度，非用户覆盖率）。',
        formula: 'AI 调用次数 ÷ 四大模块操作量 × 100',
        unit: '次/百次操作',
        scope: '所选周期 · 机构口径',
        source: '每日汇总 / 实时业务表',
        note: '分母不含照片视频与 AI 调用本身；不要用「AI 调用 ÷ 全部操作量」反推，结果会偏小。',
      },
      {
        term: '健康分',
        definition:
          '按登录/活跃教师占比、模块产出、模块广度、AI 辅教与成长档案使用加权得到的规则指数，用于 A/B/C/D 分层。',
        formula: '登录/活跃教师占比 25 + 模块产出 35 + 模块广度 20 + AI 辅教 10 + 成长档案 10',
        unit: '分',
        scope: '所选周期 · 机构口径',
        source: '后端规则计算',
        note: '规则指数，非考核分；无活跃样本时会回退展示「全盘平均健康分」并改标题。',
      },
    ],
  },
  {
    title: '转化漏斗',
    entries: [
      {
        term: 'L1 建档机构',
        definition: '系统内全量建档机构。',
        unit: '家',
        scope: '当前存量',
        source: '机构主表',
      },
      {
        term: 'L2 已开通应用授权',
        definition: '存在 use_status=1 应用授权记录的机构。',
        unit: '家',
        scope: '当前存量',
        source: 'sys_biz_use_auth',
        note: '授权状态不等于账号可用；L2→L3 流失含「已授权但未激活」与「账号不可用」两类。',
      },
      {
        term: 'L3 周期内有登录',
        definition: '所选周期内有教师登录的机构。',
        unit: '家',
        scope: '所选周期',
        source: '登录日志',
      },
      {
        term: 'L4 周期内有核心业务产出',
        definition: '所选周期内有四大模块操作记录的机构。',
        unit: '家',
        scope: '所选周期',
        source: 'T-1 宽表 / 实时业务表',
      },
      {
        term: 'L5 多模块深度机构',
        definition: '所选周期内至少 2 个模块有产出的机构。',
        unit: '家',
        scope: '所选周期',
        source: 'T-1 宽表 / 实时业务表',
        note: 'L1/L2 为当前存量，L3-L5 为所选周期，跨口径转化率仅作结构参考。',
      },
    ],
  },
  {
    title: '活跃与留存',
    entries: [
      {
        term: 'DAU / WAU / MAU',
        definition: '当日 / 近 7 日 / 近 30 日有活跃行为的用户数。',
        unit: '人',
        scope: '统计日（默认今天）',
        source: '用户活跃接口',
        note: '默认取今天，与 T-1 宽表数据不同步；界面会单独标注统计日。',
      },
      {
        term: '实时在线人数',
        definition: '最近 90 秒内有有效心跳的在线用户数。',
        unit: '人',
        scope: '实时',
        source: '心跳接口',
        note: '仅在统计日为今天时有效。',
      },
      {
        term: '实测活跃时长',
        definition: '基于前端与小程序真实交互心跳及页面离开停留上报累计的活跃时长。',
        formula: 'SUM(有效交互停留秒数) ÷ 60（人均时除以周期去重活跃用户数）',
        unit: '分钟',
        scope: '所选周期',
        source: '心跳与停留实测',
        note: '未接入埋点采集前的历史日期不回溯补算，计为 0。与趋势工作台中的「估算活跃时长」不同源，后者为经验系数推算，不可作考核依据。',
      },
      {
        term: '估算活跃时长（趋势工作台）',
        definition: '按各模块操作次数乘经验系数推算的活跃时长，用于无埋点历史数据的趋势参考。',
        formula:
          '观察记录×10 + 智慧教学×2 + 童影拾光(动态×4/照片×2/视频×5) + 成长档案×5 + AI×1.5 + 登录×2（分钟），再按活跃人数平滑',
        unit: '分钟',
        scope: '所选周期 · 趋势参考',
        source: '经验系数推算（未埋点校准）',
        note: '非实测数据，仅用于趋势观察，不可作考核或对外口径引用；优先使用上方的「实测活跃时长」。',
      },
      {
        term: '人天',
        definition: '统计周期内按“单用户 × 单个活跃自然日”去重累加的活跃天数总量。',
        formula: 'SUM(各用户在统计周期内的活跃天数)',
        unit: '人天',
        scope: '所选周期 · 园所口径',
        source: '园所登录与活跃接口',
        note: '同一用户在同一天多次访问只计 1 人天，跨天或跨用户累加。',
      },
      {
        term: '次日 / 7 日 / 30 日留存率',
        definition: '基准日活跃用户在后续第 1/7/30 天仍活跃的比例。',
        unit: '%',
        scope: '基准日 + 30 天',
        source: '用户活跃接口',
      },
    ],
  },
  {
    title: '家长参与度',
    entries: [
      {
        term: '家长绑定率',
        definition: '已绑定家长的学生数占学生总数的比例。',
        formula: '已绑定学生数 ÷ 学生总数 × 100',
        unit: '%',
        scope: '所选周期 · 园所口径',
        source: '园所主数据',
      },
      {
        term: '家长端激活登录',
        definition: '周期内家长月活占已绑定家长账号数的比例。',
        formula: '家长 MAU ÷ 已绑定家长账号数 × 100',
        unit: '%',
        scope: '所选周期 · 园所口径',
        source: '家长端埋点（待接入）',
        note: '家长账号数缺失时显示「家长账号数待接入」，不会用学生数凑分母。',
      },
      {
        term: '每百生在家分享篇数',
        definition: '每百名学生在家的分享篇数，可大于 100。',
        formula: '分享篇数 ÷ 学生数 × 100',
        unit: '篇/百生',
        scope: '所选周期 · 园所口径',
        source: '童影拾光分享记录',
        note: '进度条上限展示 100，文字保留真实值。',
      },
      {
        term: '家长行为指标状态',
        definition: '内容浏览、互动等家长行为指标当前依赖埋点。',
        unit: '状态',
        scope: '全站',
        source: 'dataStatus',
        note: 'PENDING_TRACKING 时相关指标恒为 0，表示「数据待接入」，不代表家长不参与。',
      },
    ],
  },
  {
    title: '数据时效',
    entries: [
      {
        term: '经营指标（宽表）',
        definition: '机构/园所的产出、健康分、漏斗等核心指标。',
        unit: 'T-1',
        scope: '每日',
        // 历史表名 sys_organ_module_daily_stat 已映射至现用宽表 stats_organ_module_daily
        source: 'stats_organ_module_daily',
        note: '由定时任务每日同步 T-7 至 T-1，不含当天。',
      },
      {
        term: '明细与用户活跃',
        definition: '园所明细、教师行为、家长参与度、DAU 等。',
        unit: '实时/当日',
        scope: '按所选周期',
        source: '业务表实时查询',
        note: '与顶部 T-1 宽表来自不同数据源，同屏对比时需注意口径差异。',
      },
      {
        term: '顶栏「刷新于」',
        definition: '当前页面拉取数据的完成时间。',
        unit: '时间',
        scope: '本次会话',
        source: '前端',
        note: '是页面刷新时间，不是数据本身的更新时间。',
      },
    ],
  },
  {
    title: '深度运营分析（交叉渗透 / 热度 / 冷启动 / 负责人）',
    entries: [
      {
        term: '4×4 模块共现渗透率',
        definition:
          '同时使用行模块与列模块的园所数占使用行模块园所数的比例；矩阵中行表示分母（已用该模块），列表示分子（同时使用该模块）。',
        formula: '同时使用行模块与列模块的园所数 ÷ 使用行模块的园所数 × 100%',
        unit: '%',
        scope: '所选周期 · 园所口径',
        source: '园所矩阵实时聚合',
        note: '行是分母、列是分子；对角线为模块自身覆盖率，不参与缺口筛选。',
      },
      {
        term: '全用 vs 单模块健康分差',
        definition: '四模块全用园所平均健康分减去仅用单模块园所平均健康分。',
        formula: '四模块全用园所平均健康分 − 仅用单模块园所平均健康分',
        unit: '分',
        scope: '所选周期 · 园所口径',
        source: '园所矩阵实时聚合',
        note: '正值表示四模块全用园所健康度更高；单模块仅统计恰好使用 1 个模块的园所。',
      },
      {
        term: '低频功能判定阈值',
        definition: '独立用户 UV 低于当前集合 UV 中位数的 15%（下限 1），或访问量 PV 小于 5 的功能/页面。',
        formula: 'UV < max(1, 当前集合 UV 中位数 × 15%) 或 PV < 5',
        unit: '项',
        scope: '所选周期 · 按「模块 / 页面」Tab 与所属端筛选动态计算',
        source: '功能与页面热度接口',
        note: '阈值随当前所选 Tab 及所属端筛选动态变化，不是固定全站值。',
      },
      {
        term: '新园 D7 激活达标率',
        definition:
          '观察窗口内开通满 7 天，且完成建班并产生有效活跃的新开园所，占观察窗口内开通满 7 天的新开园所数的比例。',
        formula: '开通满 7 天且完成建班并活跃的新园所数 ÷ 观察窗口内开通满 7 天的新开园所数 × 100%',
        unit: '%',
        scope: '页内观察窗口（默认近 30 天）',
        source: '新园冷启动接口',
        note: '由页内「近 14/30/60/90 天」观察窗口控制，不跟随顶栏全局日期筛选。',
      },
      {
        term: '冷启动停滞预警口径',
        definition: '开通超过 7 天仍未完成建班，或开通超过 14 天四大模块零产出的新开园所。',
        unit: '所',
        scope: '页内观察窗口',
        source: '新园冷启动接口',
        note: '满足任一条件即计入冷启动停滞预警。',
      },
      {
        term: 'D 级跟进覆盖率 & 7 日回升率',
        definition:
          'D 级跟进覆盖率为已跟进 D 级园所占当前 D 级园所的比例（上限 100%）；7 日回升率为跟进后 7 日内健康分层脱离 D 级或活跃显著回升的园所占比。',
        formula:
          'min(100%, 已跟进 D 级园所数 ÷ 当前 D 级园所数 × 100%)；7 日回升率 = 跟进后 7 日内脱离 D 级或活跃显著回升的园所数 ÷ 已跟进 D 级园所数 × 100%',
        unit: '%',
        scope: '所选周期 · 负责人口径',
        source: '负责人汇总接口',
        note: '当前 D 级园所为 0 时覆盖率显示「—」；7 日回升率仅在后端有数据时展示。',
      },
    ],
  },
]
