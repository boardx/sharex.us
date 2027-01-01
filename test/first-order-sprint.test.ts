import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { diagnoseFunnel } from '../scripts/funnel-diagnose.mjs'
import { runBuyerAudit } from '../src/buyer'
import { attribution } from '../src/gtm'
import {
  buildEventCurlSnippet,
  buildMcpClientConfigs,
  buildMonthlyReviewMarkdown,
  buildPartnerPilotReadout,
  buildRestrictedBioPack,
  computeTrialAssetReceipt,
  landingCaptureSnippet,
  serverEventSnippet,
} from '../src/kits'
import { day, landing, normalizeLandingInput, type Post, type State } from '../src/shared'

const samplePost = (overrides: Partial<Post> = {}): Post => ({
  id: '88888888-4444-4444-8888-123456789abc',
  channel: 'xiaohongshu',
  campaign: '首单试点',
  destination: 'https://pulseflow.example.com/start',
  content: '5 分钟配好跨平台归因',
  status: 'done',
  due: Date.now() - 3600_000,
  updated: Date.now(),
  detail: '',
  remote_id: null,
  connection: null,
  attempts: 0,
  next_try: 0,
  clicks: 20,
  leads: 4,
  sales: 1,
  revenue_cents: 7800,
  ...overrides,
})

test('R301–R307 normalizeLandingInput auto-completes bare public domains while landing() still blocks unsafe URLs', () => {
  assert.equal(normalizeLandingInput(''), '')
  assert.equal(
    normalizeLandingInput('  pulseflow.example.com/start?plan=solo#top  '),
    'https://pulseflow.example.com/start?plan=solo#top',
  )
  assert.equal(
    landing(normalizeLandingInput('pulseflow.example.com/start')),
    'https://pulseflow.example.com/start',
  )
  assert.equal(landing(normalizeLandingInput('https://northstar.io/book')), 'https://northstar.io/book')

  for (const unsafe of [
    'http://pulseflow.example.com/start',
    'app.localhost/test',
    'internal.local/admin',
    'user:pass@example.com',
    'example.com:8080/demo',
    'sharex.us/r/11111111-1111-4111-8111-111111111111',
  ]) {
    assert.throws(() => landing(normalizeLandingInput(unsafe)), /公开 HTTPS 落地页/)
  }
})

test('R308 & R319 diagnoseFunnel pinpoints signup leak, 0-post leak, pending/abandoned checkout, and scale phase', () => {
  const dec31 = diagnoseFunnel({
    page_requests: 232,
    signup_link_requests: 14,
    site_signups: 0,
    all_signups: 1,
    wrote_posts: 0,
    all_paid: 0,
  })
  assert.equal(dec31.bottleneckStage, 'signup_form_completion')
  assert.equal(dec31.severity, 'blocker')

  const zeroPosts = diagnoseFunnel({
    page_requests: 260,
    signup_link_requests: 14,
    all_signups: 6,
    wrote_posts: 1,
    all_paid: 0,
  })
  assert.equal(zeroPosts.bottleneckStage, 'first_draft_activation')

  const pendingCheckout = diagnoseFunnel({
    page_requests: 320,
    signup_link_requests: 20,
    all_signups: 8,
    wrote_posts: 6,
    delivered_workspaces: 4,
    all_pending: 1,
    all_paid: 0,
  })
  assert.equal(pendingCheckout.bottleneckStage, 'pending_checkout_settlement')
  assert.equal(pendingCheckout.severity, 'blocker')

  const abandonedCheckout = diagnoseFunnel({
    page_requests: 320,
    signup_link_requests: 20,
    all_signups: 8,
    wrote_posts: 6,
    delivered_workspaces: 4,
    site_entered_billing: 2,
    all_pending: 0,
    all_paid: 0,
  })
  assert.equal(abandonedCheckout.bottleneckStage, 'checkout_abandonment_recovery')
  assert.equal(abandonedCheckout.severity, 'blocker')

  const postOrderOne = diagnoseFunnel({
    page_requests: 1200,
    signup_link_requests: 80,
    all_signups: 30,
    wrote_posts: 22,
    delivered_workspaces: 16,
    all_paid: 4,
    all_paid_and_active: 4,
  })
  assert.equal(postOrderOne.bottleneckStage, 'scale_and_team_expansion')
  assert.equal(postOrderOne.severity, 'ready')
})

test('R311–R316 Sprint 2 attribution snippets, restricted bio pack, trial asset receipt, and fee coverage badge', () => {
  assert.match(landingCaptureSnippet, /sessionStorage\.setItem\('sx_post'/)
  assert.match(serverEventSnippet, /SHAREX_EVENT_KEY/)

  const curl = buildEventCurlSnippet('88888888-4444-4444-8888-123456789abc')
  assert.match(curl, /"postId":"88888888-4444-4444-8888-123456789abc"/)
  assert.doesNotMatch(curl, /sxa_[A-Za-z0-9]{10,}/)

  const cnBio = buildRestrictedBioPack({ id: '88888888-4444-4444-8888-123456789abc', channel: 'xiaohongshu' })
  assert.equal(cnBio.shortlink, 'https://sharex.us/r/88888888-4444-4444-8888-123456789abc')
  assert.equal(cnBio.codeTag, 'SX-8888')
  assert.match(cnBio.copyText, /主页简介专属追踪短链/)

  const enBio = buildRestrictedBioPack({ id: 'abcdef12-4444-4444-8888-123456789abc', channel: 'instagram' })
  assert.equal(enBio.codeTag, 'SX-ABCD')
  assert.match(enBio.copyText, /Link in bio/)

  const now = Date.now()
  const soloMultiCampaign: State = {
    workspace: { id: 'ws-solo-expand', name: 'PulseFlow' },
    profile: {
      name: 'PulseFlow',
      plan: 'Solo',
      prompt: 'SaaS 归因',
      audience: '创始人',
      goal: '试用',
      destination: 'https://pulseflow.example.com',
      trialEnd: now + 3 * day,
    },
    billing: {
      status: 'trial',
      plan: null,
      ready: true,
      access: true,
      portal: false,
      trialEnd: now + 3 * day,
      paidUntil: 0,
      cancelAtEnd: false,
      mode: 'test',
      pending: null,
    },
    connections: [],
    routine: null,
    keys: [{ id: 'k1', name: 'MCP Draft', scope: 'draft', created: now }],
    posts: [
      samplePost({ id: 'p1', campaign: '活动A', revenue_cents: 7800 }),
      samplePost({ id: 'p2', campaign: '活动B', revenue_cents: 0 }),
      samplePost({ id: 'p3', campaign: '活动C', revenue_cents: 0 }),
    ],
  }
  const receipt = computeTrialAssetReceipt(soloMultiCampaign)
  assert.equal(receipt.hasActiveAssets, true)
  assert.equal(receipt.trackedPosts, 3)
  assert.equal(receipt.scopedKeysCount, 1)
  assert.equal(receipt.feeCoverageMultiple, 2)
  assert.equal(receipt.shouldSuggestTeamUpgrade, true)

  // Once upgraded to Team, shouldSuggestTeamUpgrade turns false
  const teamReceipt = computeTrialAssetReceipt({
    ...soloMultiCampaign,
    billing: { ...soloMultiCampaign.billing!, status: 'active', plan: 'Team' },
  })
  assert.equal(teamReceipt.shouldSuggestTeamUpgrade, false)
})

test('R321–R326 Sprint 3 MCP client configs, partner 7-day pilot readout, monthly review markdown, and docs parity', () => {
  const mcp = buildMcpClientConfigs()
  assert.match(mcp.claudeCode, /claude mcp add --transport http sharex https:\/\/sharex\.us\/mcp/)
  assert.match(mcp.codexCli, /codex mcp add sharex --url https:\/\/sharex\.us\/mcp/)
  const parsedCursor = JSON.parse(mcp.cursorJson)
  assert.equal(parsedCursor.mcpServers.sharex.url, 'https://sharex.us/mcp')

  const state: State = {
    workspace: { id: 'ws-partner', name: 'AeroCraft 试点工作区' },
    posts: [samplePost()],
    connections: [],
    routine: null,
  }
  const readout = buildPartnerPilotReadout(state, state.posts, '复用小红书高转化角度扩展至 LinkedIn')
  assert.match(readout, /AeroCraft 试点工作区 · 7 天多渠道获客试点归因简报/)
  assert.match(readout, /\$78\.00/)
  assert.match(readout, /独立于 ShareX 工具自身订阅账单/)

  const auditReport = runBuyerAudit(state)
  const monthlyMd = buildMonthlyReviewMarkdown(auditReport, 'AeroCraft 试点工作区')
  assert.match(monthlyMd, /月度 GTM 工作流与买家价值体检复盘/)
  assert.match(monthlyMd, /一、十大维度健康度总览/)
  assert.match(monthlyMd, /二、下周期最高优先级整改清单/)

  // Verify public developer docs & llms.txt include Streamable HTTP MCP configs & zero CSP inline scripts
  const agentsHtml = readFileSync('public/agents.html', 'utf8')
  const agentApiHtml = readFileSync('public/agent-api.html', 'utf8')
  const llmsTxt = readFileSync('public/llms.txt', 'utf8')
  assert.match(agentsHtml, /claude mcp add --transport http sharex https:\/\/sharex\.us\/mcp/)
  assert.doesNotMatch(agentsHtml, /<script\b/i, 'agents.html must keep strict zero-script CSP compliance')
  assert.match(agentApiHtml, /claude mcp add --transport http sharex https:\/\/sharex\.us\/mcp/)
  assert.match(llmsTxt, /claude mcp add --transport http sharex https:\/\/sharex\.us\/mcp/)
})

test('shortlink attribution() dehydrates social link-preview bot unfurls while preserving 302 UTM redirect and counting real buyer clicks', async () => {
  const postId = '88888888-4444-4444-8888-123456789abc'
  let clicks = 0
  const mockDb = {
    prepare(sql: string) {
      return {
        bind(id: string) {
          return {
            async first() {
              if (id !== postId) return null
              if (sql.startsWith('UPDATE posts SET clicks=clicks+1')) clicks += 1
              return {
                destination: 'https://pulseflow.example.com/start',
                channel: 'slack',
                campaign: 'q1-launch',
              }
            },
          }
        },
      }
    },
  } as unknown as D1Database

  const shortUrl = new URL(`https://sharex.us/r/${postId}`)
  const previewBots = [
    'Slackbot-LinkExpanding 1.0 (+https://api.slack.com/robots)',
    'Twitterbot/1.0',
    'LinkedInBot/1.0 (compatible; Mozilla/5.0)',
    'Mozilla/5.0 (compatible; Discordbot/2.0; +https://discordapp.com)',
    'TelegramBot (like TwitterBot)',
    'facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)',
    'meta-externalagent/1.1',
    'WhatsApp/2.24.4.76 A',
    'Bluesky Cardyb/1.0',
    'http.rb/5.1.1 (Mastodon/4.2.8; +https://mastodon.social/)',
    'LarkUrlPreview/1.0',
  ]

  for (const ua of previewBots) {
    const res = await attribution(mockDb, new Request(shortUrl, { headers: { 'User-Agent': ua } }), shortUrl)
    assert.equal(res.status, 302, `Preview bot ${ua} must still receive 302 redirect for OG card unfurling`)
    assert.match(res.headers.get('location') || '', /utm_source=slack/)
  }
  assert.equal(clicks, 0, 'Zero preview bot unfurls may increment clicks')

  // Browser prefetch header also leaves clicks untouched
  const prefetchRes = await attribution(
    mockDb,
    new Request(shortUrl, { headers: { 'Sec-Purpose': 'prefetch', 'User-Agent': 'Mozilla/5.0 Chrome/131.0' } }),
    shortUrl,
  )
  assert.equal(prefetchRes.status, 302)
  assert.equal(clicks, 0)

  // Real buyer clicks (desktop Chrome + mobile WeChat WebView) increment clicks cleanly
  for (const humanUa of [
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36',
    'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) MicroMessenger/8.0.50',
  ]) {
    const res = await attribution(mockDb, new Request(shortUrl, { headers: { 'User-Agent': humanUa } }), shortUrl)
    assert.equal(res.status, 302)
  }
  assert.equal(clicks, 2)
})
