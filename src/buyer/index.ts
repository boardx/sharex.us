import { amounts, type State } from '../shared'
import { buyerArchitecture } from './architecture'
import { buyerContent } from './content'
import { buyerDashboard } from './dashboard'
import { buyerGtm } from './gtm'
import { buyerOnboarding } from './onboarding'
import { buyerOperations } from './operations'
import { buyerPartners } from './partners'
import { buyerPersonas, competitorComparisons } from './personas'
import { buyerPricing } from './pricing'
import { buyerProduct } from './product'
import { buyerStrategy } from './strategy'
import type { BuyerAuditReport, BuyerDimensionModule, BuyerValueReceipt } from './types'

export { buyerPersonas, competitorComparisons }
export type * from './types'

export const buyerDimensions: BuyerDimensionModule[] = [
  buyerProduct,
  buyerOnboarding,
  buyerContent,
  buyerGtm,
  buyerPricing,
  buyerPartners,
  buyerArchitecture,
  buyerStrategy,
  buyerDashboard,
  buyerOperations,
]

export function runBuyerAudit(state: State, now = Date.now()): BuyerAuditReport {
  const checks = buyerDimensions.flatMap((dim) => dim.evaluate(state, now))

  const posts = state.posts.filter((p) => p.status !== 'cancelled')
  const draftsPrepared = posts.length
  const deliveredPosts = posts.filter((p) => p.status === 'sent' || p.status === 'done').length
  const trackedLinks = posts.filter((p) => !!p.destination).length
  const totalClicks = posts.reduce((n, p) => n + (p.clicks ?? 0), 0)
  const verifiedLeads = posts.reduce((n, p) => n + (p.leads ?? 0), 0)
  const verifiedSales = posts.reduce((n, p) => n + (p.sales ?? 0), 0)
  const attributedRevenueCents = posts.reduce((n, p) => n + (p.revenue_cents ?? 0), 0)

  const campaigns = new Set(posts.map((p) => p.campaign?.trim()).filter(Boolean))
  const recommendedPlan: 'Solo' | 'Team' =
    state.billing?.plan === 'Team' || campaigns.size >= 3 ? 'Team' : 'Solo'
  const planCents = amounts[recommendedPlan]
  const monthlyPriceUsd = Math.round(planCents / 100)

  let readyCount = 0
  let attentionCount = 0
  let blockerCount = 0
  for (const c of checks) {
    if (c.status === 'ready') readyCount++
    else if (c.status === 'blocker') blockerCount++
    else attentionCount++
  }

  const dimensions = buyerDimensions.map((dim) => {
    const sub = checks.filter((c) => c.dimension === dim.id)
    return {
      id: dim.id,
      name: dim.name,
      mission: dim.mission,
      ready: sub.filter((c) => c.status === 'ready').length,
      total: sub.length,
    }
  })

  const estimatedHoursSavedMonthly = Number(
    Math.min(
      40,
      Math.max(
        1.5,
        posts.length * 0.45 + (state.routine ? 2 : 0) + ((state.keys?.length ?? 0) > 0 ? 2.5 : 0),
      ),
    ).toFixed(1),
  )

  const receipt: BuyerValueReceipt = {
    recommendedPlan,
    monthlyPriceUsd,
    draftsPrepared,
    deliveredPosts,
    trackedLinks,
    totalClicks,
    verifiedLeads,
    verifiedSales,
    attributedRevenueCents,
    revenuePerClickCents: totalClicks > 0 ? Math.round(attributedRevenueCents / totalClicks) : 0,
    revenuePerLeadCents: verifiedLeads > 0 ? Math.round(attributedRevenueCents / verifiedLeads) : 0,
    feeCoverageMultiple: planCents > 0 ? Number((attributedRevenueCents / planCents).toFixed(2)) : 0,
    estimatedHoursSavedMonthly,
    stackSavingsVsPostizDubUsd: recommendedPlan === 'Team' ? 288 - 199 : 119 - 39,
    firstOrderReadinessPct: checks.length > 0 ? Math.round((readyCount / checks.length) * 100) : 0,
    readyCount,
    attentionCount,
    blockerCount,
  }

  return {
    scope: state.workspace?.id ?? null,
    at: now,
    personas: buyerPersonas,
    dimensions,
    comparisons: competitorComparisons,
    receipt,
    checks,
  }
}
