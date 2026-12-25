// Public checks only. Does not consume inference or send messages.
const base = process.argv.includes('--worker')
  ? 'https://sharex-studio.boardx.workers.dev'
  : 'https://sharex.us'
let failed = false
for (const [route, type] of [
  ['/', 'text/html'],
  ['/api/health', 'application/json'],
  ['/agents', 'text/html'],
  ['/openapi.json', 'application/json'],
  ['/llms.txt', 'text/plain'],
]) {
  try {
    const r = await fetch(base + route, { redirect: 'error', signal: AbortSignal.timeout(15000) })
    const mime = r.headers.get('content-type') || ''
    if (!r.ok || !mime.includes(type)) throw Error('HTTP ' + r.status + ' ' + mime)
    if (route === '/api/health') {
      const data = await r.json()
      if (!data.ok || !data.ai) throw Error('Worker bindings unavailable')
      console.log('Cron last seen', data.cron ? new Date(data.cron).toISOString() : 'pending')
      if (!data.cron || Date.now() - data.cron > 300000) throw Error('Check scheduled handler')
    } else if (type === 'text/html') {
      const html = await r.text()
      if (!html.includes('ShareX') || (route === '/' && !html.includes('id="root"')))
        throw Error('Unexpected content')
    } else await r.body.cancel()
    console.log(base + route, r.status, mime)
  } catch (e) {
    failed = true
    console.error(route, e.message, e.cause?.code ?? '')
  }
}
if (base === 'https://sharex.us') {
  try {
    const r = await fetch('https://www.sharex.us/agents', {
      redirect: 'manual',
      signal: AbortSignal.timeout(15000),
    })
    console.log('www', r.status, r.headers.get('location'))
    if (r.status !== 308 || r.headers.get('location') !== base + '/agents') failed = true
  } catch (e) {
    failed = true
    console.error('www', e.message)
  }
}
if (failed) process.exitCode = 1
