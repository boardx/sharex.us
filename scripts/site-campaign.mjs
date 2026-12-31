// Owner-only. Never delivers to a social platform. The public copy is released with the site.
import { readFileSync } from 'node:fs'
import { campaignId as id } from './acquisition.mjs'
const content =
  '写一句产品更新，预览小红书和 LinkedIn 两版草稿。\n\n比如，把「预约页新增自助改期」写成客户看得懂的好处。客户可以自己换时间，顾问也少了几轮来回确认。\n\n在 ShareX 免注册试写。满意后，免费创建工作区保存草稿、审核并生成追踪链接。'
const destination = 'https://sharex.us/?start=1'
const campaign = 'ShareX 站内 · 新品发布文案'
const token = readFileSync('.local/remote-owner.txt', 'utf8').trim()
const call = async (path, body) => {
  const r = await fetch('https://sharex.us/api/' + path, {
    method: body ? 'POST' : 'GET',
    headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
    redirect: 'error',
  })
  if (!r.ok) throw Error('HTTP ' + r.status)
  return r.json()
}
async function current() {
  const s = await call('state')
  if (s.billing?.status !== 'internal') throw Error('Expected an operator workspace')
  const p = s.posts.find((x) => x.id === id)
  if (
    p &&
    (p.content !== content ||
      p.channel !== 'other' ||
      p.connection != null ||
      p.destination !== destination ||
      p.campaign !== campaign)
  )
    throw Error('Campaign mismatch')
  return p
}
const p = await current()
if (process.argv.includes('--stage') && !p) {
  await call('posts', {
    approved: true,
    items: [{ id, channel: 'other', connection: null, content, campaign, destination, due: Date.now() }],
  })
}
if (process.argv.includes('--confirm') && p?.status === 'manual') {
  const page = await fetch('https://sharex.us/launch?lang=zh', {
    redirect: 'error',
    headers: { 'User-Agent': 'ShareXPreview/1.0' },
  })
  const html = await page.text()
  const link = await fetch('https://sharex.us/r/' + id, { method: 'HEAD', redirect: 'manual' })
  const u = new URL(link.headers.get('location'))
  if (
    !page.ok ||
    !html.includes('/r/' + id) ||
    !html.includes('新品发布文案') ||
    !html.includes('launch.js') ||
    link.status !== 302 ||
    u.origin !== 'https://sharex.us' ||
    u.searchParams.get('start') !== '1' ||
    u.searchParams.get('sx_post') !== id
  )
    throw Error('Release unverified')
  await call('action', { action: 'done', id })
}
const result = await current()
console.log({ campaign, status: result?.status, clicks: result?.clicks })
