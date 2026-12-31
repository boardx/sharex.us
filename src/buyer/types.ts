import type { State } from '../shared'

export type BuyerDimensionId =
  | 'product'
  | 'onboarding'
  | 'content'
  | 'gtm'
  | 'pricing'
  | 'partners'
  | 'architecture'
  | 'strategy'
  | 'dashboard'
  | 'operations'

export type BuyerPersonaId =
  | 'P01'
  | 'P02'
  | 'P03'
  | 'P04'
  | 'P05'
  | 'P06'
  | 'P07'
  | 'P08'
  | 'P09'
  | 'P10'

export type BuyerAction =
  | 'compose'
  | 'post'
  | 'tracking'
  | 'channels'
  | 'routine'
  | 'keys'
  | 'billing'
  | 'signup'
  | 'support'
  | 'calendar'
  | 'profile'

export type BuyerPersona = {
  id: BuyerPersonaId
  name: string
  role: string
  targetPlan: 'Solo' | 'Team' | 'Platform'
  monthlyBudgetUsd: number
  alternatives: string
  payTrigger: string
  dealbreaker: string
}

export type PersonaIssue = {
  personaId: BuyerPersonaId
  question: string
  resolved: boolean
  resolution: string
}

export type BuyerRoundCheck = {
  id: number
  dimension: BuyerDimensionId
  title: string
  metric: string
  competitorAnchor: string
  firstSaleWhy: string
  status: 'ready' | 'attention' | 'blocker'
  evidence: string
  next: string
  action: BuyerAction
  postId?: string
  issues: PersonaIssue[]
}

export type BuyerDimensionModule = {
  id: BuyerDimensionId
  name: string
  mission: string
  evaluate: (state: State, now: number) => BuyerRoundCheck[]
}

export type CompetitorStackComparison = {
  id: string
  label: string
  monthlyCostUsd: number
  hiddenOpsHoursPerMonth: number
  effectiveTcoUsd: number
  hasBilingualCnGlobal: boolean
  hasHumanApprovedMcp: boolean
  hasRevenueAttribution: boolean
  verdict: string
}

export type BuyerValueReceipt = {
  recommendedPlan: 'Solo' | 'Team'
  monthlyPriceUsd: number
  draftsPrepared: number
  deliveredPosts: number
  trackedLinks: number
  totalClicks: number
  verifiedLeads: number
  verifiedSales: number
  attributedRevenueCents: number
  revenuePerClickCents: number
  revenuePerLeadCents: number
  feeCoverageMultiple: number
  estimatedHoursSavedMonthly: number
  stackSavingsVsPostizDubUsd: number
  firstOrderReadinessPct: number
  readyCount: number
  attentionCount: number
  blockerCount: number
}

export type BuyerAuditReport = {
  scope: string | null
  at: number
  personas: BuyerPersona[]
  dimensions: { id: BuyerDimensionId; name: string; mission: string; ready: number; total: number }[]
  comparisons: CompetitorStackComparison[]
  receipt: BuyerValueReceipt
  checks: BuyerRoundCheck[]
}
