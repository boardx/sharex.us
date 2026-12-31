import { createServer } from 'node:http'
import { once } from 'node:events'
import { readFileSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { root } from './archive.mjs'
import { localDB } from './local-db.mjs'
import { journal, control } from './kernel.mjs'
import { playgroundExample } from './adviser.mjs'
import { present, runDue, localActors } from './runner.mjs'
import { renderLanding } from './growth.mjs'
import { createPlan } from './product/plan.mjs'
import { checkedReceipts } from './receipts.mjs'
import { backlog, work } from './pages.mjs'
const files = {
  '/': 'ui/index.html',
  '/app.js': 'ui/app.js',
  '/style.css': 'ui/style.css',
  '/product/': 'product/index.html',
  '/product/app.js': 'product/app.js',
  '/product/style.css': 'product/style.css',
}
const read = (path) => readFileSync(new URL(path, import.meta.url))
async function body(req) {
  let size = 0
  const parts = []
  for await (const chunk of req) {
    size += chunk.length
    if (size > 8192) throw Error()
    parts.push(chunk)
  }
  return JSON.parse(Buffer.concat(parts).toString('utf8'))
}
export async function serve({ port = 4178, path = ':memory:', schedule = true, source } = {}) {
  const db = localDB(path),
    store = await journal(db, 'historical')
  let running = null,
    timer,
    nextDue = null,
    fault = false
  const handlers = localActors(playgroundExample)
  const cadence = 15 * 60 * 1000
  function tick() {
    if (!running)
      running = runDue(store, { handlers, source })
        .then((n) => {
          fault = false
          return n
        })
        .catch(() => {
          fault = true
          return 0
        })
        .finally(() => {
          running = null
        })
    return running
  }
  await tick()
  async function report() {
    const r = present(await store.read(), Date.now(), nextDue)
    r.operations.inputError = fault
    // An approximate historical account reading is display-only and cannot authorize calls.
    try {
      const meter = JSON.parse(read('../../output/company-v1/ai-meter.json'))
      if (
        meter.basis === 'shared-account' &&
        /^\d{4}-\d{2}-\d{2}$/.test(meter.periodUTC) &&
        /^\d+(\.\d+)?k?$/.test(meter.displayedToday)
      )
        r.operations.workersAI = {
          dayUTC: meter.periodUTC,
          account: meter.displayedToday,
          project: null,
          available: null,
        }
    } catch {}
    return r
  }
  let origin
  const server = createServer(async (req, res) => {
    const text = (code, content, type = 'text/plain') => {
      res.writeHead(code, {
        'content-type': type + '; charset=utf-8',
        'cache-control': 'private, no-store',
        'referrer-policy': 'no-referrer',
        'x-content-type-options': 'nosniff',
        'cross-origin-resource-policy': 'same-origin',
        'content-security-policy':
          "default-src 'none'; script-src 'self'; connect-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; form-action 'none'; base-uri 'none'",
      })
      res.end(content)
    }
    const json = (value) => text(200, JSON.stringify(value), 'application/json')
    try {
      const home =
        req.method === 'GET' &&
        ['/', '/product/'].includes(req.url) &&
        req.headers['sec-fetch-mode'] === 'navigate'
      if (
        !origin ||
        'http://' + req.headers.host !== origin ||
        (req.headers.origin && req.headers.origin !== origin) ||
        (!home && !['none', 'same-origin', undefined].includes(req.headers['sec-fetch-site']))
      )
        return text(403, 'Local only')
      const p = req.url
      if (req.method === 'GET') {
        if (Object.hasOwn(files, p))
          return text(
            200,
            read(files[p]),
            p.endsWith('.js') ? 'text/javascript' : p.endsWith('.css') ? 'text/css' : 'text/html',
          )
        if (p === '/api/report') return json(await report())
        if (p === '/work') return text(200, work(await report()), 'text/html')
        if (p === '/landing') {
          const s = await store.read()
          const preview = s.previewPrior ? s.prior : s.last
          if (
            !preview?.output.review.preview ||
            fault ||
            s.dead ||
            s.pending?.some((x) => x.backlog === 'B13')
          )
            return text(409, 'Preview paused. Review the evidence in the console.')
          return text(200, renderLanding(preview.output.growth), 'text/html')
        }
        if (p === '/backlog') {
          return text(200, backlog(checkedReceipts()), 'text/html')
        }
        return text(404, 'Not found')
      }
      if (req.method !== 'POST') return text(405, 'Method unavailable')
      if (req.headers.origin !== origin || req.headers['content-type']?.split(';')[0] !== 'application/json')
        return text(403, 'Local only')
      if (p === '/product/plan') {
        try {
          return json(createPlan(await body(req)))
        } catch {
          return text(400, 'Invalid public brief')
        }
      }
      if (req.headers['x-sharex-local'] !== '1') return text(403, 'Local control required')
      if (
        !['/api/tick', '/api/pause', '/api/resume', '/api/rollback', '/api/restore', '/api/retry'].includes(p)
      )
        return text(404, 'Not found')
      if (JSON.stringify(await body(req)) !== '{}') return text(400, 'Empty input required')
      if (p !== '/api/tick' && !(await control(store, p.slice(5))))
        return text(409, 'Local state changed. Refresh first.')
      if (['/api/tick', '/api/resume', '/api/retry'].includes(p)) {
        await tick()
        // Manual re-entry may install a sooner retry. Do not wait 15 minutes for it.
        if ((await store.read()).active?.after) await scheduleNext()
      }
      return json(await report())
    } catch {
      return text(400, 'Local request unavailable')
    }
  })
  server.listen(port, '127.0.0.1')
  await once(server, 'listening')
  origin = 'http://127.0.0.1:' + server.address().port
  async function scheduleNext() {
    if (!schedule || !server.listening) return
    let delay = cadence
    try {
      const s = await store.read()
      if (!s.paused && !s.dead && s.active?.after)
        delay = Math.max(1000, Math.min(cadence, s.active.after - Date.now()))
    } catch {
      fault = true
    }
    if (!server.listening) return
    clearTimeout(timer)
    nextDue = new Date(Date.now() + delay).toISOString()
    timer = setTimeout(async () => {
      await tick()
      await scheduleNext()
    }, delay)
  }
  await scheduleNext()
  return {
    origin,
    report,
    close: async () => {
      clearTimeout(timer)
      server.closeAllConnections()
      await new Promise((resolve) => server.close(resolve))
      await running
      db.close()
    },
  }
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const dir = join(root, '.local/company')
  mkdirSync(dir, { recursive: true, mode: 0o700 })
  const app = await serve({ path: join(dir, 'ops.sqlite') })
  console.log('ShareX local · ' + app.origin)
  for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, () => app.close())
}
