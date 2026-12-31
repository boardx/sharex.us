import { privateExperiment } from './experiment.mjs'
import { runTeam, outline } from '../../src/team/index.ts'
import { chooseStrategy } from './strategy.mjs'
import { evaluateCommerce } from './commerce.mjs'
import { createPlan } from './product/plan.mjs'
import { renderLanding } from './growth.mjs'
import { mandate } from './mandate.mjs'
import { businessGoal } from './evidence.mjs'

const goals = {
  acquisition: ['Start a free 7-day trial', '开始七天免卡试用'],
  activation: ['Save a first private draft', '保存第一份私有草稿'],
  checkout: ['Review your trial and compare monthly plans', '比较试用权益与月付方案'],
  delivery: ['Check access and read back the private deliverable', '核对权益与交付回执'],
  retention: ['Evaluate a second campaign and review results', '复盘本轮表现并准备下一次活动'],
  reconcile: ['Verify evidence before further action', '先核对证据再继续'],
}
function product({ output }) {
  const { focus, constraints } = output.strategy
  if (focus === 'reconcile' || constraints.pauseExperiment)
    return { held: true, reason: 'review evidence', plans: [] }
  const plans = ['en', 'zh'].map((lang, i) =>
    createPlan({
      url: 'https://sharex.us',
      lang,
      goal: goals[focus][i],
      channels: ['website'],
      brief: i
        ? 'ShareX 帮助小型 AI 工作室把产品更新整理成双语私稿，并在授权后追踪内容表现。'
        : 'ShareX helps small AI studios turn a product update into bilingual private drafts and review campaign performance.',
    }),
  )
  return { held: false, plans, experimentBrief: privateExperiment(output.strategy) }
}
function teamBrief({ output, nowMs }) {
  // Draft-only internal input. Never mislabel the 100 rules as completed work or customer traffic.
  const posts = output.product.held
    ? []
    : output.growth.drafts.map((d, i) => ({
        id: 'local-' + i,
        channel: 'other',
        content: d.body,
        destination: 'https://sharex.us/en',
        status: 'draft',
        connection: null,
        due: nowMs,
        updated: nowMs,
        detail: '',
        attempts: 0,
        remote_id: null,
        next_try: 0,
      }))
  const report = runTeam(
    { workspace: { id: 'local-studio', name: 'ShareX' }, posts, connections: [], routine: null },
    nowMs,
  )
  const work = report.roles.map(({ id, name }) => {
    const assignment = report.tasks.find((t) => t.role === id)
    return {
      id,
      name,
      rule: assignment.id,
      priority: assignment.priority,
      title: assignment.title,
      metric: assignment.metric,
      ...outline(assignment),
    }
  })
  return { source: 'local-draft-review', rules: report.tasks.length, work }
}
export function makeActors({ growth, governance, engineer, adviser }) {
  return {
    strategy: async ({ snapshot, history, nowMs }) => {
      const plan = chooseStrategy(snapshot, history, nowMs)
      if (adviser && !plan.constraints.pauseExperiment && plan.experiment.id === plan.focus + '-1')
        plan.advice = await adviser(plan.focus)
      plan.mandate = mandate(snapshot, plan, nowMs)
      return plan
    },
    commerce: ({ snapshot }) => evaluateCommerce(snapshot),
    growth: ({ snapshot, output, nowMs }) => growth({ snapshot, strategy: output.strategy, nowMs }),
    product,
    team: teamBrief,
    governance: ({ snapshot, nowMs }) => governance({ snapshot, nowMs, days: [] }),
    review: async ({ snapshot, output }) => {
      const { strategy, growth, product, team, governance, commerce } = output
      const landing = renderLanding(growth)
      const checks = {
        aligned:
          strategy.mode === snapshot.mode &&
          growth.mode === snapshot.mode &&
          commerce.mode === snapshot.mode &&
          strategy.focus === growth.focus,
        isolated:
          governance.release.allowed === false &&
          governance.release.budget.additionalSpendCents === 0 &&
          !growth.published,
        websiteOnly: growth.scope === 'sharex.us' && growth.drafts.length === 2,
        private:
          product.held ||
          (product.plans.length === 2 &&
            product.plans.every(
              (p) =>
                p.status === 'draft' &&
                p.schedule.length === 30 &&
                p.drafts.every((d) => d.channel === 'website' && d.status === 'private_draft'),
            )),
        inertLanding: !/<(?:form|script|iframe|object|img|base|link)\b|\son\w+\s*=/i.test(landing),
        workforce: team.rules === 100 && team.work.length === 10,
      }
      if (!Object.values(checks).every(Boolean)) throw Error('local review rejected')
      const engineering = engineer ? await engineer(growth) : { state: 'not_available', published: false }
      const eligible =
        ['rehearsed', 'unchanged'].includes(engineering.state) &&
        engineering.checks?.after > 0 &&
        engineering.checks.after === engineering.checks.total &&
        governance.release.evidence.length === 2 &&
        governance.release.evidence.every((item) => item.state === 'verified')
      const held = product.held || growth.experiment.status === 'paused' || !eligible
      return {
        checks,
        engineering,
        preview: !held,
        production: false,
        measuredLift: null,
        goal: businessGoal,
        outcome: held ? 'held' : 'local-preview',
        externalEffects: 0,
        operatorApproval: false,
      }
    },
  }
}
