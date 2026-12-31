import { getChannel } from '../channels'
import { amounts, day, type Post } from '../shared'
import type { Staff } from './types'

const usd = (cents: number) => '$' + (Math.round(cents) / 100).toFixed(2)
const revenue = (p: Post) => p.revenue_cents ?? 0
const total = (rows: Post[]) => rows.reduce((n, p) => n + revenue(p), 0)
const percentage = (fraction: number) => Number((100 * fraction).toFixed(1)) + '%'

// Independent events can arrive without intermediate funnel stages. Pair each
// ratio's numerator and denominator on exactly the same set of posts.
function unitValue(rows: Post[], key: 'clicks' | 'leads') {
  const matched = rows.filter((p) => p[key])
  const count = matched.reduce((n, p) => n + (p[key] ?? 0), 0)
  return { count, value: count ? total(matched) / count : 0 }
}

export const finance: Staff = {
  id: 'finance',
  name: '财务分析师',
  mission: '核对工作区成交额，测算可承受的获客成本与月费。',
  run(state, now) {
    const reported = state.posts.filter((p) => p.status === 'done' || p.status === 'sent')
    const pending = state.posts
      .filter((p) => (p.status === 'unknown' || p.status === 'manual') && revenue(p) > 0)
      .sort((a, b) => revenue(b) - revenue(a))
    const gross = total(reported)
    const hold = total(pending)
    const orders = reported.reduce((n, p) => n + (p.sales ?? 0), 0)
    const observed = gross > 0 && orders > 0
    const perClick = unitValue(reported, 'clicks')
    const perLead = unitValue(reported, 'leads')
    const sorted = reported.map(revenue).sort((a, b) => a - b)
    const n = sorted.length
    const median = n ? (sorted[Math.floor(n / 2)] + sorted[Math.floor((n - 1) / 2)]) / 2 : 0

    // Compare against the monthly catalogue, never an invoice or a charge.
    const plan = state.billing?.plan ?? state.profile?.plan ?? 'Solo'
    const monthly = amounts[plan]
    const reference = plan + ' 参考月费 ' + usd(monthly)
    const recent = reported.filter((p) => p.due >= now - 30 * day && p.due <= now)
    const recentValue = total(recent)
    const required = observed ? Math.ceil((2 * monthly * orders) / gross) : 0

    const byChannel = new Map<string, number>()
    for (const p of reported) byChannel.set(p.channel, (byChannel.get(p.channel) ?? 0) + revenue(p))
    const largest = [...byChannel].sort((a, b) => b[1] - a[1])[0]
    const unmatched = total(reported.filter((p) => !p.clicks))
    return [
      {
        id: 111,
        title: '核对成交额差异',
        metric: '待核金额占全部登记金额的比例',
        evidence: hold
          ? '暂未计入 ' +
            usd(hold) +
            '，占登记金额 ' +
            percentage(hold / (gross + hold)) +
            '。按交付记录纳入测算 ' +
            usd(gross) +
            '。'
          : '已交付帖关联 ' + usd(gross) + '，暂无待核金额。',
        priority: pending.length ? 2 : 0,
        ...(pending.length
          ? { action: 'post' as const, postId: pending[0].id }
          : { action: 'tracking' as const }),
        next: pending.length
          ? '先将差额最大帖子的订单号和金额对到账单，另查平台回执，避免重复登记。'
          : '继续按订单号去重，避免手工和接口重复登记。',
      },
      {
        id: 112,
        title: '核对每笔成交均价',
        metric: '工作区平均订单金额',
        evidence: observed
          ? orders + ' 笔成交合计 ' + usd(gross) + '，平均每笔 ' + usd(gross / orders) + '。'
          : '尚无可计算均价的已交付订单。',
        priority: observed ? 1 : 0,
        action: 'tracking',
        next: observed
          ? '对照实际收款和退单，核实大额订单是否抬高均价。'
          : '先将已核实的订单及美元金额登记到对应帖子。',
      },
      {
        id: 113,
        title: '估算点击价值',
        metric: '每次记录点击对应的成交额',
        evidence: perClick.count
          ? perClick.count + ' 次点击，按有点击的帖子计算，每次对应 ' + usd(perClick.value) + '。'
          : '没有可配对的点击记录。',
        priority: perClick.count ? 1 : 0,
        action: 'tracking',
        next: '剔除预览与重复访问，再按实际贡献率折算可承受的单次点击成本。',
      },
      {
        id: 114,
        title: '估算线索价值',
        metric: '每条记录线索对应的成交额',
        evidence: perLead.count
          ? perLead.count + ' 条线索，按有线索的帖子计算，每条对应 ' + usd(perLead.value) + '。'
          : '没有可配对的线索记录。',
        priority: perLead.count ? 1 : 0,
        action: 'tracking',
        next: '抽查线索与订单的对应关系，扣除履约和跟进成本后再设线索采购上限。',
      },
      {
        id: 115,
        title: '检验典型帖的产出',
        metric: '单帖成交额中位数',
        evidence: n
          ? n + ' 条已交付帖，含零成交，单帖中位数 ' + usd(median) + '，均值 ' + usd(gross / n) + '。'
          : '暂无已交付帖子。',
        priority: gross && median < gross / n / 2 ? 1 : 0,
        action: 'tracking',
        next: '用中位数做基础预算，另外核算少数高额帖子是否值得复投。',
      },
      {
        id: 116,
        title: '测算月费覆盖门槛',
        metric: '覆盖参考月费所需贡献率',
        evidence:
          reference +
          '。近三十天计划的已交付帖累计成交 ' +
          usd(recentValue) +
          (recentValue ? '，需贡献率约 ' + percentage(monthly / recentValue) + '。' : '，暂无法测算。'),
        priority: !recentValue ? 0 : recentValue < monthly ? 2 : 1,
        action: 'tracking',
        next:
          recentValue && recentValue < monthly
            ? '这批帖子的成交总额尚低于参考月费。核实回款周期再决定投入。'
            : '从订单扣掉直接变动成本，用实际贡献率对照。此处按计划日选帖，非当月回款。',
      },
      {
        id: 117,
        title: '反推月度订单目标',
        metric: '覆盖一个月工具费的订单量',
        evidence:
          reference +
          (observed ? '，假设贡献率 50% 且均价不变，每月至少 ' + required + ' 笔。' : '，缺少订单均价。'),
        priority: observed ? 1 : 0,
        action: 'billing',
        next: '核对适用档位。用真实单笔贡献重算，另列固定人工和其他开支。',
      },
      {
        id: 118,
        title: '模拟最大渠道中断',
        metric: '剔除头部来源后的成交额',
        evidence: gross
          ? '若移除 ' +
            (getChannel(largest[0])?.name ?? largest[0]) +
            ' 对应的 ' +
            usd(largest[1]) +
            '，其余渠道合计 ' +
            usd(gross - largest[1]) +
            '。'
          : '尚无可拆分的渠道成交。',
        priority: gross && largest[1] * 2 >= gross ? 1 : 0,
        action: 'channels',
        next: '按其余渠道的成交能力准备备用获客安排，避免预算依赖单一来源。',
      },
      {
        id: 119,
        title: '模拟折扣所需增量',
        metric: '九折维持原成交额的额外订单',
        evidence: observed
          ? '以 ' + orders + ' 笔为基准，均价打九折需至少多 ' + Math.ceil(orders / 9) + ' 笔才能保住总额。'
          : '缺少有金额的订单样本。',
        priority: observed ? 1 : 0,
        action: 'tracking',
        next: '先验算折扣后的单笔毛利。只有增量订单足以弥补让利时才考虑测试。',
      },
      {
        id: 120,
        title: '核实无点击的订单来源',
        metric: '无点击帖关联金额占比',
        evidence: gross
          ? '未记录点击的帖子关联 ' +
            usd(unmatched) +
            '，占工作区成交额 ' +
            percentage(unmatched / gross) +
            '。'
          : '暂无成交额可核对。',
        priority: unmatched ? 2 : 0,
        action: 'tracking',
        next: unmatched
          ? '对照订单来源，区分线下成交与漏记点击，暂不归功于链接引流。'
          : '保留订单来源凭据，抽查跳转与归因是否一致。',
      },
    ]
  },
}
