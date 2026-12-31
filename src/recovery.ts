// Isolated fallback entry. No public switch and no additional routes or bindings.
import worker, { runScheduled } from './index'

export default {
  ...worker,
  async scheduled(_control, env) {
    await runScheduled(env, 'hold-direct')
  },
} satisfies ExportedHandler<Env>
