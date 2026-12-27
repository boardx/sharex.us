import { WorkerEntrypoint } from 'cloudflare:workers'
import { readSummary } from './nerve.mjs'
export { default } from './worker.mjs'

export class NerveSummary extends WorkerEntrypoint {
  async read(...args) {
    if (args.length) throw Error('no arguments')
    return readSummary(this.env.DB)
  }
}
