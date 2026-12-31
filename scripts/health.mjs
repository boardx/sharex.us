// Public checks only. Does not consume inference or send messages.
const base = process.argv.includes('--worker')
  ? 'https://sharex-studio.boardx.workers.dev'
  : 'https://sharex.us'
let failed = false
for (const [route, type] of [
  ['/', 'text/html'],
  ['/en', 'text/html'],
  ['/zh', 'text/html'],
  ['/launch-tracker', 'text/html'],
  ['/launch-playbook', 'text/html'],
  ['/examples.js', 'javascript'],
  ['/tracker.js', 'javascript'],
  ['/sitemap.xml', 'xml'],
  ['/policies-en', 'text/html'],
  ['/api/health', 'application/json'],
  ['/agents', 'text/html'],
  ['/terms', 'text/html'],
  ['/privacy', 'text/html'],
  ['/openapi.json', 'application/json'],
  ['/llms.txt', 'text/plain'],
]) {
  try {
    const r = await fetch(base + route, {
      headers: { 'User-Agent': 'ShareXPreview' },
      redirect: 'error',
      signal: AbortSignal.timeout(15000),
    })
    const mime = r.headers.get('content-type') || ''
    if (!r.ok || !mime.includes(type)) throw Error('HTTP ' + r.status + ' ' + mime)
    if (route === '/api/health') {
      const data = await r.json()
      if (!data.ok || !data.ai) throw Error('Worker bindings unavailable')
      console.log('Stripe mode', data.billing)
      console.log('Cron last seen', data.cron ? new Date(data.cron).toISOString() : 'pending')
      if (!data.cron || Date.now() - data.cron > 300000) throw Error('Check scheduled handler')
    } else if (type === 'text/html') {
      const html = await r.text()
      if (route === '/zh' || route === '/en') {
        const expected = route === '/zh' ? 'zh-CN' : 'en'
        if (
          !html.includes('lang="' + expected + '"') ||
          !html.includes('rel="canonical" href="' + base + route + '"') ||
          !html.includes('data-example="saas"') ||
          !html.includes('src="/examples.js"')
        )
          throw Error('Missing locale, canonical or launch samples')
      }
      if (route === '/launch-tracker' && !html.includes('src="/tracker.js"'))
        throw Error('Tracking tool script missing')
      if (
        !html.includes('ShareX') ||
        (route === '/' && !html.includes('id="root"') && !html.includes('english.js'))
      )
        throw Error('Unexpected content')
    } else if (route === '/sitemap.xml') {
      const xml = await r.text()
      if (!['/en', '/zh', '/launch-tracker'].every((p) => xml.includes('<loc>' + base + p + '</loc>')))
        throw Error('Missing sitemap URL')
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
