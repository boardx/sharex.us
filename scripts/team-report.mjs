// Owner-only, read-only unless --verify-ai is explicitly requested. Never print source material.
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { team } from '../src/team/index.ts'
const verify = process.argv.includes('--verify-ai')
const key = readFileSync('.local/remote-owner.txt', 'utf8').trim()
async function query(path, data) {
  const response = await fetch('https://sharex.us/api/team' + path, {
    method: data ? 'POST' : 'GET',
    redirect: 'error',
    signal: AbortSignal.timeout(42000),
    headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' },
    body: data ? JSON.stringify(data) : undefined,
  })
  if (!response.ok) throw Error('Team HTTP ' + response.status)
  return response.json()
}
const { tasks, roles, counts } = await query('')
assert.equal(tasks.length, 100)
assert.equal(roles.length, 10)
assert.equal(new Set(tasks.map((t) => t.id)).size, 100)
for (const role of team) {
  const batch = tasks.filter((t) => t.role === role.id)
  assert.equal(batch.length, 10)
  const trusted = role.run({ workspace: null, connections: [], routine: null, posts: [] }, Date.now())
  for (const t of trusted) assert.ok(batch.some((item) => item.id === t.id))
  const first = batch.find((t) => t.phase !== 'done' && t.priority)
  const label = trusted.find((t) => t.id === first?.id)?.title
  console.log(
    role.name,
    first ? 'R' + first.id + ' ' + label : '暂无待处理事项',
    '本周',
    batch.filter((t) => t.phase === 'working').length,
    '到期复盘',
    batch.filter((t) => t.revisit).length,
  )
}
console.log('自营工作区 · 已交付帖累计数据', counts, '不包含客户工作区，不计作订阅收入。')
if (verify) {
  // Generate one private work product. Neither drafts nor progress are saved.
  const t = tasks.find((t) => t.id === 101)
  const brief = await query('/brief', {
    id: t.id,
    revision: t.revision,
    target: t.postId ?? null,
    level: t.priority,
  })
  assert.ok(
    [brief.proposal, brief.deliverable, brief.review].every(
      (v) => typeof v === 'string' && v.trim().length > 0,
    ),
  )
  console.log('工作稿结构验证', brief.source === 'ai' ? 'Workers AI' : '规则模板')
  if (brief.source !== 'ai') process.exitCode = 1
}

// Optional internal kickoff. Spend at most one request per role, never at cron time.
if (process.argv.includes('--meeting')) {
  const { mkdirSync, writeFileSync } = await import('node:fs')
  const { looksPrivate } = await import('../src/team/architect.ts')
  const { monthlyCatalog } = await import('../src/stripe-catalog.ts')
  const topics = [101, 116, 121, 131, 141, 152, 161, 174, 183, 191]
  const date = new Date().toISOString()
  const body = [
    '# ShareX · 增长团队内部工作稿',
    '',
    date + ' · 自营工作区 · 未发布',
    '',
    '以下是按岗位起草的内部提案。涉及数据、渠道、价格和授权的内容需要负责人核实。工作稿不代表已执行的操作。',
    '',
  ]
  const safe = (s) =>
    typeof s === 'string' &&
    !looksPrivate.test(s) &&
    !s.includes(key) &&
    !Object.values(monthlyCatalog.prices).some((price) => s.includes(price)) &&
    !/https?:|@|[<>]|\]\(/iu.test(s)
  for (let i = 0; i < team.length; i++) {
    const role = team[i]
    const choice =
      tasks.find((t) => t.role === role.id && t.phase !== 'done' && t.priority >= 2) ??
      tasks.find((t) => t.id === topics[i])
    const title = role
      .run({ workspace: null, posts: [], connections: [], routine: null }, Date.now())
      .find((t) => t.id === choice.id).title
    body.push('## ' + role.name + ' · R' + choice.id + ' ' + title, '')
    try {
      const brief = await query('/brief', {
        id: choice.id,
        revision: choice.revision,
        target: choice.postId ?? null,
        level: choice.priority,
      })
      const fields = [brief.proposal, brief.deliverable, brief.review]
      if (!fields.every(safe)) throw Error()
      const via = brief.source === 'ai' ? 'Workers AI' : '规则模板'
      body.push(
        via + ' · 待审核',
        '',
        ...fields.flatMap((v, j) => ['**' + ['建议', '工作稿', '复盘'][j] + '**', '', v, '']),
      )
      console.log(role.name, via)
    } catch {
      body.push('本轮未取得可安全保存的工作稿，请在工作区复核。', '')
      console.log(role.name, '待复核')
      process.exitCode = 1
    }
  }
  mkdirSync('.local', { recursive: true, mode: 0o700 })
  const file = '.local/meeting-' + date.replace(/[^0-9]/g, '') + '.md'
  writeFileSync(file, body.join('\n'), { mode: 0o600, flag: 'wx' })
  console.log('内部工作稿', file)
}
