export interface PrincipalGlossaryItem {
  term: string
  plainMeaning: string
  source: string
  formula?: string
}

/** 园长视角专属口语化数据口径词典 */
export const PRINCIPAL_GLOSSARY_ITEMS: PrincipalGlossaryItem[] = [
  {
    term: '在职教师活跃率',
    plainMeaning:
      '统计周期内至少使用过一次智慧教学、童影拾光、成长档案或观察记录的教师占全园在职教师的比例。',
    source: '全园教师档案与每日保教行为汇总',
    formula: '活跃教师人数 / 在职教师总数 × 100%',
  },
  {
    term: '家长绑定率与活跃率',
    plainMeaning:
      '已绑定微信小程序的幼儿占比反映家园覆盖面；家长活跃率反映周期内实际打开查看班级动态、成长档案的家长比例。',
    source: '幼儿家长绑定关系与小程序访问埋点',
  },
  {
    term: '实测人均活跃时长',
    plainMeaning:
      '基于老师在电脑端和小程序真实停留与操作心跳采集的平均有效使用时长，比单纯登录次数更能反映真实投入。',
    source: '前端与小程序交互心跳采集',
  },
  {
    term: '保教核心产出总量',
    plainMeaning:
      '统计周期内全园老师开展智慧教学备授课、发布童影拾光动态、制作成长档案页与撰写观察记录的总次数。',
    source: '四大保教核心应用流水',
  },
  {
    term: '园所数字化健康分',
    plainMeaning:
      '综合教师登录与活跃占比、保教模块产出、模块覆盖广度、AI 辅教与成长档案使用计算的 0~100 分参考指数，用于评估本园数字化保教常态化水平。',
    source: '园所日均健康评估模型',
  },
  {
    term: '示范班级 / 待关注班级',
    plainMeaning:
      '按班级保教产出总量横向对比：产出位居前列的班级标记为“示范班级”，周期内暂无产出的班级标记为“待关注”，便于教研重点支持。',
    source: '班级四模块保教产出实时聚合',
  },
]
