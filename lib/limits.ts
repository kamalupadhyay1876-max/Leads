import { one } from './db'
import { planFor, type Plan } from './plans'

/**
 * Plan limits, enforced where leads actually arrive.
 *
 * A limit that is only shown in the UI is not a limit. The monthly count is checked at intake, so an
 * over-quota workspace keeps its data and stops collecting — it does not lose anything.
 */
export type Quota = { used: number; limit: number; plan: Plan; ok: boolean; remaining: number }

export async function leadQuota(workspaceId: string): Promise<Quota> {
  const row = await one<{ plan: string }>(`select plan from workspaces where id = $1`, [workspaceId])
  const plan = planFor(row?.plan)
  const used = await one<{ n: string }>(
    `select count(*)::text as n from leads where workspace_id = $1 and created_at >= date_trunc('month', now())`,
    [workspaceId],
  )
  const count = Number(used?.n ?? 0)
  return { used: count, limit: plan.leadsPerMonth, plan, ok: count < plan.leadsPerMonth, remaining: Math.max(0, plan.leadsPerMonth - count) }
}
