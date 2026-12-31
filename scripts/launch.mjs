import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
const base = 'https://sharex.us'
const token = readFileSync('.local/remote-owner.txt', 'utf8').trim()
async function call(path, data) {
  const response = await fetch(base + '/api/' + path, {
    redirect: 'error',
    signal: AbortSignal.timeout(20000),
    method: data ? 'POST' : 'GET',
    headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
    body: data ? JSON.stringify(data) : undefined,
  })
  if (!response.ok) throw Error('Request failed: HTTP ' + response.status)
  return response.json()
}
const state = await call('state')
if (!state.workspace) throw Error('Workspace unavailable')
console.log('Owner workspace verified. Posts', state.posts.length, 'Connections', state.connections.length)
const pilot = {
  prompt:
    'ShareX 帮独立创业者和企业用一份简报准备中英文内容，审核后分渠道排期。每条帖子可带专属链接。打开效果追踪就能看点击，登记线索和成交。开发者可以用 API 回传转化。邀请读者带一个产品页和一个增长目标申请试点。',
  channels: ['xiaohongshu', 'linkedin'],
  goal: '让读者点击链接，选择一档试点并提交申请',
  audience: '正在推广产品的独立创业者、企业增长团队和开发者',
  campaign: 'ShareX GTM 试点',
  destination: 'https://sharex.us/?trial=1',
  brand: '展示一个具体使用场景，最后邀请试用。不要添加序号、标签、营销数字、占位符、链接或效果承诺。',
  language: 'auto',
  tone: '简洁克制',
  days: 7,
}
const proposal = {
  ...pilot,
  prompt:
    'ShareX 帮独立创业者把一份产品简报变成中英文草稿。先在增长团队查看建议，审核后再分渠道排期。填写落地页后，每条帖子可带专属链接。效果追踪显示点击，线索和成交由本人登记或通过 API 回传。邀请读者带一个产品页和一个增长目标，开始 7 天免卡试用。',
  audience: '有落地页、亲自运营内容的独立软件创始人',
  goal: '开始免卡试用，完成第一条带专属链接的帖子',
  campaign: 'ShareX 首帖激活',
  destination: 'https://sharex.us/?start=1',
  brand:
    '首句先写读者能用产品完成的一件事，只保留一个行动。不要添加未提供的数字、占位符、链接、授权方式、费用条款或效果承诺。',
}
const original = state.routine
function matches(preset) {
  if (!original || original.interval_days !== preset.days) return false
  const { days, ...fields } = preset
  return (
    Object.keys(original.brief).length === Object.keys(fields).length &&
    Object.keys(fields).every((k) => JSON.stringify(fields[k]) === JSON.stringify(original.brief[k]))
  )
}
const previousPilot = matches(pilot)
function checksum(value) {
  return createHash('sha256')
    .update(value ?? '')
    .digest('hex')
}
const untouched =
  original?.interval_days === 7 &&
  original.next_run === Date.parse('2027-01-01T14:24:18.536Z') &&
  original.brief?.language === 'auto' &&
  original.brief?.tone === '简洁克制' &&
  JSON.stringify(original.brief.channels) === JSON.stringify(proposal.channels) &&
  checksum(original.brief.prompt) === '96701b64497fa2e49e0b5dac3f4d6fbcbfe3591997da9796046cf77c3c1f9bf1' &&
  checksum(original.brief.brand) === '8fa0677f89f44da25609da4d9183d6a4e365941b9b1cea74cd0623aa0fab59c8' &&
  Object.keys(original.brief).every((k) => ['prompt', 'channels', 'brand', 'tone', 'language'].includes(k))
if (process.argv.includes('--start') && !original) {
  await call('routine', { ...proposal, next: Date.now() + 5000 })
}
if (process.argv.includes('--pivot')) {
  if (untouched && original.next_run > Date.now())
    await call('routine', { ...proposal, next: original.next_run })
  else console.log('Skipped. The saved plan does not match the original seed.')
}
if (process.argv.includes('--self-service')) {
  if (previousPilot && original.next_run > Date.now() && state.billing?.status === 'internal') {
    await call('routine', { ...proposal, next: original.next_run })
  } else if (!matches(proposal)) throw Error('Plan changed. No write performed.')
}
const website = {
  ...proposal,
  campaign: 'ShareX 站内 · 新品发布文案',
  channels: ['other'],
  language: 'zh',
  prompt:
    '为 ShareX 自有网站免费文案工具写一段介绍。访客可以输入公开产品更新，预览小红书和 LinkedIn 草稿，复制或注册保存。工作区试用 7 天，无需信用卡。追踪链接记录点击，线索和成交由工作区自行登记或回传。',
  audience: '每周自己推广产品的独立开发者',
  goal: '在官网输入一条产品更新，试写并保存两版草稿',
  brand:
    '只写官网栏目草稿。用具体的功能与读者受益举例，不要虚构体验、销量、数字或已有客户。不要引导私信或到其他网站。',
}
if (process.argv.includes('--website')) {
  if (matches(proposal) && original.next_run > Date.now() && state.billing?.status === 'internal') {
    await call('routine', { ...website, next: original.next_run })
  } else if (!matches(website)) throw Error('Plan changed. No write performed.')
}
const after = await call('state')
if (
  process.argv.includes('--website') &&
  (after.routine?.brief.campaign !== website.campaign ||
    after.routine.next_run !== original.next_run ||
    after.routine.brief.channels.join(',') !== 'other' ||
    JSON.stringify(state.posts) !== JSON.stringify(after.posts))
)
  throw Error('Check website routine')

if ((process.argv.includes('--pivot') && untouched) || process.argv.includes('--self-service')) {
  if (
    after.routine?.brief.campaign !== proposal.campaign ||
    after.routine.next_run !== original.next_run ||
    JSON.stringify(state.posts) !== JSON.stringify(after.posts)
  )
    throw Error('Check plan and drafts')
  console.log('GTM weekly draft plan updated. Original schedule and posts verified.')
}
console.log(
  'Routine',
  after.routine
    ? {
        next: new Date(after.routine.next_run).toISOString(),
        days: after.routine.interval_days,
        gtm: [proposal.campaign, website.campaign].includes(after.routine.brief.campaign),
        websiteOnly: after.routine.brief.campaign === website.campaign,
      }
    : null,
)
console.log(
  'Status counts',
  Object.fromEntries(
    [...new Set(after.posts.map((p) => p.status))].map((status) => [
      status,
      after.posts.filter((p) => p.status === status).length,
    ]),
  ),
)
