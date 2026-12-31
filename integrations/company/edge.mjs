// Isolated Worker rehearsal only. This is intentionally not the deployed app's entry point.
// No public operation, no production DB, scheduled route or credential binding.
import { cloudflareAdviser } from './adviser.mjs'
import { advance, journal } from './kernel.mjs'
import { makeActors } from './actors.mjs'
import { growthFromFiles } from './growth.mjs'
import { governanceFromChecks } from './governance.mjs'

// The integration point for a server-owned atomic allocation. No RPC/HTTP route creates a grant.
export function workerActors(env, reserveOnce, clock) {
  return makeActors({
    adviser: cloudflareAdviser(env, reserveOnce, clock),
    growth: (opts) => growthFromFiles(env.SITE_FIXTURE ?? {}, opts),
    governance: (opts) => governanceFromChecks([], opts),
  })
}
export async function scheduledStep(env) {
  if (env?.COMPANY_LANE !== 'offline-fixture' || !env.COMPANY_SANDBOX) return 'disabled'
  const db = env.COMPANY_SANDBOX
  const row = await db.prepare('SELECT payload FROM sharex_fixture_input WHERE id=1').first()
  if (!row) return 'idle'
  const input = JSON.parse(row.payload)
  if (input.mode !== 'simulation') throw Error('invalid fixture scope')
  const store = await journal(db, 'simulation')
  // The offline lane supplies no reservation capability, even if a binding is present.
  const handlers = workerActors(env)
  return advance(store, input, handlers)
}
export default {
  async scheduled(_, env) {
    await scheduledStep(env)
  },
  fetch() {
    return new Response(null, { status: 404 })
  },
}
