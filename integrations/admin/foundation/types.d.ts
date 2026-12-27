export type ModuleId='overview'|'customers'|'gtm'|'finance'|'agents'|'support'|'resources'|'decisions'|'audit'
export type Role='owner'|'ops'|'support'|'finance'|'security'|'reviewer'|'auditor'|'agent'
export type State='DRAFT'|'PENDING'|'APPROVED'|'REJECTED'|'NEEDS_INFO'|'DEFERRED'|'CANCELLED'|'EXPIRED'|'EXECUTING'|'SUCCEEDED'|'FAILED'|'RECONCILED'|'ROLLED_BACK'
export type Category='budget'|'quota'|'refund'|'contract'|'privacy'|'security'|'access'|'release'|'incident'
export interface Decision {
 decision_id:string; project_id:string; type:Category; risk:'normal'|'high'|'critical'; status:State; blocking_step:ModuleId; created_at:number; due_at:number; requester_agent_id:string; policy_version:string; exact_action_ref:string; scope:string; amount_cents:number|null; currency:'USD'; affected_count:number; evidence_refs:string[]; evidence_at:number; options:string[]; rationale:string; alternative:string; counterexample:string; reviewer_role:Role; assignee:string; version:number; revision:number; expires_at:number; resolution_reason:string|null; approved_by:string|null; approval_at:number|null; execution_receipt:string|null; audit_id:string|null; idempotency_key:string; reversible:boolean; rollback:string; command_hash:string; parent_id:string|null
}
export interface Review {decision_id:string; project_id:string; version:number; expected_revision:number; command_hash:string; idempotency_key:string; action:'approve'|'reject'|'info'|'revise'|'defer'|'cancel'; reason:'checked'|'missing'|'risk'|'later'}
