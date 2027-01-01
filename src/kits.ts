import type { BuyerAuditReport } from './buyer/types'
import { getChannel } from './channels'
import { amounts, type Post, type State } from './shared'

export const landingCaptureSnippet = `<!-- 放在客户落地页：捕获 sx_post 并写入隐藏表单字段，不存第三方 Cookie -->
<script>
(() => {
  const id = new URLSearchParams(location.search).get('sx_post');
  if (id && /^[0-9a-f-]{36}$/i.test(id)) sessionStorage.setItem('sx_post', id);
  const saved = sessionStorage.getItem('sx_post');
  if (!saved) return;
  document.querySelectorAll('form').forEach((form) => {
    if (form.querySelector('input[name="sx_post"]')) return;
    const input = Object.assign(document.createElement('input'), {
      type: 'hidden', name: 'sx_post', value: saved,
    });
    form.appendChild(input);
  });
})();
</script>`

export const serverEventSnippet = `// 服务端核实表单或订单后回传（切勿在浏览器前端暴露 SHAREX_EVENT_KEY）
await fetch('https://sharex.us/api/events', {
  method: 'POST',
  headers: {
    Authorization: 'Bearer ' + process.env.SHAREX_EVENT_KEY,
    'Content-Type': 'application/json',
  },
  body: JSON.stringify({
    postId: req.body.sx_post,
    eventId: 'sale:' + verifiedOrder.id, // 工作区内幂等去重，不含姓名邮箱
    type: 'sale',
    valueCents: verifiedOrder.amountUsdCents,
  }),
});`

export function buildEventCurlSnippet(postId: string): string {
  const cleanId = postId.replace(/[^a-zA-Z0-9-]/g, '')
  return [
    '# 仅在服务端核实真实线索或订单后调用（演练建议在独立测试工作区执行）',
    'curl -X POST https://sharex.us/api/events \\',
    '  -H "Authorization: Bearer $SHAREX_EVENT_KEY" \\',
    "  -H 'Content-Type: application/json' \\",
    `  --data '{"postId":"${cleanId}","eventId":"lead:order-check-01","type":"lead"}'`,
  ].join('\n')
}

export function buildRestrictedBioPack(post: {
  id: string
  channel: string
  campaign?: string
}): { shortlink: string; codeTag: string; copyText: string } {
  const shortlink = `https://sharex.us/r/${post.id}`
  const suffix = post.id.slice(0, 4).toUpperCase()
  const ch = getChannel(post.channel)
  const isCn = ch?.region === 'cn'
  const codeTag = isCn ? `SX-${suffix}` : `SX-${suffix}`
  const copyText = isCn
    ? `主页简介专属追踪短链：${shortlink}\n正文/私信自报暗号引导：完整入口见主页简介，注册或预约备注「${codeTag}」即可优先对接。`
    : `Bio tracking shortlink: ${shortlink}\nDark-social prompt: Link in bio — mention code "${codeTag}" on signup so we can attribute & prioritize your request.`
  return { shortlink, codeTag, copyText }
}

export type TrialAssetReceipt = {
  trackedPosts: number
  deliveredTracked: number
  totalClicks: number
  totalLeads: number
  totalSales: number
  revenueCents: number
  scopedKeysCount: number
  activeCampaignCount: number
  hasActiveAssets: boolean
  feeCoverageMultiple: number
  shouldSuggestTeamUpgrade: boolean
}

export function computeTrialAssetReceipt(state: State): TrialAssetReceipt {
  const active = state.posts.filter((p) => p.status !== 'cancelled')
  const tracked = active.filter((p) => Boolean(p.destination))
  const deliveredTracked = tracked.filter((p) => ['sent', 'done', 'manual'].includes(p.status))
  const totalClicks = active.reduce((n, p) => n + (p.clicks ?? 0), 0)
  const totalLeads = active.reduce((n, p) => n + (p.leads ?? 0), 0)
  const totalSales = active.reduce((n, p) => n + (p.sales ?? 0), 0)
  const revenueCents = active.reduce((n, p) => n + (p.revenue_cents ?? 0), 0)
  const scopedKeysCount = state.keys?.length ?? 0
  const activeCampaignCount = new Set(active.map((p) => p.campaign?.trim()).filter(Boolean)).size

  const currentTier = state.billing?.plan === 'Team' ? 'Team' : 'Solo'
  const planCents = amounts[currentTier]
  const feeCoverageMultiple = planCents > 0 ? Number((revenueCents / planCents).toFixed(2)) : 0
  const isCurrentlyTeam = state.billing?.plan === 'Team'
  const shouldSuggestTeamUpgrade = Boolean(state.workspace) && !isCurrentlyTeam && activeCampaignCount >= 3

  return {
    trackedPosts: tracked.length,
    deliveredTracked: deliveredTracked.length,
    totalClicks,
    totalLeads,
    totalSales,
    revenueCents,
    scopedKeysCount,
    activeCampaignCount,
    hasActiveAssets:
      tracked.length > 0 || totalClicks > 0 || scopedKeysCount > 0 || Boolean(state.routine),
    feeCoverageMultiple,
    shouldSuggestTeamUpgrade,
  }
}

export function buildMcpClientConfigs() {
  return {
    claudeCode:
      'claude mcp add --transport http sharex https://sharex.us/mcp --header "Authorization: Bearer $SHAREX_DRAFT_KEY"',
    codexCli:
      'codex mcp add sharex --url https://sharex.us/mcp --bearer-token-env-var SHAREX_DRAFT_KEY',
    cursorJson: JSON.stringify(
      {
        mcpServers: {
          sharex: {
            url: 'https://sharex.us/mcp',
            headers: {
              Authorization: 'Bearer ${env:SHAREX_DRAFT_KEY}',
            },
          },
        },
      },
      null,
      2,
    ),
  }
}

const usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' })
const fmtUsd = (cents: number) => usd.format(cents / 100)

export function buildPartnerPilotReadout(
  state: State,
  posts: Post[],
  adviceText: string,
): string {
  const wsName = state.workspace?.name ?? state.profile?.name ?? '演示客户工作区'
  const clicks = posts.reduce((n, p) => n + (p.clicks ?? 0), 0)
  const leads = posts.reduce((n, p) => n + (p.leads ?? 0), 0)
  const sales = posts.reduce((n, p) => n + (p.sales ?? 0), 0)
  const revCents = posts.reduce((n, p) => n + (p.revenue_cents ?? 0), 0)
  const epc = clicks > 0 ? fmtUsd(revCents / clicks) : '—'
  const leadRate = clicks > 0 ? ((leads / clicks) * 100).toFixed(1) + '%' : '—'
  const channelsUsed = [...new Set(posts.map((p) => getChannel(p.channel)?.name ?? p.channel))]
  const best = [...posts].sort(
    (a, b) => (b.revenue_cents ?? 0) - (a.revenue_cents ?? 0) || (b.leads ?? 0) - (a.leads ?? 0) || (b.clicks ?? 0) - (a.clicks ?? 0),
  )[0]

  return [
    `# ${wsName} · 7 天多渠道获客试点归因简报`,
    '',
    `- **生成日期**：${new Date().toISOString().slice(0, 10)}`,
    `- **覆盖渠道（${channelsUsed.length}）**：${channelsUsed.join('、') || '待发布'}`,
    `- **追踪内容数**：${posts.length} 条（每条配置独立 utm_content 与 sx_post 参数）`,
    `- **脱水链接点击**：${clicks} 次（已自动剔除主流社交卡片预览机器人）`,
    `- **核实新增线索**：${leads} 条（点击转线索率 ${leadRate}）`,
    `- **核实归因成交**：${sales} 单｜业务归因销售额 **${fmtUsd(revCents)}**｜单次点击产值（EPC）**${epc}**`,
    best
      ? `- **本周期最佳表现内容**：${getChannel(best.channel)?.name ?? best.channel}「${best.campaign || '默认活动'}」（点击 ${best.clicks ?? 0} / 线索 ${best.leads ?? 0} / 成交 ${best.sales ?? 0}）`
      : '- **本周期最佳表现内容**：待积累点击与转化样本',
    `- **漏斗诊断与下周实验动作**：${adviceText}`,
    '',
    '> 口径说明：以上成交与金额仅为客户业务侧回传或人工核实登记的归因记录，独立于 ShareX 工具自身订阅账单，不包含任何访客隐私或渠道凭据。',
  ].join('\n')
}

export function buildMonthlyReviewMarkdown(
  report: BuyerAuditReport,
  workspaceName: string,
): string {
  const { receipt, dimensions, checks } = report
  const topTodos = checks.filter((c) => c.status !== 'ready').slice(0, 8)

  return [
    `# ${workspaceName} · 月度 GTM 工作流与买家价值体检复盘`,
    '',
    `- **复盘时间**：${new Date(report.at).toISOString().slice(0, 10)}`,
    `- **首单与增长闭环就绪度**：**${receipt.firstOrderReadinessPct}%**（已就绪 ${receipt.readyCount} / 待优化 ${receipt.attentionCount} / 阻塞 ${receipt.blockerCount}）`,
    `- **业务归因产出**：点击 ${receipt.totalClicks} 次 → 线索 ${receipt.verifiedLeads} 条 → 成交 ${receipt.verifiedSales} 单 → 归因销售额 **${fmtUsd(receipt.attributedRevenueCents)}**`,
    `- **单位经济与回本表现**：EPC **${receipt.totalClicks ? fmtUsd(receipt.revenuePerClickCents) : '—'}** ｜ 推荐档位 **${receipt.recommendedPlan} ($${receipt.monthlyPriceUsd}/月)** ｜ 月费覆盖倍数 **${receipt.feeCoverageMultiple}×**`,
    `- **工具栈成本节省**：对比购买 Postiz + Dub 组合栈每月净省 **$${receipt.stackSavingsVsPostizDubUsd}**，预计节省约 **${receipt.estimatedHoursSavedMonthly} 小时/月** 手工跨表核账工时`,
    '',
    '## 一、十大维度健康度总览',
    '',
    ...dimensions.map((d) => `- **${d.name}**：${d.ready} / ${d.total} 项就绪 — ${d.mission}`),
    '',
    '## 二、下周期最高优先级整改清单',
    '',
    ...(topTodos.length
      ? topTodos.map(
          (c) => `- **[R${c.id} · ${c.status === 'blocker' ? '阻塞' : '待优化'}] ${c.title}**（${c.metric}）\n  建议动作：${c.next}`,
        )
      : ['- 全部 100 项买家视角检查均已就绪，建议保持每周 1 组同落地页 A/B 双切入角度复利测试。']),
    '',
  ].join('\n')
}
