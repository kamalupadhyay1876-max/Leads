import { q } from './db'

export type AuditAction =
  | 'auth.signup' | 'auth.login' | 'auth.login_failed' | 'auth.logout'
  | 'connector.created' | 'connector.revoked' | 'connector.secret_rotated'
  | 'oauth.connected' | 'oauth.revoked' | 'oauth.token_used'
  | 'lead.created' | 'lead.updated' | 'lead.deleted'
  | 'apikey.created' | 'apikey.revoked'
  | 'auth.email_verified' | 'auth.reset_delivery_unavailable' | 'auth.reset_requested' | 'auth.reset_delivery_failed' | 'workspace.switched'
  | 'payment.submitted' | 'payment.approved' | 'payment.rejected'
  | 'platform.suspended' | 'platform.restored'
  | 'bot.provisioned' | 'platform.bootstrapped'
  | 'mfa.enabled' | 'mfa.disabled' | 'mfa.failed' | 'session.revoked'
  | 'workflow.created' | 'workflow.updated' | 'workflow.deleted' | 'call.placed'
  | 'workspace.updated'

/** Every security-relevant action lands here. If it is not in the log, it did not happen. */
export async function audit(input: {
  workspaceId?: string | null
  actor: string
  action: AuditAction
  target?: string | null
  ip?: string
  detail?: Record<string, unknown>
}) {
  try {
    await q(
      `insert into audit_log (workspace_id, actor, action, target, ip, detail) values ($1,$2,$3,$4,$5,$6)`,
      [input.workspaceId ?? null, input.actor.slice(0, 120), input.action, input.target?.slice(0, 120) ?? null, input.ip?.slice(0, 60) ?? null, JSON.stringify(input.detail ?? {})],
    )
  } catch (error) {
    console.error('[audit]', error)
  }
}
