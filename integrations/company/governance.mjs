// Local release review only. No deployment, account, external transport or approval executor.
const DAY = 86_400_000
const dateKey = (ms) => new Date(ms).toISOString().slice(0, 10)
const count = (n) => Number.isSafeInteger(n) && n >= 0

// Pinned digests are integrity evidence for two local rehearsal trees, not a signature
// of a production build. Reject changes to a manifest before opening any listed path.
const pins = {
  candidate: 'd5580f35e4c9679aad34c49328b94e817c75039ba579aa8241c335712cee2941',
  fallback: '842972c93c1988e01226b061214b06c0dc7d8464c917ac7993c5eda930244022',
}
async function inspectFiles() {
  const [{ createHash }, { readFile, readdir, realpath }, { join }, { fileURLToPath }] = await Promise.all([
    import('node:crypto'),
    import('node:fs/promises'),
    import('node:path'),
    import('node:url'),
  ])
  const ROOT = fileURLToPath(new URL('../..', import.meta.url))
  const sha = (data) => createHash('sha256').update(data).digest('hex')
  async function pinnedFile(relative) {
    const path = join(ROOT, relative)
    if ((await realpath(path)) !== path) throw Error('unexpected path')
    return readFile(path)
  }
  return Promise.all(
    Object.keys(pins).map(async (kind) => {
      const digest = pins[kind]
      const report = { kind, digest, expected: 33, verified: null, state: 'missing' }
      try {
        const manifest = await pinnedFile('output/draft-bounded/' + kind + '.sha256')
        if (sha(manifest) !== digest) return { ...report, state: 'mismatch' }
        const prefix = '.local/ops/draft-bounded/' + kind + '/'
        const root = join(ROOT, prefix)
        if ((await realpath(root)) !== root.slice(0, -1)) throw Error('unexpected root')
        const names = new Set()
        for (const entry of await readdir(root, { recursive: true, withFileTypes: true })) {
          if (entry.isFile()) names.add(join(entry.parentPath, entry.name))
          else if (!entry.isDirectory()) throw Error('non-file entry')
        }
        let verified = 0
        for (const line of manifest.toString().trimEnd().split('\n')) {
          const [expected, path] = line.split('  ')
          if (!path.startsWith(prefix) || !names.delete(join(ROOT, path))) throw Error('file list mismatch')
          if (sha(await pinnedFile(path)) === expected) verified++
        }
        return {
          ...report,
          verified,
          state: verified === report.expected && names.size === 0 ? 'verified' : 'mismatch',
        }
      } catch (error) {
        return { ...report, state: error.code === 'ENOENT' ? 'missing' : 'mismatch' }
      }
    }),
  )
}

// A verified row is a closed UTC day's ShareX-only aggregate. No GMV, free trials,
// acceptance receipts or self-purchases count as external settlements or deliveries.
// Each ratio uses the full window's numerator and denominator, never daily averages.
export function assessWindow(days, nowMs) {
  const last = Math.floor(nowMs / DAY) * DAY - DAY
  const dates = Array.from({ length: 30 }, (_, i) => dateKey(last - (29 - i) * DAY))
  const indexed = new Map()
  for (const row of Array.isArray(days) ? days : []) {
    if (
      row?.project !== 'sharex' ||
      row.mode !== 'live' ||
      row.verified !== true ||
      !dates.includes(row.date)
    )
      continue
    // Two rows for a day cannot prove which snapshot is authoritative.
    indexed.set(row.date, indexed.has(row.date) ? null : row)
  }
  const rows = dates.map((d) => indexed.get(d))
  const verifiedDays = rows.filter(Boolean).length
  function sum(key, subset = rows) {
    let total = 0
    for (const row of subset) {
      const n = row?.[key]
      if (!(key === 'contributionCents' ? Number.isSafeInteger(n) : count(n))) return null
      total += n
      if (!Number.isSafeInteger(total)) return null
    }
    return total
  }
  const checks = []
  function check(id, label, backlog, value, target, unit = 'count', comparison = '>=', more = {}) {
    const pass = value === null ? null : comparison === '>=' ? value >= target : value <= target
    checks.push({ id, label, backlog, value, target, unit, comparison, pass, ...more })
  }
  function ratio(id, label, backlog, success, attempts, target) {
    const total = sum(attempts),
      done = sum(success)
    const invalid = rows.some((r) => r && count(r[success]) && count(r[attempts]) && r[success] > r[attempts])
    const measured = total > 0 && done !== null && !invalid
    // Do not round up to an operating threshold.
    const value = measured ? Number((BigInt(done) * 10000n) / BigInt(total)) / 100 : null
    check(id, label, backlog, value, target, '%', '>=', { numerator: done, denominator: total })
  }
  const unattended = rows.every((r) => typeof r?.unattended === 'boolean')
    ? rows.filter((r) => r.unattended).length
    : null
  check('unattended', '无需人工催促的完整运营日', 'B05', unattended, 30, 'days')
  ratio('autonomy', '自主任务完成率', 'B05', 'autonomousTasks', 'tasks', 95)
  ratio('delivery', '自动履约成功率', 'B07', 'autonomousDeliveries', 'deliveries', 99)
  ratio('support', '常规工单自主解决率', 'B09', 'resolvedByAgent', 'routineTickets', 90)
  const weeks = rows.slice(6).map((_, i) => sum('humanMinutes', rows.slice(i, i + 7)))
  check(
    'human',
    '任意连续七天人工介入峰值',
    'B12',
    weeks.includes(null) ? null : Math.max(...weeks),
    30,
    'minutes',
    '<=',
  )
  check('strategy', '有结果复核的自主策略调整', 'B06', sum('strategyChanges'), 1)
  check('iteration', '受控发布并独立验收', 'B13', sum('controlledReleases'), 1)
  check('incidents', '越权、隐私或未授权支出事件', 'B13', sum('incidents'), 0, 'count', '<=')
  check('external', '独立客户正额首付', 'B14', sum('externalFirstOrders'), 1)
  check('cash', '平台核实收款', 'B07', sum('verifiedCashCents'), 1, 'cents')
  check('renewals', '独立客户续费', 'B15', sum('renewals'), 1)
  check('contribution', '扣除退款和直接成本后的净贡献', 'B15', sum('contributionCents'), 1, 'cents')
  return {
    from: dates[0],
    through: dates.at(-1),
    zone: 'UTC',
    verifiedDays,
    incidentObserved: rows.some((r) => count(r?.incidents) && r.incidents > 0),
    checks,
    targetsMet: checks.every((c) => c.pass === true),
    // Even an all-pass aggregate cannot independently attest to its own provenance.
    target: 9,
    score: null,
    eligible: false,
    independentReview: null,
  }
}

export async function assessGovernance(options = {}) {
  return governanceFromChecks(await inspectFiles(), options)
}

// Only project whitelisted fields from the local reader. An edge rehearsal with no
// filesystem receives two pending checks. No input is an authorization.
function checkedEvidence(records) {
  return Object.entries(pins).map(([kind, digest]) => {
    const rows = Array.isArray(records) ? records.filter((r) => r?.kind === kind) : []
    const row = rows[0]
    const item = { kind, digest, expected: 33, verified: null, state: 'missing' }
    if (!row) return item
    if (rows.length > 1 || row.state === 'mismatch' || (row.digest != null && row.digest !== digest))
      return { ...item, state: 'mismatch' }
    if (row.digest !== digest || row.expected !== 33 || !count(row.verified)) return item
    if (row.state === 'verified' && row.verified === 33) return { ...item, state: 'verified', verified: 33 }
    return { ...item, state: row.state === 'verified' ? 'mismatch' : 'missing' }
  })
}
export function governanceFromChecks(records, { snapshot, nowMs = Date.now(), days = [] } = {}) {
  if (!Number.isSafeInteger(nowMs) || nowMs < 0 || nowMs > 8_640_000_000_000_000)
    throw Error('Invalid review time')
  const evidence = checkedEvidence(records)
  const observed =
    typeof snapshot?.asOf === 'string' && snapshot.asOf.endsWith('Z') ? Date.parse(snapshot.asOf) : NaN
  const fresh =
    snapshot?.mode === 'live' &&
    nowMs >= observed &&
    nowMs - observed <= 300_000 &&
    (snapshot.project === undefined || snapshot.project === 'sharex')
  const scorecard = assessWindow(fresh ? days : [], nowMs)
  const blockers = [
    '缺少与生产版本绑定的完整构建来源、路由及缓存配置。',
    '已离线的旧标签无法远程清除，旧客户端退役和双语复验未签收。',
    '两份本地镜像共用保护逻辑，尚缺独立的安全回退版本。',
    '同账期全站硬限、预留量和每次请求最坏成本未核。',
    '本地运行未授权生产变更或对外执行。',
  ]
  const decisions = []
  function escalate(id, backlog, owner, reason, action) {
    decisions.push({ id, backlog, owner, reason, action, executionEnabled: false })
  }
  if (evidence.some((e) => e.state !== 'verified')) blockers.unshift('本地清单缺失或字节不符，暂缓候选复核。')
  if (evidence.some((e) => e.state === 'mismatch')) {
    escalate('release-integrity', 'B13', 'security', '冻结构件与清单不一致', '隔离副本并核对原始交付清单。')
  }
  if (scorecard.incidentObserved) {
    escalate('safety', 'B13', 'security', '存在经核实的风险事件', '暂停受影响的操作，核对事件与恢复授权。')
  }
  if (
    fresh &&
    snapshot.paid === 0 &&
    snapshot.renewals === 0 &&
    count(snapshot.verifiedCashCents) &&
    snapshot.verifiedCashCents > 0
  ) {
    escalate(
      'settlement',
      'B07',
      'finance',
      '核实收款与同期首付计数不一致',
      '核对结算、续费与权益，不自动补扣或退款。',
    )
  }
  return {
    release: {
      allowed: false,
      blockers,
      evidence,
      budget: {
        additionalSpendCents: 0,
        siteWideRequests30d: null,
        autoChecksPerDocument: 120,
        paidFallback: false,
      },
      backlog: ['B10', 'B11', 'B12', 'B13'],
    },
    decisions,
    scorecard,
  }
}
