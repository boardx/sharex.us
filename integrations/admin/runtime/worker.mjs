import { createRemoteJWKSet, jwtVerify } from 'jose'
import { modules, authorize } from '../foundation/sdk.mjs'
import { dashboard } from './dashboard.mjs'
import { snapshot } from '../adapter.mjs'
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
    if (index) {
      const nonce = crypto.randomUUID().replaceAll('-', '')
      return new Response(dashboard(input, at, nonce), {
        headers: {
          ...headers,
          'Content-Type': 'text/html; charset=utf-8',
          'Content-Security-Policy':
            headers['Content-Security-Policy'] + "; script-src 'nonce-" + nonce + "'; connect-src 'none'",
        },
      })
    }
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
