import test from 'node:test'
import assert from 'node:assert/strict'
import { createPlan } from '../public/plan.mjs'
import { refine } from '../public/story.mjs'

const en = {
  url: 'https://example.org',
  brief: 'Our AI studio turns screen recordings into bilingual launch videos for software founders.',
  goal: 'Book 10 demos with software founders',
  channels: ['website', 'linkedin', 'wechat', 'xiaohongshu'],
  lang: 'en',
}
const zh = {
  ...en,
  brief: '我们的 AI 工作室将产品录屏制作成双语发布短片，服务软件创业者。',
  goal: '获得软件创业者的 10 次演示预约',
  lang: 'zh',
}
const baseline = ({ url, brief, goal, channels, lang }) => createPlan({ url, brief, goal, channels, lang })
function compare(fixture = {}) {
  const input = { ...(fixture.lang === 'zh' ? zh : en), ...fixture }
  const before = baseline(input)
  const active = structuredClone(before)
  const after = refine(active, input)
  assert.equal(after, active)
  assert.equal(after.status, 'draft')
  assert.equal(after.mode, 'rules_only')
  assert.equal(after.measurement.value, null)
  assert.equal(after.measurement.qualityValue, null)
  assert.equal(after.schedule.length, 30)
  assert.deepEqual(
    after.drafts.map((d) => [d.channel, d.status]),
    before.drafts.map((d) => [d.channel, d.status]),
  )
  return { before, after }
}

test('R021 | 行业画像盖过已知买家 | 受众输入优先并拦截联系方式 | 中英文指定岗位可用且不会把私人地址写进方案', () => {
  for (const [lang, audience] of [
    ['en', '  Video   team leads '],
    ['zh', '视频团队负责人'],
  ]) {
    const { before, after } = compare({ lang, audience })
    assert.notEqual(before.strategy.audience, audience.trim())
    assert.equal(after.strategy.audience, audience.trim().replace(/\s+/g, ' '))
  }
  for (const audience of [
    'private@example.org',
    'token=fixture',
    '<tag>',
    '+86 138 0013 8000',
    123,
    {},
    'https://example.org',
  ]) {
    assert.throws(() => compare({ audience }), TypeError)
  }
})

test('R022 | 空受众时丢失简介中明确的岗位 | 提取受益角色并排除时间和金额 | 推荐对象来自简介或既有保守画像', () => {
  const { before, after } = compare()
  assert.notEqual(before.strategy.audience, 'software founders')
  assert.equal(after.strategy.audience, 'software founders')
  assert.equal(compare(zh).after.strategy.audience, '软件创业者')
  assert.equal(
    compare({ brief: 'Built for HR leaders who schedule interviews.' }).after.strategy.audience,
    'HR leaders',
  )
  for (const brief of [
    'Trial available for 7 days.',
    'A simple check for $30.',
    'Public booking for interviews.',
  ]) {
    const x = compare({ brief })
    assert.equal(x.before.strategy.audience, x.after.strategy.audience)
  }
})

test('R023 | 软件卖给门店却被当作消费品 | 按明确供应类型修正跨行业误判 | 门店软件获得软件验证建议而非商品拍摄建议', () => {
  const x = compare({ brief: 'We build inventory software for retail teams.' })
  assert.equal(x.before.segment, 'commerce')
  assert.equal(x.after.segment, 'saas')
  assert.match(x.after.strategy.evidence, /synthetic data/)
  assert.equal(x.after.strategy.audience, 'retail teams')
  const other = compare({ lang: 'zh', brief: '为电商团队提供订单管理软件。' })
  assert.equal(other.after.segment, 'saas')
  assert.equal(
    compare({ brief: 'Our retail shop sells linen. The mobile app lists pickup times.' }).after.segment,
    'commerce',
  )
  const retail = compare({ brief: 'We run store layout workshops for retail managers.' })
  assert.equal(retail.after.segment, 'service')
  assert.match(retail.after.strategy.objection, /engagement/)
  assert.equal(
    compare({ lang: 'zh', brief: '纸桥提供门店动线研究工作坊，面向区域零售经理。' }).after.strategy.audience,
    '区域零售经理',
  )
})

test('R024 | 证据建议忽略已有素材 | 区分用户提供的样本与尚待验证的证明 | 证据保留来源提示且不会自动公开', () => {
  for (const [lang, proof] of [
    ['en', 'A consented recording of a packaging demo.'],
    ['zh', '经授权的包装演示录屏。'],
  ]) {
    const x = compare({ proof, lang })
    assert(!x.before.strategy.evidence.includes(proof))
    assert(x.after.strategy.evidence.includes(proof))
    assert.match(x.after.strategy.evidence, /verify|核对/i)
    assert(x.after.drafts.every((d) => !d.body.includes(proof)))
  }
  assert.throws(() => compare({ proof: 'test@example.org' }), TypeError)
})

test('R025 | 缺少阻止购买的具体问题 | 按客户工作类型提炼采购异议 | 工作室与软件的可访谈问题分别聚焦交接和实施', () => {
  const x = compare(),
    y = compare({ brief: 'A dashboard for import teams.' })
  assert.equal(x.before.strategy.objection, undefined)
  assert.match(x.after.strategy.objection, /revision/i)
  assert.match(y.after.strategy.objection, /setup/i)
  assert.match(compare(zh).after.strategy.objection, /修改/)
  assert.equal(x.after.measurement.value, null)
})

test('R026 | 价值定位缺失且产品约束容易被忽略 | 面向目标岗位提取原始交付描述及适用边界 | 保留第二句限制且不把增长目标写成既成业绩', () => {
  const brief = 'Our team creates onboarding videos. Audio is not included.'
  const r = compare({ brief, audience: 'Customer enablement teams', goal: 'Book 75 demos' })
  assert.equal(r.before.strategy.positioning, undefined)
  const v = r.after.strategy.positioning
  for (const term of ['Customer enablement teams', 'creates onboarding videos', 'Audio is not included'])
    assert(v.includes(term))
  assert(!v.includes('75'))
  assert.match(
    compare({ lang: 'zh', brief: '我们为门店制作培训音频。仅支持普通话。' }).after.strategy.positioning,
    /仅支持普通话/,
  )
})

test('R027 | 从试用到付费时测量了起点 | 转化目标采用终点和相邻数量 | 八次试用转两单以两笔首次实付为目标', () => {
  for (const [lang, goal] of [
    ['en', 'Convert 8 trials into 2 paid subscriptions'],
    ['zh', '把8个试用转成2笔付费订单'],
  ]) {
    const { before, after } = compare({ lang, goal })
    assert.equal(before.goalType, 'trial')
    assert.equal(after.goalType, 'purchase')
    assert.equal(after.goal, goal)
    assert.equal(after.measurement.target, 2)
    assert.match(after.measurement.metric, /实付|paid/)
    assert(after.schedule[6].task.includes(after.measurement.metric))
  }
  assert.equal(compare({ goal: 'Get 4 trials' }).after.measurement.target, 4)
})

test('R028 | 预约和试用关键词干扰复购及非付费订阅 | 分开续约与内容订阅的衡量口径 | 续约只计合格续费且简报订阅不计收入', () => {
  const r = compare({ goal: 'After demos, secure 6 annual renewals' })
  assert.equal(r.before.goalType, 'booking')
  assert.equal(r.after.goalType, 'return')
  assert.equal(r.after.measurement.target, 6)
  for (const [lang, goal] of [
    ['zh', '获得10个简报订阅'],
    ['en', 'Gain 10 newsletter subscribers'],
  ]) {
    const { before, after } = compare({ lang, goal })
    assert.equal(before.goalType, 'purchase')
    assert.equal(after.goalType, 'interest')
    assert.equal(after.measurement.target, 10)
    assert.match(after.measurement.metric, /确认|confirmed/)
    assert(!after.measurement.metric.includes('paid'))
    assert.match(after.strategy.cta, /预览|Preview/)
    assert(after.schedule[9].task.includes(after.strategy.cta))
  }
})

test('R029 | 区间和周目标被当成三十天精确数 | 不确定目标留空并按实际周期隐藏月度进度 | 数量区间或负值不会生成虚假里程碑', () => {
  for (const goal of ['Book 3–5 demos', 'Book -4 demos', 'Book 3 to 6 demos']) {
    const { before, after } = compare({ goal })
    assert(before.measurement.target > 0)
    assert.equal(after.measurement.target, null)
    assert.equal(after.measurement.checkpoint, null)
  }
  const week = compare({ goal: 'Book 10 demos per week' })
  assert(week.before.measurement.checkpoint)
  assert.equal(week.after.measurement.target, 10)
  assert.equal(week.after.measurement.checkpoint, null)
  assert.match(compare().after.measurement.checkpoint, /day 7/)
})

test('R030 | 研究结论未进入执行日程 | 将受众、证据和购买异议串入逐日任务 | 第一天有目标岗位第三天有素材第十六天有访谈问题', () => {
  const { before, after } = compare({ audience: 'Regional study leads', proof: 'Approved interview excerpt' })
  assert(!before.schedule[0].task.includes('Regional study leads'))
  assert(after.schedule[0].task.includes('Regional study leads'))
  assert(after.schedule[2].task.includes('Approved interview excerpt'))
  assert(after.schedule[15].task.includes(after.strategy.objection))
  assert(after.schedule.every((day) => day.status === 'proposed'))
  assert(!compare().after.schedule[2].task.includes('undefined'))
})

test('R031 | 官网标题只有域名和通用标签 | 提取素材到交付物的转变和单一步骤 | 标题解释产品价值且正文保留可追溯事实', () => {
  const { before, after } = compare()
  assert(before.drafts[0].title.includes('example.org'))
  assert.match(after.drafts[0].title, /screen recordings.*bilingual launch videos/i)
  assert(!after.drafts[0].title.includes('example.org'))
  assert(after.drafts[0].body.includes(en.brief))
  assert(after.drafts[0].body.endsWith(after.strategy.cta))
  assert.match(compare(zh).after.drafts[0].title, /录屏.+双语发布短片/)
})

test('R032 | 职业社交稿被压缩成简介和链接 | 用业务讨论问题开场并给出可执行的工作建议 | 首段可独立讨论且域名只在末尾出现一次', () => {
  const { before, after } = compare()
  const linked = after.drafts[1]
  assert(before.drafts[1].body.startsWith(en.brief))
  assert(linked.body.startsWith(after.strategy.objection))
  assert(linked.body.includes('one scene'))
  assert.equal(linked.body.split(en.url).length, 2)
  assert(linked.body.endsWith(en.url))
  assert.match(compare(zh).after.drafts[1].body, /镜头/)
})

test('R033 | 公众号缺少可独立阅读的文章结构 | 从用户场景引出示范、判断和下一步 | 场景与练习分段且保留公众号封面及权限检查', () => {
  for (const lang of ['zh', 'en']) {
    const { before, after } = compare({ lang })
    const d = after.drafts[2]
    assert(before.drafts[2].body.split('\n\n').length <= 3)
    assert(d.body.split('\n\n').length >= 5)
    assert.match(d.body, /看懂|understand/)
    assert.match(d.review, /封面|cover/)
    assert.match(d.review, /朋友圈|Moments/)
    assert(!d.body.includes(d.title))
    assert(d.body.endsWith(en.url))
  }
})

test('R034 | 小红书复用了官网正文 | 将图文笔记改为可保存的行业检查清单 | 三个检查项无站外跳转且不会冒充使用心得', () => {
  for (const lang of ['zh', 'en']) {
    const { before, after } = compare({ lang })
    const d = after.drafts[3]
    assert.equal(before.drafts[0].body, before.drafts[3].body)
    assert.notEqual(d.body, after.drafts[0].body)
    assert.equal(d.body.match(/^☐ /gm).length, 3)
    assert.doesNotMatch(d.body, /https:|www\.|私信|亲测|I tried/i)
    assert.match(d.body, /保存|Save/)
  }
})

test('R035 | 每个渠道只提供一个标题 | 给编辑补齐问题式和实用式的备选方向 | 四个渠道均能在三个不重复标题之间切换', () => {
  for (const lang of ['en', 'zh']) {
    const { before, after } = compare({ lang })
    for (const [i, d] of after.drafts.entries()) {
      assert.equal(before.drafts[i].alternatives, undefined)
      assert.equal(d.alternatives.length, 2)
      assert.equal(new Set([d.title, ...d.alternatives]).size, 3)
      assert(d.alternatives.every((h) => Array.from(h).length <= 72 && !h.includes('example.org')))
    }
  }
})

test('R036 | 语气偏好无法改变同一简介的表达方式 | 按专业评估、同伴建议和日常说明调整叙事顺序 | 三种视角产生不同正文同时锁定原始事实', () => {
  for (const lang of ['en', 'zh']) {
    const x = ['plain', 'expert', 'friendly'].map((tone) => compare({ tone, lang }))
    for (const i of [0, 1, 2, 3]) {
      assert.equal(new Set(x.map((r) => r.before.drafts[i].body)).size, 1)
      assert.equal(new Set(x.map((r) => r.after.drafts[i].body)).size, 3)
      assert(x.every((r) => r.after.drafts[i].body.includes(lang === 'zh' ? zh.brief : en.brief)))
    }
    assert.deepEqual(compare({ lang, tone: 'mystery' }).after.drafts, x[0].after.drafts)
  }
})

test('R037 | 首句以外的交付条件容易被编辑漏掉 | 从简介中提取限制并在四种草稿中保留原文 | 交付地域、额外费用和不含事项随正文一起输出', () => {
  for (const [lang, brief, condition] of [
    [
      'en',
      'Our studio makes soundtracks. Voice recording is billed separately.',
      'Voice recording is billed separately.',
    ],
    ['zh', '工作室制作演示素材。仅限上海交付，费用另计。', '仅限上海交付，费用另计。'],
  ]) {
    const { before, after } = compare({ brief, lang })
    assert(before.drafts.every((d) => !d.body.includes(condition)))
    assert(after.drafts.every((d) => d.body.split(condition).length === 2))
  }
})

test('R038 | 夸张保证可能直接进入公开候选稿 | 隔离整句绝对化承诺并引导补充可验证事实 | 四种草稿只保留安全事实且无可用事实时拒绝生成', () => {
  for (const [lang, brief] of [
    ['en', 'Guaranteed results in five minutes. Our studio edits product demos.'],
    ['zh', '保证成功。工作室提供产品短片剪辑服务。'],
  ]) {
    const { before, after } = compare({ brief, lang })
    assert(before.drafts.every((d) => /保证成功|Guaranteed/.test(d.body)))
    for (const d of after.drafts) {
      assert.doesNotMatch(d.body, /保证成功|Guaranteed/)
      assert.match(d.body, /剪辑|studio edits/)
      assert.match(d.review, /withheld|暂未采用/)
    }
  }
  assert.throws(() => compare({ brief: 'Guaranteed results in five minutes.' }), TypeError)
  assert.match(
    compare({ brief: 'Our workshop does not guarantee results.' }).after.drafts[0].body,
    /not guarantee/,
  )
  for (const [lang, brief] of [
    ['en', 'Our advisory team is launching a series of reports. The monthly budget is USD 150.'],
    ['zh', '咨询团队准备发布行业简报。每月预算 150 美元。'],
  ]) {
    const r = compare({ lang, brief }).after
    assert(!r.strategy.positioning.includes('150'))
    for (const draft of r.drafts) {
      assert(!draft.body.includes('150'))
      assert.match(draft.review, /预算|budget/i)
    }
  }
  assert.throws(() => compare({ brief: 'Budget USD 150 only.' }), TypeError)
  const zhReview = compare({
    lang: 'zh',
    brief: '这款工具支持会议摘要。功能仅供受邀团队预览，文案必须注明预览范围。',
  }).after
  assert(zhReview.drafts.every((d) => d.body.includes('仅供受邀团队预览') && !d.body.includes('文案必须')))
  const zhInternal = compare({
    lang: 'zh',
    brief: '咨询团队准备发布行业简报。团队每天预计提出 25 次 AI 起草请求，不需要接口。每月预算 150 美元。',
  }).after
  assert(zhInternal.drafts.every((d) => !d.body.includes('25') && !d.body.includes('150')))
})

test('R039 | 中文任务卡里的条和笔被误当成无数量目标 | 识别合格线索和订单的行业量词 | 六条合格线索生成六条目标且不报成实绩', () => {
  for (const [goal, n] of [
    ['30 天内获得 6 条合格线索。', 6],
    ['30 天内获得 5 条合格线索。', 5],
    ['30 天内获得 3 条合格线索。', 3],
    ['获得 7 笔订单', 7],
  ]) {
    const { before, after } = compare({ lang: 'zh', goal })
    assert.equal(before.measurement.target, null)
    assert.equal(after.measurement.target, n)
    assert(after.measurement.checkpoint)
    assert.equal(after.measurement.value, null)
  }
})

test('R040 | 活动预约被误导到产品演示且邀请制功能仍提示直接试用 | 让行动入口匹配实际资格并同步全计划 | 邀请制先核对资格且活动报名按出席而非产品演示复盘', () => {
  const invite = compare({ lang: 'zh', brief: '这一工具只能由受邀团队试用。', goal: '获得 12 个试用工作区' })
  assert.equal(invite.before.strategy.cta, '开始试用')
  assert.match(invite.after.strategy.cta, /资格/)
  assert(invite.after.schedule[9].task.includes(invite.after.strategy.cta))
  const event = compare({
    brief: 'A showroom hosts a shared workspace open day in two weeks. Advance reservations are required.',
    goal: 'Secure 18 bookings in 30 days.',
  })
  assert.equal(event.before.strategy.cta, 'Request a demo')
  assert.match(event.after.strategy.cta, /reservation/)
  assert.match(event.after.measurement.quality, /attendance/)
  assert.match(event.after.schedule[20].task, /attendance/)
  assert(event.after.drafts.slice(0, 3).every((d) => d.body.includes(event.after.strategy.cta)))
  assert.equal(
    compare({ brief: 'There is no free trial of this software.', goal: 'Start 6 trials' }).after.strategy.cta,
    'Check trial eligibility',
  )
  const signup = compare({ goal: 'Get 16 signups in 30 days.' }).after
  assert.equal(signup.measurement.target, 16)
  assert.equal(signup.strategy.cta, 'Sign up')
  assert(!signup.measurement.metric.includes('trial'))
})
