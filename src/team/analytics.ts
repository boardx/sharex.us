import { day, type Post } from '../shared'
import type { Staff } from './types'

const clicks = (p: Post) => p.clicks ?? 0
const leads = (p: Post) => p.leads ?? 0
const excessLeads = (p: Post) => !!p.destination && leads(p) > clicks(p)
const excessSales = (p: Post) => (p.sales ?? 0) > leads(p)
const label = (s: string) => s.normalize('NFKC').trim().replace(/\s+/g, ' ').toLowerCase()

// Match attribution() in gtm.ts. User-defined utm_content survives the redirect.
function redirectConflict(post: Post) {
  if (!post.destination) return false
  try {
    const params = new URL(post.destination).searchParams
    return Object.entries({
      utm_source: post.channel,
      utm_medium: 'social',
      utm_campaign: post.campaign || 'sharex',
      sx_post: post.id,
    }).some(([name, expected]) => {
      const values = params.getAll(name)
      return values.length > 1 || values.some((v) => v !== expected)
    })
  } catch {
    return true
  }
}

type Pair = { early: Post; late: Post }

// At most one recent contrast per group, chosen by schedule before looking at outcomes.
function comparisons(posts: Post[]) {
  const groups = new Map<string, Post[]>()
  for (const p of posts) {
    if (!p.campaign?.trim() || !p.content.trim()) continue
    const key = JSON.stringify([p.campaign, p.channel, p.destination])
    const group = groups.get(key) ?? []
    group.push(p)
    groups.set(key, group)
  }
  const pairs: Pair[] = []
  for (const group of groups.values()) {
    group.sort((a, b) => b.due - a.due || a.id.localeCompare(b.id))
    // A block of identical copy only needs its most recent earlier distinct neighbor.
    const copies = group.map((p) => label(p.content))
    for (let i = 0; i < group.length - 1; i++) {
      const late = group[i],
        early = group[i + 1]
      if (late.due > early.due && late.due - early.due <= 7 * day && copies[i] !== copies[i + 1]) {
        pairs.push({ early, late })
        break
      }
    }
  }
  return pairs.sort((a, b) => b.late.due - a.late.due || a.late.id.localeCompare(b.late.id))
}

// Future fixed-horizon, equal-size independent Bernoulli arms. Two-sided alpha .05, power .80.
// The observed events are not independent people. Their ratio is only a planning assumption.
function perArm(p: number) {
  const q = p + 0.02,
    mid = (p + q) / 2
  return Math.ceil(
    (1.96 * Math.sqrt(2 * mid * (1 - mid)) + 0.84 * Math.sqrt(p * (1 - p) + q * (1 - q))) ** 2 / 0.02 ** 2,
  )
}

export const analytics: Staff = {
  id: 'analytics',
  name: '增长数据分析师',
  mission: '核对归因口径，区分观察差异与可验证的实验效果。',
  run({ posts }, now) {
    const delivered = posts.filter((p) => p.status === 'sent' || p.status === 'done')
    const linked = delivered.filter((p) => p.destination)
    const names = new Map<string, Set<string>>()
    for (const p of linked) {
      if (!p.campaign?.trim()) continue
      const key = label(p.campaign)
      const group = names.get(key) ?? new Set<string>()
      group.add(p.campaign)
      names.set(key, group)
    }
    const split = [...names.values()].filter((g) => g.size > 1).length
    const conflicts = posts.filter((p) => !['cancelled', 'failed'].includes(p.status) && redirectConflict(p))
    const badLead = delivered.filter(excessLeads),
      badSale = delivered.filter(excessSales)
    const firstBad = badLead[0] ?? badSale[0]
    const uncertain = posts.filter(
      (p) => ['manual', 'unknown', 'sending'].includes(p.status) && (clicks(p) || leads(p) || p.sales),
    )
    const eligible = linked.filter(
      (p) => p.due <= now - 7 * day && clicks(p) > 0 && !excessLeads(p) && !excessSales(p),
    )
    const n = eligible.reduce((sum, p) => sum + clicks(p), 0)
    const total = eligible.reduce((sum, p) => sum + leads(p), 0)
    const rate = n ? total / n : 0
    const pairs = comparisons(eligible)
    const recent = pairs[0]
    const early = recent && clicks(recent.early),
      late = recent && clicks(recent.late)
    const imbalance = recent ? Math.max(early, late) / Math.min(early, late) : 0
    const diff = recent
      ? Math.round(1000 * (leads(recent.late) / late - leads(recent.early) / early)) / 10
      : 0
    const plan = n >= 100 && rate >= 0.01 && rate <= 0.97
    return [
      {
        id: 191,
        title: '核对追踪覆盖',
        metric: '已交付帖链接覆盖率',
        evidence: delivered.length
          ? `${linked.length} / ${delivered.length} 条已交付帖配置专属跳转，覆盖 ${((linked.length * 100) / delivered.length).toFixed(1)}%。`
          : '暂无已确认交付的帖子。',
        priority: linked.length < delivered.length ? 1 : 0,
        next: '对允许外链的获客内容补充 HTTPS 落地页。无链接内容另按线索来源统计。',
        action: 'compose',
        draft: '准备一条带单一到站目标的内容，发布前在落地页字段填入已核验的 HTTPS 地址。',
      },
      {
        id: 192,
        title: '合并拆分的归因标签',
        metric: '活动标签近似组数',
        evidence: `${split} 组活动仅在大小写、字符形式或空白上有差异。`,
        priority: split ? 1 : 0,
        next: '按活动分组，核实是否同一项目。仅在分析副本中合并确认过的标签。',
        action: 'tracking',
      },
      {
        id: 193,
        title: '排查跳转参数冲突',
        metric: '落地页参数冲突帖数',
        evidence: `${conflicts.length} 条文案的落地页无法解析或已有来源参数会被替换。`,
        priority: conflicts.length ? 2 : 0,
        next: '核对来源、媒介、活动和 sx_post 参数，保留自定义 utm_content，重发前先检查落地页。',
        ...(conflicts.length
          ? { action: 'post' as const, postId: conflicts[0].id }
          : { action: 'tracking' as const }),
      },
      {
        id: 194,
        title: '逐帖检查漏斗倒挂',
        metric: '跨阶段计数异常帖数',
        evidence: `${badLead.length} 条链接帖的线索多于点击，${badSale.length} 条交付帖的成交多于线索。`,
        priority: firstBad ? 2 : 0,
        next: '按订单和线索事件编号核对直购、线下补录及重复回传。确认原因后再做比较。',
        ...(firstBad ? { action: 'post' as const, postId: firstBad.id } : { action: 'tracking' as const }),
      },
      {
        id: 195,
        title: '隔离交付未确认的事件',
        metric: '有事件但未确认交付的帖子数',
        evidence: `${uncertain.length} 条帖子已有点击、线索或成交，尚未计入已交付样本。`,
        priority: uncertain.length ? 2 : 0,
        next: '对照平台回执及线下登记记录。核实是否已发布，避免重复提交。',
        ...(uncertain.length
          ? { action: 'post' as const, postId: uncertain[0].id }
          : { action: 'tracking' as const }),
      },
      {
        id: 196,
        title: '按点击量计算观察基线',
        metric: '累计线索事件与点击请求之比',
        evidence: n
          ? `${eligible.length} 条合格帖累计线索 / 点击为 ${total} / ${n}，合计 ${(100 * rate).toFixed(1)}%。`
          : '没有排期已满 7 天且有可用点击的样本。',
        priority: n ? 1 : 0,
        next: '仅纳入排期已满 7 天、有点击且计数未倒挂的已交付链接帖。用独立访客数据另算人数转化率。',
        action: 'tracking',
      },
      {
        id: 197,
        title: '筛选相近排期的文案对',
        metric: '可观察的同条件文案组数',
        evidence: `${pairs.length} 组已满 7 天的具名活动匹配同渠道、同落地页、相邻排期相差不超过 7 天的不同文案。`,
        priority: eligible.length >= 2 && !recent ? 1 : 0,
        next: '每组只取最近一对。下一轮固定受众与统计窗口，仅改变一个文案因素。',
        action: 'tracking',
      },
      {
        id: 198,
        title: '标记点击量悬殊的样本',
        metric: '最近对照两帖的点击量倍数',
        evidence: recent
          ? `最近一对分别有 ${early}、${late} 次点击，较高值与较低值之比${imbalance < 4 && imbalance >= 3.95 ? '不足 4' : '约为 ' + imbalance.toFixed(1)} 倍。`
          : '尚无可比点击样本。',
        priority: imbalance >= 4 ? 2 : 0,
        next: '两帖点击量比达到四倍时先核对曝光和观察时长。点击比无法证明访客分配是否均匀。',
        action: 'tracking',
      },
      {
        id: 199,
        title: '复算两条文案的观察差值',
        metric: '后帖与前帖线索点击比之差',
        evidence: recent
          ? `最近一对的后帖 ${leads(recent.late)}/${late}，前帖 ${leads(recent.early)}/${early}，相差 ${diff > 0 ? '+' : ''}${diff.toFixed(1)} 个百分点。`
          : '暂无可供比较的文案对。',
        priority: recent ? 1 : 0,
        next: '这里只比较累计事件比。未随机分流且曝光时间可能不同，不能据此判断因果。',
        ...(recent ? { action: 'post' as const, postId: recent.late.id } : { action: 'tracking' as const }),
      },
      {
        id: 200,
        title: '规划下一次随机实验',
        metric: '目标提升两个百分点的每组样本量',
        evidence: plan
          ? `假设基线为 ${(rate * 100).toFixed(1)}%，检测提升 2 个百分点，每组约需 ${perArm(rate)} 名独立访客。`
          : `现有合格点击 ${n} 次。先积累至少 100 次点击并核实基线在 1% 到 97% 之间。`,
        priority: plan ? 1 : 0,
        next: '用独立访客的真实基线复算。按人随机等分、每人只计一次，预设双侧显著性水平 5% 和检验功效 80%，到样本量再评估。',
        action: 'tracking',
      },
    ]
  },
}
