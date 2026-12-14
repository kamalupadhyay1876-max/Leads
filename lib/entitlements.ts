import { one } from './db'
import { planFor, type Plan } from './plans'

/**
 * What a workspace may actually do right now.
 *
 * Enforced in the API, never in the UI. Hiding a button is a suggestion; refusing the request is a
 * gate. A trial can look at everything and add leads by hand; bots, automations, integrations,
 * calling and AI all wait for a payment that an owner has approved.
 */
export type EntitlementStatus = 'active' | 'trial' | 'expired' | 'suspended' | 'unconfigured'

export type Entitlement = {
  status: EntitlementStatus
  plan: Plan
  paidUntil: string | null
  trialEndsAt: string | null
  daysLeft: number | null
  /** the headline for the banner, in the customer's words */
  headline: string
  features: { bots: boolean; automations: boolean; integrations: boolean; calling: boolean; ai: boolean }
}

const NONE = { bots: false, automations: false, integrations: false, calling: false, ai: false }

export async function getEntitlement(workspaceId: string): Promise<Entitlement> {
  const row = await one<{ plan: string; paid_until: string | null; trial_ends_at: string | null; suspended_at: string | null; approved_at: string | null }>(
    `select plan, paid_until, trial_ends_at, suspended_at, approved_at from workspaces where id = $1`,
    [workspaceId],
  ).catch(() => null)

  if (!row) {
    return { status: 'unconfigured', plan: planFor(null), paidUntil: null, trialEndsAt: null, daysLeft: null,
      headline: 'This workspace could not be loaded.', features: NONE }
  }

  const plan = planFor(row.plan)
  const now = Date.now()
  const paid = row.paid_until ? new Date(row.paid_until).getTime() : 0
  const trial = row.trial_ends_at ? new Date(row.trial_ends_at).getTime() : 0

  if (row.suspended_at) {
    return { status: 'suspended', plan, paidUntil: row.paid_until, trialEndsAt: row.trial_ends_at, daysLeft: null,
      headline: 'This workspace is suspended. Contact support.', features: NONE }
  }

  if (paid > now) {
    const daysLeft = Math.ceil((paid - now) / 86_400_000)
    return {
      status: 'active', plan, paidUntil: row.paid_until, trialEndsAt: row.trial_ends_at, daysLeft,
      headline: daysLeft <= 7 ? `${plan.name} ends in ${daysLeft} day${daysLeft === 1 ? '' : 's'}.` : `${plan.name} is active.`,
      features: { bots: plan.bots > 0, automations: true, integrations: true, calling: true, ai: true },
    }
  }

  if (trial > now) {
    const daysLeft = Math.ceil((trial - now) / 86_400_000)
    return {
      status: 'trial', plan, paidUntil: row.paid_until, trialEndsAt: row.trial_ends_at, daysLeft,
      headline: `Trial: ${daysLeft} day${daysLeft === 1 ? '' : 's'} left. Bots and automations switch on once a payment is approved.`,
      // a trial can add leads and look around; it cannot run anything that costs money or messages a customer
      features: { bots: false, automations: false, integrations: false, calling: false, ai: false },
    }
  }

  return {
    status: 'expired', plan, paidUntil: row.paid_until, trialEndsAt: row.trial_ends_at, daysLeft: 0,
    headline: 'Your access has ended. Existing leads are safe and readable; nothing new runs until you pay.',
    features: NONE,
  }
}

/** One message, used by every gate so the refusal always tells the customer what to do. */
export const upgradeHint = 'Pay from Billing — the plan switches on as soon as the payment is approved.'

export async function can(workspaceId: string, feature: keyof Entitlement['features']): Promise<boolean> {
  const entitlement = await getEntitlement(workspaceId)
  return entitlement.features[feature]
}
