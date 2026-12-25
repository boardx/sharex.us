import type { Post, Status } from '../src/shared'
import type { PersonaId } from '../src/playbooks'
import { monday, dateAt } from './ui'

type Entry = [number, string, string, string, string, number?, Status?]

const catalog: Record<PersonaId, { priceCents: number; destination: string; entries: Entry[] }> = {
  saas: {
    priceCents: 3900,
    destination: 'https://example.com/start',
    entries: [
      [
        0,
        '09:00',
        'xiaohongshu',
        '免卡试用实验',
        '独立开发第 8 周：把散落在表单和邮件里的试用线索做成每日跟进面板 📌\n配置只需 5 分钟，你会先接哪个渠道？',
        0,
      ],
      [
        0,
        '14:30',
        'x',
        '免卡试用实验',
        'Shipping a 5-minute lead follow-up board for solo SaaS founders. Which channel brings your highest-intent trials?',
      ],
      [0, '18:00', 'wechat', '产品周报', '产品周记｜为什么我们把获客看板拆成「点击 → 线索 → 付费」三步'],
      [
        1,
        '10:00',
        'linkedin',
        '免卡试用实验',
        'Most micro-SaaS teams publish every week without knowing which post drove actual signups. Here is our 7-day two-angle attribution setup.',
      ],
      [
        1,
        '16:00',
        'instagram',
        '产品周报',
        'Clean workspace, clear attribution. Turning daily product updates into measurable trials. ✨',
        3,
      ],
      [
        2,
        '09:30',
        'wechat',
        '对比复盘获客',
        '获客实验复盘｜同样引流到试用页，痛点提问比功能罗列多带来两倍有效注册',
        1,
      ],
      [2, '15:00', 'douyin', '对比复盘获客', '30 秒看懂独立开发者怎样用两条帖子测出真实付费意向 #独立开发'],
      [2, '20:00', 'x', '对比复盘获客', 'One landing page, two opening hooks, seven days of clean UTM + post attribution.'],
      [3, '10:30', 'xiaohongshu', '对比复盘获客', '一人公司复盘｜不再盲目日更后，我们只保留带来真实试用的两个渠道 📷', 2],
      [
        3,
        '17:00',
        'linkedin',
        '月度场景更新',
        'How we turn one changelog into localized posts across CN and global channels.',
        undefined,
        'draft',
      ],
      [4, '09:00', 'x', '月度场景更新', 'New in v0.3: GTM playbooks and one-click CSV attribution export. 🟠', 4],
      [4, '13:30', 'wechat', '月度场景更新', '更新手记｜怎样在不接入复杂 CRM 的前提下核对每条帖子的成交额？'],
      [4, '19:00', 'instagram', '月度场景更新', 'Friday ship log: from first draft to verified revenue. ✨', 8],
      [5, '11:00', 'reddit', '免卡试用实验', 'Feedback welcome: how do you track which social post actually converts to paid?', 5],
      [5, '16:30', 'xiaohongshu', '月度场景更新', '下周准备测试的三个落地页行动号召｜待审核草稿', 7, 'draft'],
      [6, '10:00', 'douyin', '产品周报', '周末整理下周多渠道排期日历 ☀️ #SaaS创业', 6],
      [6, '20:00', 'x', '免卡试用实验', 'Sunday GTM check-in: what single conversion goal are you testing next week?', undefined, 'draft'],
    ],
  },
  consulting: {
    priceCents: 19900,
    destination: 'https://example.com/book-diagnosis',
    entries: [
      [
        0,
        '09:00',
        'wechat',
        '诊断预约实验',
        'B2B 线索诊断｜官网每周有访问却少有预约？先查这三个漏斗断点',
        0,
      ],
      [
        0,
        '14:00',
        'linkedin',
        '诊断预约实验',
        'When B2B content gets views but zero discovery calls, the leak is usually between the CTA and first-response SLA.',
      ],
      [1, '10:30', 'zhihu', '方法论拆解', 'B2B 服务团队如何用两周时间验证一个新获客渠道的真实签约回收期？'],
      [1, '16:00', 'feishu', '内部协同周报', '本周市场投放与销售跟进对齐清单：请顾问团队核对昨日 4 条新预约线索'],
      [2, '09:30', 'xiaohongshu', '方法论拆解', '咨询团队获客手记｜把模糊的「了解我们」改成「20 分钟流程诊断」之后 📌', 1],
      [2, '19:00', 'linkedin', '闭门工作坊', 'Hosting a 45-minute teardown on B2B social-to-demo attribution this Thursday.'],
      [3, '11:00', 'wechat', '闭门工作坊', '周四线上闭门研讨｜如何用同一落地页比较不同内容角度的签约转化', 2],
      [3, '17:00', 'zhihu', '诊断预约实验', '为什么高客单价服务不应该只看点赞和曝光？（待审核草稿）', undefined, 'draft'],
      [4, '10:00', 'linkedin', '方法论拆解', 'Three questions we ask in every monthly 30-minute GTM pipeline review.', 4],
      [5, '15:00', 'xiaohongshu', '闭门工作坊', '下周咨询案例拆解提纲｜草稿待合伙人复核', 7, 'draft'],
      [6, '10:00', 'wechat', '内部协同周报', '下周重点活动排期预审与顾问排班确认', 6],
    ],
  },
  crossborder: {
    priceCents: 12900,
    destination: 'https://example.com/launch',
    entries: [
      [0, '09:30', 'xiaohongshu', '双语新品首发', '桌面减负计划｜一根线接双 4K 显示器的全铝扩展坞实测 🎧', 0],
      [0, '15:00', 'instagram', '双语新品首发', 'One cable, dual 4K displays, machined aluminum cooling. Meet the travel dock. ✨', 3],
      [1, '11:00', 'douyin', '双语新品首发', '30 秒桌面改造前后对比！差旅党终于不用带四个转接头 #数码好物'],
      [1, '20:00', 'x', '双语新品首发', 'Built for remote engineers who hate thermal throttling. First batch opens today.'],
      [2, '10:00', 'tiktok', '场景测评对比', 'Desk setup teardown: testing 100W pass-through under full dual-screen load.'],
      [2, '18:00', 'wechat', '场景测评对比', '硬件研发手记｜为什么我们放弃塑料外壳改用一体铝合金散热结构', 1],
      [3, '12:00', 'youtube', '场景测评对比', 'Full thermal benchmark & port walkthrough for multi-monitor creators.', 2],
      [4, '09:30', 'xiaohongshu', '早鸟返场活动', '首批用户桌面返图整理与常见问题解答（待审核）', 4, 'draft'],
      [5, '14:00', 'instagram', '早鸟返场活动', 'Weekend carry essentials: lighter bag, faster setup. 🌊', 5],
      [6, '19:00', 'x', '早鸟返场活动', 'Next week: comparing creator workflows across Tokyo, Shenzhen, and Austin.', undefined, 'draft'],
    ],
  },
  agent: {
    priceCents: 49900,
    destination: 'https://example.com/developers',
    entries: [
      [
        0,
        '10:00',
        'x',
        'Agent-API-评测',
        'Give your AI agent a draft key, keep human approval in the calendar, and close the loop with idempotent conversion webhooks.',
      ],
      [
        1,
        '09:30',
        'linkedin',
        'Agent-API-评测',
        'Why autonomous GTM agents still need a human editorial gate and scoped draft/event/report tokens.',
      ],
      [2, '11:00', 'discord', '开发者社区发布', 'New OpenAPI 3.1 spec + Node.js quickstart for multi-channel GTM draft orchestration.'],
      [2, '16:30', 'bluesky', '开发者社区发布', 'Scoped Bearer keys (draft, event, report) so third-party agents never touch raw social OAuth secrets.'],
      [3, '10:30', 'zhihu', '架构实践分享', '如何设计人机协同的多渠道营销 Agent 权限模型与转化幂等回传？', 2],
      [4, '14:00', 'reddit', 'Agent-API-评测', 'Show: Human-in-the-loop social GTM API on Cloudflare Workers + D1.', 4],
      [5, '17:00', 'x', '开发者社区发布', 'Drafting next week’s SDK webhook retry example — awaiting technical review.', undefined, 'draft'],
      [6, '11:00', 'wechat', '架构实践分享', '开发者周报｜用 OpenAPI 把外部线索评分 Agent 接入内容排期工作台', 6],
    ],
  },
}

export function samplePosts(persona: PersonaId = 'saas'): Post[] {
  const week = monday(new Date())
  const spec = catalog[persona] ?? catalog.saas
  const weights = [148, 62, 44, 210, 96, 78, 52, 31, 134, 0, 88, 64, 92, 58, 0, 49, 0]
  return spec.entries.map(([n, t, channel, campaign, content, art, status], i) => {
    const [h, m] = t.split(':').map(Number)
    const due = +dateAt(week, n, h, m)
    const completed = !status && due < Date.now()
    const clicks = completed ? (weights[i % weights.length] || 45) : 0
    const leads = Math.floor(clicks / 9)
    const sales = Math.floor(leads / 3)
    return {
      campaign,
      destination: spec.destination,
      clicks,
      leads,
      sales,
      revenue_cents: sales * spec.priceCents,
      id: 'sample-' + persona + '-' + i,
      due,
      channel,
      content,
      art,
      status: status ?? (due < Date.now() ? 'done' : 'scheduled'),
      detail: '演示内容，仅供预览',
      updated: due,
      next_try: due,
      attempts: 0,
      remote_id: null,
      connection: null,
    }
  })
}
