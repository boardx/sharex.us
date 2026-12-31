import type { State } from '../shared'

export type TeamAction =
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
export type TeamTask = {
  id: number
  title: string
  metric: string
  evidence: string
  priority: 0 | 1 | 2 | 3
  next: string
  action: TeamAction
  postId?: string
  draft?: string
}
export type Staff = {
  id: string
  name: string
  mission: string
  run: (state: State, now: number) => TeamTask[]
}

export type Counts = { delivered: number; clicks: number; leads: number; sales: number }
export type Phase = 'open' | 'working' | 'done'
export type RecordRow = {
  id: number
  phase: Phase
  revision: number
  started: number
  updated: number
  baseline: Counts
  target: string | null
  level: number
}
export type Assignment = TeamTask & {
  role: string
  phase: Phase
  revision: number
  since?: number
  baseline?: Counts
  revisit?: boolean
}
export type TeamReport = {
  scope: string | null
  roles: Omit<Staff, 'run'>[]
  tasks: Assignment[]
  counts: Counts
  total: number
  at: number
}
export type WorkBrief = {
  source: 'ai' | 'rule'
  proposal: string
  deliverable: string
  review: string
}
