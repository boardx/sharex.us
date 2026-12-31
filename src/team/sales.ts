import { day, type Post } from '../shared'
import type { Staff } from './types'

function qualifier(segment?: string) {
  switch (segment) {
    case 'agent':
      return '接口权限、测试环境、验收负责人'
    case 'crossborder':
      return '使用场景、兼容要求、交付地区'
    case 'consulting':
      return '待解决的问题、决策流程、期望启动时间'
    case 'saas':
      return '现有工具、协作人数、首次试用目标'
    default:
      return '目前做法、最大阻力、理想结果'
  }
}

const procurement = [
  ['数据边界', /数据边界|数据保留|data retention/i],
  ['支持范围', /支持范围|支持时段|support hours/i],
  ['退出方式', /退出方式|数据导出|data export/i],
] as const
const leads = (p: Post) => p.leads ?? 0
const orders = (p: Post) => p.sales ?? 0
const clicks = (p: Post) => p.clicks ?? 0
const inspect = (p?: Post) =>
  p ? { action: 'post' as const, postId: p.id } : { action: 'tracking' as const }

export const sales: Staff = {
  id: 'sales',
  name: '销售经理',
  mission: '核实商机，准备从需求确认到交付的销售材料。',
  run({ posts, profile }, now) {
    // Each signal summarizes post events. There are no contacts, consent records or deal stages here.
    const delivered = posts.filter((p) => p.status === 'done' || p.status === 'sent')
    const interest = delivered.filter((p) => leads(p) > 0)
    const open = interest.filter((p) => !orders(p)).sort((a, b) => leads(b) - leads(a) || b.due - a.due)
    const first = open[0]
    const questions = qualifier(profile?.segment)
    const material = posts.filter((p) => p.status !== 'cancelled' && p.status !== 'failed')
    const demos = material.filter(
      (p) =>
        /演示|诊断会|\bdemo\b/i.test(p.content) &&
        !/验收|成功标准|success criteria|acceptance criteria/i.test(p.content),
    )
    const objections = [
      {
        topic: '迁移',
        pattern: /迁移|切换成本|\bmigration\b/i,
        guide: '列出迁移前置条件、小范围验证和回退办法',
      },
      { topic: '培训', pattern: /培训|学习成本|\btraining\b/i, guide: '用一个任务写出培训步骤和需要的帮助' },
      {
        topic: '兼容',
        pattern: /兼容|适配|\bcompatibility\b/i,
        guide: '区分已验证、待验证和不支持的环境，写出自测步骤',
      },
    ]
      .map((o) => ({ ...o, hits: material.filter((p) => o.pattern.test(p.content)).length }))
      .sort((a, b) => b.hits - a.hits)[0]
    const reviews = material.filter((p) => /采购|供应商评估|procurement|vendor review/i.test(p.content))
    const gaps = reviews
      .map((p) => ({
        p,
        missing: procurement.filter(([, pattern]) => !pattern.test(p.content)).map(([name]) => name),
      }))
      .sort((a, b) => b.missing.length - a.missing.length || b.p.updated - a.p.updated)
    const missing = gaps[0]?.missing ?? []
    const lower = delivered.filter(
      (p) =>
        clicks(p) >= 10 &&
        !leads(p) &&
        !orders(p) &&
        /签约|预约|立即购买|下单|book a|buy now/i.test(p.content),
    )
    const stalled = open.filter((p) => p.due <= now - 7 * day)
    const sources = new Map<string, Set<string>>()
    for (const p of interest) {
      const name = p.campaign?.trim()
      if (!name) continue
      const group = sources.get(name) ?? new Set<string>()
      group.add(p.channel)
      sources.set(name, group)
    }
    const multi = [...sources.values()].filter((g) => g.size >= 2).length
    const won = delivered.filter((p) => orders(p) > 0).sort((a, b) => orders(b) - orders(a))
    const handoffs = new Map<string, number>()
    for (const p of delivered) {
      const name = p.campaign?.trim()
      if (name && /上手指南|交付清单|开通指南|getting started|onboarding/i.test(p.content))
        handoffs.set(name, Math.max(handoffs.get(name) ?? -Infinity, p.due))
    }
    const uncovered = new Set(
      won
        .filter((p) => p.campaign?.trim() && (handoffs.get(p.campaign.trim()) ?? -Infinity) <= p.due)
        .map((p) => p.campaign!.trim()),
    )
    return [
      {
        id: 181,
        title: '排出商机核对顺序',
        metric: '有线索且未记成交的帖子数',
        evidence: first
          ? `共 ${open.length} 条，排名首位的帖子记录 ${leads(first)} 条线索。`
          : '暂无线索待核对的已交付帖。',
        priority: first ? 2 : 0,
        next: '按来源帖在销售记录中确认负责人、有效性与订单回传状态。',
        ...inspect(first),
      },
      {
        id: 182,
        title: '准备资格判断问题',
        metric: '已有线索的来源帖数',
        evidence: `${interest.length} 条帖子记录线索。建议确认${questions}。`,
        priority: interest.length ? 1 : 0,
        next: '拟出三个可选问题，先在内部确认最低适配条件。',
        action: 'compose',
        draft: `写一份需求自查表，分别询问${questions}。不索取联系方式，给出暂时不适合的判断示例。`,
      },
      {
        id: 183,
        title: '让演示有验收标准',
        metric: '未写明验收的演示帖数',
        evidence: `${demos.length} 条演示相关文案未匹配验收关键词。`,
        priority: demos.length ? 1 : 0,
        next: '让参与者亲手完成一项操作，核对能在界面上看到的结果。不要承诺经营效果或变更交易条款。',
        action: 'compose',
        draft: '起草演示议程，先复现一项真实任务，再让参与者操作，最后核对可观察的验收标准。',
      },
      {
        id: 184,
        title: '预演采用异议',
        metric: '采用阻力主题出现次数',
        evidence: objections.hits
          ? `${objections.hits} 条文案提及${objections.topic}，尚需核实客户实际顾虑。`
          : '未匹配迁移、培训或兼容主题。',
        priority: objections.hits ? 1 : 0,
        next: objections.hits ? objections.guide : '先从获准使用的访谈中收集问题。',
        action: 'compose',
        draft: objections.hits
          ? `以疑问开头，${objections.guide}。不了解的部分列为待确认，不保证实施结果。`
          : '起草一份采用前常见问题清单，问题均作为假设。',
      },
      {
        id: 185,
        title: '补齐采购评审资料',
        metric: '单条采购说明最多缺项数',
        evidence: reviews.length
          ? `${reviews.length} 条评审文案，${missing.length ? '缺项最多的一条待补' + missing.join('、') : '每条均涉及三项'}。`
          : '暂无采购评审文案。',
        priority: reviews.length && missing.length ? 1 : 0,
        next: '先检查同一项目是否已有配套说明，交由产品和服务负责人核实可公开的内容。',
        ...inspect(gaps[0]?.p),
        draft: `整理供应商评审问答，覆盖${missing.join('、') || '数据边界、支持范围、退出方式'}。只列问题，不虚构认证或服务承诺。`,
      },
      {
        id: 186,
        title: '降低首次咨询门槛',
        metric: '高承诺邀请的零线索点击数',
        evidence: `${lower.length} 条预约或交易邀请各有至少 10 次点击且无线索或成交，合计 ${lower.reduce((n, p) => n + clicks(p), 0)} 次点击。`,
        priority: lower.length ? 2 : 0,
        next: '先确认回传正常，再把预约或购买改成免留资自评。',
        action: 'compose',
        draft: '写一张无需登记的三问自评卡，按结果给出自行尝试或自愿申请咨询的选项。',
      },
      {
        id: 187,
        title: '回看一周前的来源帖',
        metric: '排期已满七天的未记成交线索帖数',
        evidence: `${stalled.length} 条来源帖距排期已满 7 天。线索进入时间需另查。`,
        priority: stalled.length ? 2 : 0,
        next: '在销售系统核对最近沟通和跟进授权，已拒绝或未授权的记录停止联系。',
        ...inspect(stalled[0]),
        draft: '拟一份内部跟进清单，含授权状态、上次沟通、待解问题、下一步和停止联系条件。不要填写客户信息。',
      },
      {
        id: 188,
        title: '核对跨渠道商机归属',
        metric: '多渠道有线索的同名活动数',
        evidence: `${multi} 个活动在多个渠道记录线索，是否同一商机待查。`,
        priority: multi ? 2 : 0,
        next: '按活动查销售系统中的商机编号，合并前核实关联，每笔商机只指定一位跟进人。',
        action: 'tracking',
      },
      {
        id: 189,
        title: '选择成交案例访谈样本',
        metric: '单帖最高成交笔数',
        evidence: won.length
          ? `${won.length} 条帖子有订单，首位记录 ${orders(won[0])} 笔成交。`
          : '尚无成交可供复盘。',
        priority: won.length ? 1 : 0,
        next: '从已核实且同意访谈的案例中了解决策过程，另行确认引用权限。',
        ...inspect(won[0]),
        draft:
          '准备内部访谈提纲，询问决策前的替代做法、选择依据、实际效果与限制。标明引用需另获授权，不披露身份。',
      },
      {
        id: 190,
        title: '安排成交后交接',
        metric: '缺少后续上手资料的成交活动数',
        evidence: `${uncovered.size} 个具名活动的成交来源帖排期后，未见同活动已交付的上手说明。`,
        priority: uncovered.size ? 1 : 0,
        next: '先核对已有交接资料，再补齐启动步骤、完成标志和求助方式。',
        action: 'compose',
        draft:
          '拟一份上手指南，列出首次使用的准备工作、操作顺序、验收结果和遇阻时的求助路径，不填写未经核实的联系方式。',
      },
    ]
  },
}
