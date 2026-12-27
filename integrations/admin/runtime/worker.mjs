import { createRemoteJWKSet, jwtVerify } from 'jose'
import { modules, authorize } from '../foundation/sdk.mjs'
import { labels, snapshot } from '../adapter.mjs'
const issuer = 'https://boardx.cloudflareaccess.com'
const keys = createRemoteJWKSet(new URL(issuer + '/cdn-cgi/access/certs'), { timeoutDuration: 3500 })
const headers = {
  'Cache-Control': 'private, no-store',
  'Content-Security-Policy':
    "default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'X-Robots-Tag': 'noindex, nofollow',
}
const deny = () => new Response('Access denied', { status: 403, headers })
function view(rows, at) {
  const cards = modules
    .map(
      (k, i) =>
        `<article><small>0${i + 1} · ${k}</small><h2>${labels[k]}</h2><strong>${rows[k].count ?? 'Unknown'}</strong><footer>${rows[k].source ?? 'No evidence'} <a href="/admin/api/${k}">JSON ↗</a></footer></article>`,
    )
    .join('')
  return new Response(
    `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>ShareX · Operations</title>
 <style>*{box-sizing:border-box}body{margin:0;background:#f3f6f7;color:#122930;font:16px system-ui}main{max-width:1120px;padding:30px 5%;margin:auto}nav,footer{display:flex;justify-content:space-between;align-items:center;gap:12px}nav{border-bottom:1px solid #cad6d7;padding-bottom:18px}a{color:#006b61;font-weight:600}h1{font-size:clamp(29px,5vw,44px);letter-spacing:-.04em;margin:32px 0 6px}p{line-height:1.55;color:#445860;margin:8px 0 24px}section{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(275px,100%),1fr));gap:14px}article{padding:22px;background:white;border:1px solid #d7e2e3;border-radius:16px}small,footer{font-size:13px;color:#516571}small{text-transform:uppercase;letter-spacing:.09em;color:#08685f}strong{font-size:29px}h2{font-size:16px;margin:15px 0 6px}footer{margin-top:18px}b{font-size:20px}</style>
 <main><nav><b>ShareX</b><span>Owner · Read only</span></nav><h1>Operations</h1><p>Historical snapshot · ${at} UTC<br>Live collection is off. Unknown values have no verified evidence.</p><section>${cards}</section><p>Requests may include repeat visits. D1 records do not establish cash received. Merchant sales are excluded. Decisions and budget changes are disabled.</p></main></html>`,
    { headers: { ...headers, 'Content-Type': 'text/html; charset=utf-8' } },
  )
}
export async function handle(request, env, key = keys) {
  try {
    const u = new URL(request.url),
      index = u.pathname === '/admin' || u.pathname === '/admin/'
    const area = modules.find((k) => u.pathname === '/admin/api/' + k)
    if (
      u.origin !== 'https://sharex.us' ||
      request.method !== 'GET' ||
      u.search ||
      u.hash ||
      (!index && !area) ||
      ['Authorization', 'X-Project-Id', 'X-ShareX-Workspace'].some((h) => request.headers.has(h))
    )
      return deny()
    const token = request.headers.get('Cf-Access-Jwt-Assertion')
    if (!token || token.length > 16384 || !env.ADMIN_EMAIL || !/^[a-f0-9]{64}$/.test(env.SHAREX_AUD))
      return deny()
    const { payload: p } = await jwtVerify(token, key, {
      issuer,
      audience: env.SHAREX_AUD,
      algorithms: ['RS256'],
      requiredClaims: ['sub', 'iat', 'exp', 'email', 'type'],
      maxTokenAge: 1800,
    })
    if (
      p.type !== 'app' ||
      !Array.isArray(p.aud) ||
      p.aud.length !== 1 ||
      typeof p.sub !== 'string' ||
      !p.sub.trim() ||
      typeof p.email !== 'string' ||
      p.email.toLowerCase() !== env.ADMIN_EMAIL.toLowerCase() ||
      p.service_token_id ||
      p.common_name ||
      p.exp <= p.iat ||
      p.exp - p.iat > 1800
    )
      return deny()
    const actor = { project: 'sharex', verified: true, kind: 'human', role: 'owner', id: p.sub }
    for (const k of index ? modules : [area]) authorize(actor, 'sharex', k)
    const input = JSON.parse(env.HISTORY)
    const rows = snapshot(input)
    if (Date.parse(input.observed) > Date.now()) return deny()
    const at = new Date(input.observed).toISOString().slice(0, 16).replace('T', ' ')
    if (index) return view(rows, at)
    const { project_id, count, state } = rows[area]
    const fresh = Date.now() - Date.parse(input.observed) <= 300000
    return Response.json(
      { v: 1, project_id, area, state: fresh ? state : 'unknown', count: fresh ? count : null },
      { headers: { ...headers, 'X-ShareX-Observed': new Date(input.observed).toISOString() } },
    )
  } catch {
    return deny()
  }
}
// Never pass Cloudflare's third argument as a key resolver.
export default { fetch: (request, env) => handle(request, env) }
