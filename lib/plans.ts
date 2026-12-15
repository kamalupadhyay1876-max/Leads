/**
 * Plans, in one place, so a limit is never hard-coded in a route.
 * Prices are in paise because that is what a payment record stores.
 */
export type PlanId = 'trial' | 'starter' | 'growth' | 'scale'

export type Plan = {
  id: PlanId
  name: string
  pricePaise: number
  leadsPerMonth: number
  seats: number
  bots: number
  blurb: string
}

export const PLANS: Plan[] = [
  { id: 'trial', name: 'Trial', pricePaise: 0, leadsPerMonth: 100, seats: 2, bots: 2, blurb: '14 days, 2 bots, 1 automation, 1 AI-assisted workflow for testing.' },
  { id: 'starter', name: 'Starter', pricePaise: 99_900, leadsPerMonth: 2_000, seats: 5, bots: 1, blurb: 'One WhatsApp bot, five seats, two thousand leads a month.' },
  { id: 'growth', name: 'Growth', pricePaise: 249_900, leadsPerMonth: 10_000, seats: 15, bots: 3, blurb: 'WhatsApp and Instagram together, fifteen seats, ten thousand leads.' },
  { id: 'scale', name: 'Scale', pricePaise: 499_900, leadsPerMonth: 50_000, seats: 50, bots: 6, blurb: 'Every channel, fifty seats, and a named support contact.' },
]

export const planFor = (id: string | null | undefined): Plan => {
  // Preserve legacy database values during the schema transition; translate only at read time.
  const compatibleId = id === 'free' ? 'trial' : id === 'team' ? 'starter' : id
  return PLANS.find((plan) => plan.id === compatibleId) ?? PLANS[0]
}

export const rupees = (paise: number) => `₹${(paise / 100).toLocaleString('en-IN')}`
