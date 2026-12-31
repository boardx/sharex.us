import assert from 'node:assert/strict'
import test from 'node:test'
import { buyerContent } from '../src/buyer/content'
import { darkSocialCues, hasDarkSocialCue } from '../src/playbooks'
import type { State } from '../src/shared'

function makeBaseState(overrides: Partial<State> = {}): State {
  return {
    workspace: 'ws-content-test',
    profile: {
      name: 'PulseFlow',
      prompt: '5 分钟汇总试用线索',
      audience: '独立 SaaS 创始人',
      goal: '开启 7 天免卡试用',
      brand: '客观克制，只写可核查事实，少用感叹号',
      destination: 'https://pulseflow.example.com/start',
    },
    posts: [],
    connections: [],
    routine: null,
    usage: { used: 2, limit: 20 },
    keys: [],
    billing: {
      access: 'trial',
      label: '免费试用中',
      plan: null,
      interval: null,
       trial_ends_at: Date.now() + 5 * 86400_000,
      current_period_end: null,
      cancel_at_period_end: false,
      portal: false,
      Note: undefined,
    } as unknown as State['billing'],
    ...overrides,
  }
}

test('R221–R230 content buyer checks surface 10 persona issues per round and detect hype, dark-social cues and routine evolution', () => {
  assert.equal(hasDarkSocialCue('欢迎了解我们的新功能'), false)
  assert.equal(hasDarkSocialCue('详情' + darkSocialCues.zh), true)
  assert.equal(hasDarkSocialCue('See full benchmark ' + darkSocialCues.en), true)

  const now = Date.now()
  // 1) Problematic content state: hype claim, missing dark-social cue on xiaohongshu, heavy hashtags, bang heavy
  const risky = buyerContent.evaluate(
    makeBaseState({
      profile: {
        name: 'PulseFlow',
        prompt: '',
        audience: '',
        goal: '',
        brand: '',
        destination: '',
      },
      posts: [
        {
          id: 'p-hype',
          channel: 'xiaohongshu',
          campaign: '首发测试',
          destination: 'https://pulseflow.example.com/start',
          content: '100%保证转化率暴涨10倍！！赶紧冲！！！ #AI #SaaS #创业 #副业 #搞钱',
          status: 'draft',
          due: now + 3600_000,
          updated: now,
          detail: '',
          connection: null,
          clicks: 12,
          leads: 0,
          sales: 0,
          revenue_cents: 0,
        },
        {
          id: 'p-dup',
          channel: 'x',
          campaign: '首发测试',
          destination: 'https://pulseflow.example.com/start',
          content: '100%保证转化率暴涨10倍！！赶紧冲！！！ #AI #SaaS #创业 #副业 #搞钱',
          status: 'draft',
          due: now + 7200_000,
          updated: now,
          detail: '',
          connection: null,
          clicks: 2,
          leads: 0,
          sales: 0,
          revenue_cents: 0,
        },
      ],
    }),
    now,
  )

  assert.equal(risky.length, 10)
  assert.deepEqual(
    risky.map((c) => c.id),
    [221, 222, 223, 224, 225, 226, 227, 228, 229, 230],
  )
  for (const check of risky) {
    assert.equal(check.dimension, 'content')
    assert.equal(check.issues.length, 10, `Round R${check.id} must contain 10 persona issues`)
  }
  assert.equal(risky.find((c) => c.id === 221)?.status, 'blocker')
  assert.equal(risky.find((c) => c.id === 222)?.status, 'attention')
  assert.equal(risky.find((c) => c.id === 223)?.status, 'attention')
  assert.equal(risky.find((c) => c.id === 224)?.status, 'attention')
  assert.equal(risky.find((c) => c.id === 227)?.status, 'attention')
  assert.equal(risky.find((c) => c.id === 228)?.status, 'attention')
  assert.equal(risky.find((c) => c.id === 229)?.status, 'attention')

  // 2) Healthy bilingual content state with dark-social cue, contrast proof, objection handling, and routine >=10 clicks
  const healthy = buyerContent.evaluate(
    makeBaseState({
      routine: {
        brief: {
          prompt: '5 分钟完成多渠道归因',
          audience: '独立开发者',
          goal: '开启 7 天免卡试用',
          campaign: 'Q1-闭环实测',
          destination: 'https://pulseflow.example.com/start',
          channels: ['xiaohongshu', 'x'],
          language: 'auto',
          tone: '专业简洁',
          brand: '客观克制',
        },
        interval_days: 7,
        next_run: now + 86400_000,
        last_result: '已生成待审稿',
      },
      posts: [
        {
          id: 'p-cn',
          channel: 'xiaohongshu',
          campaign: 'Q1-闭环实测',
          destination: 'https://pulseflow.example.com/start',
          content:
            '过去每周花 3 小时手工核对短链表格，现在 5 分钟即可看清哪篇笔记带来真实免卡试用。所有 AI 草稿均需人工审核，支持随时导出。' +
            darkSocialCues.zh +
            ' #独立开发 #SaaS获客',
          status: 'done',
          due: now - 3600_000,
          updated: now,
          detail: '',
          connection: null,
          clicks: 8,
          leads: 1,
          sales: 0,
          revenue_cents: 0,
        },
        {
          id: 'p-en',
          channel: 'x',
          campaign: 'Q1-闭环实测',
          destination: 'https://pulseflow.example.com/start',
          content:
            'Stop stitching spreadsheets across tools. Draft bilingual copy in 5 mins, keep human approval mandatory, and start a 7-day no-card trial. #MicroSaaS',
          status: 'sent',
          due: now - 1800_000,
          updated: now,
          detail: '',
          connection: null,
          clicks: 6,
          leads: 1,
          sales: 1,
          revenue_cents: 3900,
        },
      ],
    }),
    now,
  )

  for (const check of healthy) {
    assert.equal(check.status, 'ready', `Expected R${check.id} (${check.title}) to be ready, got ${check.status}: ${check.evidence}`)
  }
})
