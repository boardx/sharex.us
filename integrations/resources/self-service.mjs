// Isolated evaluation only. No provider, transport, or production Worker binding.
import { simulatePool } from './ledger.mjs'
import { generate, offline } from '../../src/generate.ts'
const natural = (x) => Number.isSafeInteger(x) && x >= 0
export function unitCosts({ accepted, neurons, netMicros }) {
  const per = (n) => (natural(n) && natural(accepted) && accepted > 0 ? n / accepted : null)
  return { neuronsPerAccepted: per(neurons), usdMicrosPerAccepted: per(netMicros) }
}
export function rehearsal(meter, day) {
  const pool = simulatePool(meter)
  const seen = new Map()
  return async (brief, job, reply) => {
    if (
      meter.counter !== 'sx.ai' ||
      meter.unit !== 'neurons' ||
      meter.period !== day ||
      job.funding !== 'included' ||
      job.qualityVerified !== true ||
      job.maxExtraMicros !== 0 ||
      !natural(job.sequence) ||
      seen.has(job.sequence)
    )
      return offline(brief)
    const request = {
      project: 'sharex',
      counter: 'sx.ai',
      unit: 'neurons',
      period: day,
      sequence: job.sequence,
      amount: job.upperBound,
      funding: 'included',
      priority: 'optional',
    }
    if (!pool.reserve(request)) return offline(brief)
    seen.set(job.sequence, true)
    // Single synthetic response. Never retry through another model.
    return generate(brief, { run: async () => ({ response: reply }) })
  }
}
