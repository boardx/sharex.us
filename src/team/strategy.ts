import { getChannel } from '../channels'
import { day, type Post } from '../shared'
import type { Staff } from './types'

const name = (p: Post) => p.campaign?.trim() ?? ''
// Avoid pasting addresses, links or identifiers into editable AI briefs.
function topic(p: Post) {
  const value = name(p)
  return /^[\p{L}\p{N} ·-]{1,32}$/u.test(value) && !/\d{7,}/.test(value) ? '「' + value + '」' : '原活动'
}
const label = (p: Post) => getChannel(p.channel)?.name ?? p.channel
const page = (p: Post) => JSON.stringify([p.channel, p.destination])
const offer = (p: Post) => JSON.stringify([name(p), p.destination])
const series = (p: Post) => JSON.stringify([p.channel, name(p), p.destination])
const sum = (rows: Post[], key: 'leads' | 'sales') => rows.reduce((n, p) => n + (p[key] ?? 0), 0)
const percent = (n: number) => Math.round(100 * n) + '%'

function groups(rows: Post[], by: (p: Post) => string) {
  const buckets = new Map<string, Post[]>()
  for (const p of rows) {
    const key = by(p)
    if (!buckets.has(key)) buckets.set(key, [])
    buckets.get(key)!.push(p)
  }
  return [...buckets.values()]
}
function totals(rows: Post[]) {
  return { first: rows[0], count: rows.length, leads: sum(rows, 'leads'), sales: sum(rows, 'sales') }
}

export const strategy: Staff = {
  id: 'strategy',
  name: '商业战略师',
  mission: '找出可重复的获客路径，决定下一周内容位投向。',
  run(state, now) {
    // Due dates are planning cohorts. Conversion counters are cumulative, not event dates.
    const published = state.posts.filter((p) => p.status === 'sent' || p.status === 'done')
    const planned = state.posts.filter((p) => p.status === 'scheduled' && p.due >= now)
    const week = planned.filter((p) => p.due < now + 7 * day)
    const audience = state.profile?.audience?.trim() || state.routine?.brief.audience?.trim()
    const goal = state.profile?.goal?.trim() || state.routine?.brief.goal?.trim()
    const broad =
      !audience || /^(全部|用户|所有人|大家|大众|所有用户|所有客户|任何人|everyone|all)$/i.test(audience)
    const focus = broad || !goal
    const named = published.filter((p) => name(p) && p.destination)
    const campaigns = groups(named, name)
    const mixed = campaigns.filter((c) => new Set(c.map((p) => p.destination)).size > 1)
    const qualified = named.filter((p) => p.leads)
    const viable = groups(qualified, offer).sort((a, b) => sum(b, 'leads') - sum(a, 'leads'))
    const cycles = groups(qualified, series).sort((a, b) => sum(b, 'leads') - sum(a, 'leads'))
    const repeated = cycles.filter((rows) => {
      const dates = rows.map((p) => p.due)
      return Math.max(...dates) - Math.min(...dates) >= 7 * day
    })
    const unproven = cycles.length > 0 && !repeated.length
    const portable = viable.filter((rows) => new Set(rows.map((p) => p.channel)).size >= 2)
    const candidate = !portable.length && viable.length ? viable[0][0] : undefined

    const channels = groups(published, (p) => p.channel)
      .map(totals)
      .sort((a, b) => b.leads - a.leads)
    const leads = sum(published, 'leads')
    const primary = channels[0]
    const share = leads ? primary.leads / leads : 0
    const gap = (v: ReturnType<typeof totals>) => v.count / published.length - v.leads / leads
    const comparable =
      published.length >= 4 && leads >= 4 ? [...channels].sort((a, b) => gap(b) - gap(a)) : []
    const excess = comparable.find((c) => !c.sales && gap(c) >= 0.25)
    const recipient = comparable.at(-1)
    const lastWeeks = [0, 1, 2, 3].map(
      (i) => published.filter((p) => p.due < now - i * 7 * day && p.due >= now - (i + 1) * 7 * day).length,
    )
    const peak = Math.max(...lastWeeks)
    const overloaded = peak > 0 && week.length > peak

    // Only compare equally sized experiments on the same surface. No causal claim.
    const trials = groups(named, series)
      .map(totals)
      .filter((v) => v.count >= 2)
    // Sort ties by descending sales so identical lead counts never dominate.
    const baseline = new Map<string, ReturnType<typeof totals>>()
    let win
    for (const a of trials.sort((x, y) => x.leads - y.leads || y.sales - x.sales)) {
      const key = page(a.first) + a.count
      const b = baseline.get(key)
      if (b && a.leads > b.leads && a.sales > b.sales) {
        win = { a, b }
        break
      }
      if (!b || a.sales < b.sales) baseline.set(key, a)
    }
    const queue = new Set(
      state.posts
        .filter((p) => ['scheduled', 'manual', 'sending', 'unknown', 'draft'].includes(p.status))
        .map(name),
    )
    const dormant = groups(published.filter(name), name)
      .filter((rows) => !queue.has(name(rows[0])) && rows.every((p) => p.due <= now - 30 * day))
      .map(totals)
      .filter((v) => v.sales)
      .sort((a, b) => b.sales - a.sales)[0]

    const history = new Set(named.map(series))
    const upcoming = new Set(week.map(series))
    const challengers = week.filter((p) => p.destination && name(p) && !history.has(series(p)))
    const covered = new Set(named.filter((p) => upcoming.has(series(p))).map(page))
    const needsControl = new Set(challengers.map(page).filter((k) => !covered.has(k)))
    const control = named.filter((p) => needsControl.has(page(p))).sort((a, b) => b.due - a.due)[0]

    return [
      {
        id: 101,
        title: '明确首批买家',
        metric: '目标客群与行动',
        evidence: (broad ? '客群待细分' : '已有具体客群') + '，' + (goal ? '已设行动目标' : '缺少行动目标'),
        priority: focus ? 2 : 0,
        action: 'compose',
        next: focus
          ? '限定一种购买角色和一个可观察动作，先发一条需求验证帖。'
          : '保留目标客群和行动，下一轮只改一个卖点。',
        draft: '请根据现有产品资料，针对一种明确的购买角色写出一个工作难题，结尾仅邀请读者做一件可追踪的事。',
      },
      {
        id: 102,
        title: '分开不同落地页的实验',
        metric: '混用落地页的活动数',
        evidence: mixed.length + ' 个活动使用多个落地页，共检查 ' + campaigns.length + ' 个具名引流活动。',
        priority: mixed.length ? 2 : 0,
        action: 'tracking',
        next: mixed.length
          ? '先拆分「' + name(mixed[0][0]) + '」的页面结果。下轮用不同活动名标记各页面。'
          : '比较文案时继续保持落地页一致。',
      },
      {
        id: 103,
        title: '复测跨周获客',
        metric: '间隔至少七天仍有线索的方案',
        evidence:
          cycles.length +
          ' 组同渠道同活动同页面获得线索，其中 ' +
          repeated.length +
          ' 组计划日期相隔至少七天。',
        priority: unproven ? 2 : 0,
        action: 'compose',
        next: unproven
          ? '下周在 ' + label(cycles[0][0]) + ' 复测「' + name(cycles[0][0]) + '」，保持相同页面。'
          : '先保留同一页面，比较相隔一周的线索表现。',
        draft: '沿用上一轮客群、卖点和行动，改用另一个真实场景写一条复测稿，保留相同落地页。',
      },
      {
        id: 104,
        title: '验证渠道迁移',
        metric: '跨渠道获客方案数',
        evidence: portable.length + ' 组同活动同页面在至少两个渠道获得线索。',
        priority: candidate ? 1 : 0,
        action: 'compose',
        next: candidate
          ? '把「' + name(candidate) + '」迁移到 ' + label(candidate) + ' 之外的一个渠道，单独追踪线索。'
          : '继续按同名活动和同一页面核对跨渠道表现。',
        draft: candidate
          ? '围绕' + topic(candidate) + '的核心价值，适配第二个渠道的表达习惯，保留原行动和落地页。'
          : undefined,
      },
      {
        id: 105,
        title: '降低单渠道依赖',
        metric: '最大渠道线索占比',
        evidence: leads
          ? label(primary.first) + ' 占 ' + percent(share) + '，合计 ' + leads + ' 条线索。'
          : '暂无已交付帖的线索。',
        priority: leads >= 10 && share >= 0.8 ? 2 : 0,
        action: 'channels',
        next:
          leads >= 10 && share >= 0.8
            ? '保留主渠道，另选一个独立渠道小批验证，降低单点风险。'
            : '累计至少十条线索后，检查单一渠道是否占八成以上。',
      },
      {
        id: 106,
        title: '重新分配内容位',
        metric: '发帖份额与线索份额',
        evidence: excess
          ? label(excess.first) +
            ' 的帖子占 ' +
            percent(excess.count / published.length) +
            '，线索占 ' +
            percent(excess.leads / leads) +
            '，暂无成交。'
          : published.length + ' 条已交付帖，' + leads + ' 条线索，暂不建议调配。',
        priority: excess ? 2 : 0,
        action: 'calendar',
        next:
          excess && recipient
            ? '挪一个内容位给 ' + label(recipient.first) + ' 做对照，复核获客成本后再调整。'
            : '至少四帖、四条线索后，复查份额相差 25 个百分点且未成交的渠道。',
      },
      {
        id: 107,
        title: '核对下周人力',
        metric: '七天排期与四周峰值',
        evidence: '未来七天排期 ' + week.length + ' 条，过去四周按计划日统计的交付峰值 ' + peak + ' 条每周。',
        priority: overloaded ? 2 : 0,
        action: 'calendar',
        next: overloaded
          ? '超出历史峰值 ' + (week.length - peak) + ' 条，先确认审核人力，再决定是否顺延。'
          : '根据人工审核时间安排排期，保留突发任务余量。',
      },
      {
        id: 108,
        title: '挑选对照复测对象',
        metric: '等量实验的线索与成交',
        evidence: win
          ? '「' +
            name(win.a.first) +
            '」与「' +
            name(win.b.first) +
            '」各 ' +
            win.a.count +
            ' 帖，线索 ' +
            win.a.leads +
            ' 比 ' +
            win.b.leads +
            '，成交 ' +
            win.a.sales +
            ' 比 ' +
            win.b.sales +
            '。'
          : trials.length + ' 组至少两帖的实验，暂无双指标均领先的等量组合。',
        priority: win ? 2 : 0,
        action: 'tracking',
        next: win
          ? '核查两组计划日期和曝光差异，交换发布时间再测一次，先不扩大投入。'
          : '固定渠道和页面，每组至少发布两帖，保持样本量相同。',
      },
      {
        id: 109,
        title: '重启有成交的老活动',
        metric: '停更活动的累计订单量',
        evidence: dormant
          ? '「' +
            name(dormant.first) +
            '」累计 ' +
            dormant.sales +
            ' 笔成交，最近计划日距今已满三十天，无后续排期。'
          : '未找到停更满三十天、有成交且没有待处理内容的活动。',
        priority: dormant ? 1 : 0,
        action: 'compose',
        next: dormant
          ? '确认产品和报价仍有效，以一个新使用场景复测原活动。'
          : '每月复核停更活动，优先保留有过成交的主题。',
        draft: dormant
          ? '围绕' +
            topic(dormant.first) +
            '用一个新使用场景写复测稿。仅引用仍有效的产品事实，不沿用过期优惠。'
          : undefined,
      },
      {
        id: 110,
        title: '为新活动留出对照',
        metric: '缺少同期对照的新方案',
        evidence: control
          ? label(control) + ' 下周新活动缺少同页面历史方案作对照。'
          : '未来七天有 ' + challengers.length + ' 条新方案排期，未发现可补的历史对照。',
        priority: control ? 1 : 0,
        action: 'calendar',
        next: control
          ? '为「' + name(control) + '」留一个同期内容位，保持渠道、页面和时段可比。'
          : '在新活动旁加入同渠道、同页面的旧版本作为对照。',
      },
    ]
  },
}
