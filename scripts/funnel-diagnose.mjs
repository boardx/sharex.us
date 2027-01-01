// Read-only zero-PII funnel bottleneck analyzer for Order #1 & 2027 $1M pacing.
// Run: node scripts/funnel-diagnose.mjs [--local]
import { execFileSync } from 'node:child_process'
import { pathToFileURL } from 'node:url'
import { campaignSQL } from './acquisition.mjs'

export function diagnoseFunnel(snapshot) {
  const {
    page_requests = 0,
    ai_previews = 0,
    template_previews = 0,
    signup_link_requests = 0,
    site_signups = 0,
    all_signups = 0,
    site_with_content = 0,
    wrote_posts = site_with_content,
    site_delivered = 0,
    delivered_workspaces = site_delivered,
    site_entered_billing = 0,
    all_pending = 0,
    all_paid = 0,
    all_paid_and_active = 0,
    active_to_reconcile = 0,
  } = snapshot

  const totalPreviews = ai_previews + template_previews
  const effectiveSignups = Math.max(site_signups, all_signups)
  const effectiveWrote = Math.max(site_with_content, wrote_posts)
  const effectiveDelivered = Math.max(site_delivered, delivered_workspaces)
  const effectiveCheckout = Math.max(site_entered_billing, all_pending, all_paid)

  if (active_to_reconcile > 0) {
    return {
      bottleneckStage: 'billing_reconciliation',
      severity: 'blocker',
      sampleSufficient: true,
      conversionPct: null,
      headline: `检测到 ${active_to_reconcile} 个已生效订阅缺少首张已核验发票记录`,
      prescribedExperiment: '立即运行 npm run billing:check 并在 Stripe 只读核对首张已结清发票与工作区绑定。',
      monthly2027TargetUsd: 83333,
    }
  }

  if (page_requests < 10) {
    return {
      bottleneckStage: 'top_of_funnel_traffic',
      severity: 'attention',
      sampleSufficient: false,
      conversionPct: 0,
      headline: `当前累计页面请求仅 ${page_requests} 次（未达 10 次最小判断样本）`,
      prescribedExperiment: '检查 /en、/zh、/sitemap.xml 可索引性与首屏加载，先积累至少 30 次自然或伙伴推荐访问。',
      monthly2027TargetUsd: 83333,
    }
  }

  if (signup_link_requests === 0 && totalPreviews === 0) {
    return {
      bottleneckStage: 'landing_engagement',
      severity: 'blocker',
      sampleSufficient: page_requests >= 20,
      conversionPct: 0,
      headline: `${page_requests} 次页面请求但 0 次草稿预览与 0 次注册点击`,
      prescribedExperiment: '突出首屏 4 类免推理可编辑示例与「Solo $39 替代 $119 组合栈」价值锚点。',
      monthly2027TargetUsd: 83333,
    }
  }

  if (signup_link_requests >= 5 && effectiveSignups / signup_link_requests < 0.2) {
    return {
      bottleneckStage: 'signup_form_completion',
      severity: 'blocker',
      sampleSufficient: signup_link_requests >= 10,
      conversionPct: Number(((effectiveSignups / signup_link_requests) * 100).toFixed(1)),
      headline: `${signup_link_requests} 次注册点击仅完成 ${effectiveSignups} 户注册（转化率 ${((effectiveSignups / signup_link_requests) * 100).toFixed(1)}%）`,
      prescribedExperiment:
        '保持极速注册（仅必填工作区名称+条款同意，裸域名自动补全 https://），消除空白长表单弃填。',
      monthly2027TargetUsd: 83333,
    }
  }

  if (effectiveSignups > 0 && effectiveWrote / effectiveSignups < 0.5) {
    return {
      bottleneckStage: 'first_draft_activation',
      severity: 'blocker',
      sampleSufficient: effectiveSignups >= 5,
      conversionPct: Number(((effectiveWrote / effectiveSignups) * 100).toFixed(1)),
      headline: `已注册 ${effectiveSignups} 户但仅 ${effectiveWrote} 户写出首篇草稿`,
      prescribedExperiment:
        '通过试用入门条（Starter）「一键生成首组双语草稿」将注册后 2 分钟内首稿率拉升至 ≥ 60%。',
      monthly2027TargetUsd: 83333,
    }
  }

  if (effectiveWrote > 0 && effectiveDelivered / effectiveWrote < 0.4) {
    return {
      bottleneckStage: 'first_tracked_delivery',
      severity: 'attention',
      sampleSufficient: effectiveWrote >= 5,
      conversionPct: Number(((effectiveDelivered / effectiveWrote) * 100).toFixed(1)),
      headline: `${effectiveWrote} 户已建草稿但仅 ${effectiveDelivered} 户完成带追踪短链交付`,
      prescribedExperiment:
        '引导新工作区绑定 HTTPS 落地页并复制首条手动或直发内容上线，获取前 10 次脱水真人点击。',
      monthly2027TargetUsd: 83333,
    }
  }

  if (all_paid === 0) {
    if (all_pending > 0) {
      return {
        bottleneckStage: 'pending_checkout_settlement',
        severity: 'blocker',
        sampleSufficient: true,
        conversionPct: 0,
        headline: `当前有 ${all_pending} 笔未关闭的 Stripe 结账会话待完成支付或对账`,
        prescribedExperiment:
          '核对结账返回页 /api/billing/sync 主动同步与 Stripe Webhook 投递状态，确保支付回跳零延迟激活。',
        monthly2027TargetUsd: 83333,
      }
    }
    if (effectiveCheckout > 0) {
      return {
        bottleneckStage: 'checkout_abandonment_recovery',
        severity: 'blocker',
        sampleSufficient: true,
        conversionPct: 0,
        headline: `已有 ${effectiveCheckout} 户进入 Stripe 结账流程但最终放弃支付（0 实付首单）`,
        prescribedExperiment:
          '强化价格页「试用已沉淀资产收据」「PDF Invoice 报销凭证说明」与 TCO 立省 $80/月对账展示。',
        monthly2027TargetUsd: 83333,
      }
    }
    return {
      bottleneckStage: 'trial_to_first_paid_order',
      severity: 'attention',
      sampleSufficient: effectiveDelivered >= 5,
      conversionPct: 0,
      headline: `已激活 ${effectiveDelivered} 户带链交付，正冲刺第 1 单外部实付订阅`,
      prescribedExperiment:
        '在试用第 5–7 天引导查看 /?buyer=1 价值与月费覆盖收据，促成首笔 Solo $39 / Team $199 自助结账。',
      monthly2027TargetUsd: 83333,
    }
  }

  return {
    bottleneckStage: 'scale_and_team_expansion',
    severity: 'ready',
    sampleSufficient: all_paid >= 10,
    conversionPct: Number(((all_paid / Math.max(1, effectiveSignups)) * 100).toFixed(1)),
    headline: `已斩获 ${all_paid} 户正式首付（当前有效活跃 ${all_paid_and_active} 户）`,
    prescribedExperiment:
      '放大合作伙伴 7 天试点分销与 MCP 开发者接入，推动 ≥3 并行活动工作区自然升级 Team $199。',
    monthly2027TargetUsd: 83333,
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const targetFlag = process.argv.includes('--local') ? '--local' : '--remote'
  const extraSql =
    "SELECT COUNT(DISTINCT p.workspace) AS wrote_posts, COUNT(DISTINCT CASE WHEN p.status IN ('sent','done') AND p.destination<>'' THEN p.workspace END) AS delivered_workspaces FROM posts p JOIN members m ON m.workspace=p.workspace WHERE m.source_post IS NOT 'internal:checkout-qa'"
  const raw = JSON.parse(
    execFileSync(
      'node_modules/.bin/wrangler',
      ['d1', 'execute', 'DB', targetFlag, '--json', '--command', `${campaignSQL}; ${extraSql}`],
      {
        encoding: 'utf8',
        stdio: 'pipe',
        env: { ...process.env, WRANGLER_SEND_METRICS: 'false', WRANGLER_HIDE_BANNER: 'true' },
      },
    ),
  )
  const acq = raw[0]?.results?.[0] ?? {}
  const postAgg = raw[1]?.results?.[0] ?? {}
  const merged = { ...acq, ...postAgg }
  const diagnosis = diagnoseFunnel(merged)
  console.log(JSON.stringify({ at: new Date().toISOString(), target: targetFlag, metrics: merged, diagnosis }, null, 2))
}
