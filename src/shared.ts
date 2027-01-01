import type { Brief } from './offline'

export type Status =
  'draft' | 'scheduled' | 'manual' | 'sending' | 'sent' | 'unknown' | 'failed' | 'cancelled' | 'done'
export type Post = {
  id: string
  channel: string
  content: string
  due: number
  status: Status
  detail: string
  remote_id: string | null
  connection: string | null
  updated: number
  attempts: number
  next_try: number
  art?: number
  campaign?: string
  destination?: string
  clicks?: number
  leads?: number
  sales?: number
  revenue_cents?: number
}
export type Link = { id: string; channel: string; label: string }
export type Routine = { brief: Brief; interval_days: number; next_run: number; last_result: string }
export type State = {
  profile?: Profile | null
  billing?: Billing

  workspace: { id: string; name: string } | null
  posts: Post[]
  connections: Link[]
  routine: Routine | null
  keys?: AgentKey[]
}
export type Item = Pick<
  Post,
  'id' | 'channel' | 'content' | 'due' | 'connection' | 'campaign' | 'destination'
>
export const day = 86400000

export type AgentScope = 'draft' | 'report' | 'event'
export type AgentKey = { id: string; name: string; scope: AgentScope; created: number }
export function publishCopy(p: { id: string; content: string; destination?: string }) {
  return p.destination ? p.content.trimEnd() + '\n\nhttps://sharex.us/r/' + p.id : p.content
}
export function previewTargetUrl(p: {
  id: string
  channel: string
  campaign?: string
  destination?: string
}): string {
  if (!p.destination) return ''
  try {
    const target = new URL(landing(p.destination))
    target.searchParams.set('utm_source', p.channel)
    target.searchParams.set('utm_medium', 'social')
    target.searchParams.set('utm_campaign', p.campaign || 'sharex')
    if (!target.searchParams.has('utm_content')) target.searchParams.set('utm_content', p.id)
    target.searchParams.set('sx_post', p.id)
    return target.href
  } catch {
    return ''
  }
}
export function normalizeLandingInput(raw: string): string {
  const trimmed = raw.trim()
  if (!trimmed) return ''
  if (/^[a-z0-9.-]+\.[a-z]{2,63}(?:[/?#].*)?$/i.test(trimmed)) return 'https://' + trimmed
  return trimmed
}
export function landing(raw: string): string {
  if (!raw) return ''
  const error = '请使用公开 HTTPS 落地页，不能包含账号、密码、内网地址或嵌套追踪链接'
  let parsed: URL
  try {
    parsed = new URL(raw)
  } catch {
    throw Error(error)
  }
  const host = parsed.hostname.toLowerCase().replace(/\.$/, '')
  if (
    raw.length > 1500 ||
    parsed.protocol !== 'https:' ||
    parsed.username ||
    parsed.password ||
    parsed.port ||
    !/^[a-z0-9.-]+\.[a-z]{2,63}$/.test(host) ||
    /\.(localhost|local|invalid|internal|lan|home|test)$/.test(host) ||
    (['sharex.us', 'www.sharex.us', 'sharex-studio.boardx.workers.dev'].includes(host) &&
      parsed.pathname.startsWith('/r/'))
  )
    throw Error(error)
  return raw
}

export const selfServePlans = ['Solo', 'Team'] as const
export type SelfServePlan = (typeof selfServePlans)[number]
export function isSelfServePlan(value: unknown): value is SelfServePlan {
  return selfServePlans.some((plan) => plan === value)
}
// Historical Agent prices are needed to reconcile existing subscriptions and invoices.
// Platform inquiries have no checkout price or subscription entitlement.
export const amounts = { Solo: 3900, Team: 19900, Agent: 49900 } as const
export const annualAmounts = { Solo: 39000, Team: 199000, Agent: 499000 } as const
export type Plan = keyof typeof amounts
export type BillingInterval = 'month' | 'year'
export type Profile = {
  name: string
  plan: Plan
  prompt: string
  audience: string
  goal: string
  destination: string
  brand?: string
  segment?: string
  trialEnd: number
}
export type Billing = {
  status: 'internal' | 'trial' | 'active' | 'expired' | 'past_due' | 'canceled' | 'pending'
  plan: Plan | null
  interval?: BillingInterval
  annualReady?: boolean
  ready: boolean
  access: boolean
  portal: boolean
  trialEnd: number
  paidUntil: number
  cancelAtEnd: boolean
  mode: 'test' | 'live' | null
  pending: Plan | null
}
