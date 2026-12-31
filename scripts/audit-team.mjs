import { readFileSync, writeFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { runTeam, team } from '../src/team/index.ts'

const now = Date.UTC(2027, 0, 19)
const empty = { workspace: null, connections: [], posts: [], routine: null }
const statuses = ['draft', 'scheduled', 'sent', 'done', 'manual', 'unknown', 'failed', 'sending', 'cancelled']
const scenario = {
  ...empty,
  workspace: { id: 'fixture', name: '测试' },
  posts: Array.from({ length: 500 }, (_, i) => ({
    id: 'item-' + i,
    channel: i % 2 ? 'linkedin' : 'xiaohongshu',
    status: statuses[i % statuses.length],
    content: (i % 2 ? 'Which buyer would book a demo?' : '独立顾问如何核实商机？') + i,
    detail: '',
    remote_id: null,
    due: now - (i - 50) * 3600000,
    updated: now - i * 10000,
    attempts: 0,
    next_try: now,
    connection: null,
    clicks: i % 50,
    leads: i % 5,
    sales: i % 3 === 0 ? 1 : 0,
    revenue_cents: i % 3 === 0 ? 800 : 0,
    campaign: '活动' + (i % 17),
    destination: 'https://example.org/start',
  })),
}
const range = Array.from({ length: 100 }, (_, i) => 101 + i)
assert.equal(new Set(team.map((r) => r.id)).size, 10)
const observed = new Map()
for (const input of [empty, scenario]) {
  const original = structuredClone(input)
  const result = runTeam(input, now)
  assert.deepEqual(original, input)
  assert.deepEqual(runTeam(input, now), result)
  assert.deepEqual(
    result.tasks.map((t) => t.id).sort((a, b) => a - b),
    range,
  )
  assert.equal(new Set(result.tasks.map((t) => t.title)).size, 100)
  for (const t of result.tasks) {
    assert.equal(t.role, team[Math.floor((t.id - 101) / 10)].id)
    for (const field of ['metric', 'title', 'evidence', 'next'])
      assert.ok(t[field]?.trim(), 'R' + t.id + ' missing ' + field)
    if (t.action === 'post')
      assert.ok(
        input.posts.some((p) => p.id === t.postId),
        'R' + t.id + ' missing target',
      )
    assert.ok([0, 1, 2, 3].includes(t.priority))
    if (!observed.has(t.id) || t.priority > observed.get(t.id).priority) observed.set(t.id, t)
  }
}
const suite = team.map((r) => 'test/team-' + r.id + '.test.ts')
const tap = execFileSync(
  process.execPath,
  ['--import', 'tsx', '--test', '--test-reporter=tap', '--test-concurrency=3', ...suite],
  { encoding: 'utf8', maxBuffer: 2000000 },
)
const checks = [...tap.matchAll(/^ok \d+ - R(\d{3}) (.+)$/gm)]
assert.deepEqual(
  checks.map((m) => +m[1]).sort((a, b) => a - b),
  range,
)
assert.doesNotMatch(tap, /^not ok|# SKIP|# TODO/m)
const doc = [
  '# ShareX 增长团队 · R101–R200',
  '',
  '[进入工作区](https://sharex.us/?team=1) · [周会与目标口径](growth.md) · [上一百轮](iterations-100.md)',
  '',
  '十个岗位各增加十项可运行的判断或工作方法。每行列出一个独立改动、它观察的指标、对应操作和一项已通过的行为测试。这里的轮次是产品研发迭代，未声称完成一百场市场实验或带来已验证的营收增长。',
  '',
  '运行 `npm run audit:team`，重新执行每项岗位测试，并在空工作区与 500 条模拟帖子中检查各项是否可以复现、有明确目标和可用入口。运行 `npm run audit:team -- --write` 可在验证通过后更新本表。不同场景中的实际操作会随工作区状态变化。',
  '',
]
const steps = {
  compose: '起草帖子',
  post: '定位帖子',
  tracking: '查看效果',
  channels: '管理渠道',
  routine: '周期计划',
  keys: 'Agent 权限',
  billing: '订阅',
  signup: '试用',
  support: '联系支持',
  calendar: '日历',
}
for (const r of team) {
  doc.push(
    '## ' + r.name,
    '',
    r.mission,
    '',
    '[岗位实现](../src/team/' + r.id + '.ts) · [场景测试](../test/team-' + r.id + '.test.ts)',
    '',
    '| 轮次 | 能力 | 指标 | 示例入口 | 验收行为 |',
    '| --- | --- | --- | --- | --- |',
  )
  for (const id of range.filter((i) => observed.get(i).role === r.id)) {
    const t = observed.get(id)
    const test = checks.find((m) => Number(m[1]) === id)[2]
    assert.ok(readFileSync('test/team-' + r.id + '.test.ts', 'utf8').includes('R' + id + ' '))
    assert.ok(steps[t.action])
    doc.push(
      '| ' +
        ['R' + id, t.title, t.metric, steps[t.action], test].map((v) => v.replaceAll('|', '／')).join(' | ') +
        ' |',
    )
  }
  doc.push('')
}
const path = 'docs/iterations-200.md'
if (process.argv.includes('--write')) writeFileSync(path, doc.join('\n'))
assert.equal(
  readFileSync(path, 'utf8'),
  doc.join('\n'),
  'Ledger and roles differ. Regenerate after reviewing the changes.',
)
console.log(
  'R101–200 verified: 10 roles, 100 distinct task IDs, 100 passing scenario tests, 0/500-post replay and ledger match.',
)
