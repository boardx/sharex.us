// Unmounted project adapter. Only the host can supply an existing role directory.
// No fallback to workspace secrets, inbox access, role claims, or identity headers.
import { projectWorker } from './foundation/worker.mjs'
import { modules, roles } from './foundation/sdk.mjs'
const project = 'sharex'
export const labels = Object.freeze({
  overview: 'Healthy HTTP checks',
  customers: 'Registered workspaces',
  gtm: 'Launch page requests',
  finance: 'First paid workspaces · D1',
  agents: 'Agent failures',
  support: 'Open tickets',
  resources: 'Allocated credit · USD cents',
  decisions: 'Pending reviews',
  audit: 'Access changes',
})
const allowedSources = {
  overview: 'health',
  customers: 'acquisition',
  gtm: 'acquisition',
  finance: 'acquisition',
  support: 'growth',
}
export function snapshot({ project_id, observed, health200, counts, openTickets }) {
  if (
    project_id !== project ||
    typeof observed !== 'string' ||
    !Number.isFinite(Date.parse(observed)) ||
    !observed.endsWith('Z')
  )
    throw Error('invalid snapshot')
  const values = {
    overview: health200,
    customers: counts?.all_signups,
    gtm: counts?.page_requests,
    finance: counts?.all_paid,
    support: openTickets,
  }
  return Object.freeze(
    Object.fromEntries(
      modules.map((area) => {
        const count = values[area] ?? null
        if (count !== null && (!Number.isSafeInteger(count) || count < 0)) throw Error('invalid count')
        return [
          area,
          Object.freeze({
            project_id: project,
            area,
            state: count === null ? 'unknown' : 'verified',
            count,
            source: count === null ? null : allowedSources[area],
            observed: count === null ? null : observed,
          }),
        ]
      }),
    ),
  )
}
const deny = () => new Response(null, { status: 403, headers: { 'Cache-Control': 'private, no-store' } })
export function candidate({ directory, evidence, now = Date.now } = {}) {
  const worker = projectWorker(
    project,
    async (p, identity) => {
      if (
        p !== project ||
        typeof identity.sub !== 'string' ||
        !identity.sub.trim() ||
        identity.type === 'service_token' ||
        identity.service_token_id ||
        identity.service_token_status
      )
        throw Error()
      const member = await directory?.(project, identity.sub)
      if (
        !member ||
        member.project !== project ||
        member.kind !== 'human' ||
        member.id !== identity.sub ||
        member.active !== true ||
        typeof member.role !== 'string' ||
        !Object.hasOwn(roles, member.role) ||
        member.role === 'agent' ||
        !Number.isSafeInteger(member.expires) ||
        member.expires <= now()
      )
        throw Error()
      return { project, kind: 'human', verified: true, id: member.id, role: member.role }
    },
    async (p, area) => {
      const row = evidence?.[area]
      if (!row || p !== project || row.project_id !== p || row.area !== area) throw Error()
      const age = now() - Date.parse(row.observed)
      const verified =
        row.state === 'verified' &&
        allowedSources[area] &&
        row.source === allowedSources[area] &&
        age >= 0 &&
        age <= 300000 &&
        row.count !== null
      return {
        project_id: project,
        area,
        state: verified ? 'verified' : 'unknown',
        count: verified ? row.count : null,
      }
    },
  )
  return {
    async fetch(request, env, ctx) {
      const url = new URL(request.url)
      if (
        url.origin !== 'https://sharex.us' ||
        request.method !== 'GET' ||
        url.search ||
        url.hash ||
        ['Authorization', 'X-ShareX-Workspace', 'X-Project-Id'].some((h) => request.headers.has(h))
      )
        return deny()
      return worker.fetch(request, env, ctx)
    },
  }
}
