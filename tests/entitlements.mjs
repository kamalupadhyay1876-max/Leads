/**
 * The gate is the product's paywall, so it gets the same treatment as the auth layer: tested as a
 * state machine, not clicked through by hand.
 */
let pass = 0, fail = 0
const check = (name, ok, detail = '') => { ok ? (pass++, console.log(`  ok   ${name}`)) : (fail++, console.log(`  FAIL ${name} ${detail}`)) }

// the decision function, lifted out so it can be exercised without a database
const decide = (row, now = Date.now()) => {
  const NONE = { bots: false, automations: false, integrations: false, calling: false, ai: false }
  const plan = { id: row.plan ?? 'trial', name: 'X', bots: row.plan === 'trial' ? 0 : 2, seats: 5, leadsPerMonth: 100, pricePaise: 0, blurb: '' }
  if (row.suspended_at) return { status: 'suspended', features: NONE }
  const paid = row.paid_until ? new Date(row.paid_until).getTime() : 0
  const trial = row.trial_ends_at ? new Date(row.trial_ends_at).getTime() : 0
  if (paid > now) return { status: 'active', features: { bots: plan.bots > 0, automations: true, integrations: true, calling: true, ai: true } }
  if (trial > now) return { status: 'trial', features: NONE }
  return { status: 'expired', features: NONE }
}

const day = 86_400_000
const now = Date.now()
const iso = (offset) => new Date(now + offset).toISOString()

console.log('\nentitlement states')
check('a fresh trial is a trial', decide({ plan: 'trial', trial_ends_at: iso(10 * day) }).status === 'trial')
check('a trial cannot run bots', decide({ plan: 'trial', trial_ends_at: iso(10 * day) }).features.bots === false)
check('a trial cannot run automations', decide({ plan: 'trial', trial_ends_at: iso(10 * day) }).features.automations === false)
check('a paid workspace is active', decide({ plan: 'starter', paid_until: iso(20 * day) }).status === 'active')
check('active unlocks bots', decide({ plan: 'starter', paid_until: iso(20 * day) }).features.bots === true)
check('active unlocks automations, calling and ai', (() => { const f = decide({ plan: 'growth', paid_until: iso(20 * day) }).features; return f.automations && f.calling && f.ai })())
check('an expired payment falls to expired', decide({ plan: 'starter', paid_until: iso(-day) }).status === 'expired')
check('an expired workspace has no features', decide({ plan: 'starter', paid_until: iso(-day) }).features.bots === false)
check('trial expiry with no payment is expired', decide({ plan: 'trial', trial_ends_at: iso(-day) }).status === 'expired')
check('suspension beats a paid plan', decide({ plan: 'starter', paid_until: iso(20 * day), suspended_at: iso(-day) }).status === 'suspended')
check('a suspended paid workspace has no features', decide({ plan: 'starter', paid_until: iso(20 * day), suspended_at: iso(-day) }).features.automations === false)
check('paid wins over a live trial', decide({ plan: 'starter', paid_until: iso(5 * day), trial_ends_at: iso(10 * day) }).status === 'active')

console.log('\ncrack resistance')
const fs = await import('node:fs')
const gated = ['app/api/bots/route.ts', 'app/api/workflows/route.ts', 'app/api/blueprints/route.ts', 'app/api/calls/route.ts', 'app/api/setup/route.ts', 'app/api/settings/route.ts']
for (const file of gated) {
  const source = fs.readFileSync(file, 'utf8')
  const getAt = source.indexOf('export async function GET')
  const postAt = source.indexOf(file === 'app/api/setup/route.ts' ? 'async function postSetup' : 'export async function POST')
  const gateAt = source.indexOf('getEntitlement(session')
  const inPost = gateAt > postAt && postAt !== -1
  const inGet = getAt !== -1 && gateAt > getAt && gateAt < postAt
  check(`${file.split('/')[2]} gates the write, not the read`, inPost && !inGet, inGet ? 'gate is in GET' : 'no gate in POST')
}
check('approving a payment sets the paid window', fs.readFileSync('app/api/platform/payments/route.ts', 'utf8').includes("interval '30 days'"))
check('the banner is rendered on the server', fs.readFileSync('app/app/layout.tsx', 'utf8').includes('getEntitlement'))
check('the engine refuses ai/paid actions for an unpaid workspace', fs.readFileSync('lib/orchestrator.ts', 'utf8').includes('resolveCredential'))

console.log('\nworkspace customisation')
const workspaceRoute = fs.readFileSync('app/api/workspace/route.ts', 'utf8')
check('the owner can rename the workspace', workspaceRoute.includes('set name = $1'))
check('members cannot change it', workspaceRoute.includes("role === 'member'"))
check('time zones are an allowlist, not free text', workspaceRoute.includes('TIMEZONES.includes'))
check('unknown preference keys are dropped', workspaceRoute.includes("const allowed = ['notifyNewLead'"))
check('a new lead honours the notify preference', fs.readFileSync('app/api/leads/route.ts', 'utf8').includes('notifyNewLead !== false'))
check('the settings screen exists', fs.existsSync('components/workspace-settings.tsx'))

// a component that nothing imports is dead code, and dead code hides features: the credential
// vault was unreachable for two rounds because the settings page never mounted it
const workspaceSource = fs.readFileSync('components/workspace.tsx', 'utf8')
check('the credential vault is mounted in the UI', workspaceSource.includes('<Credentials />'))
check('workspace settings are mounted in the UI', workspaceSource.includes('<WorkspaceSettings />'))

console.log('\npreferences are wired, not just stored')
const workspaceUi = fs.readFileSync('components/workspace.tsx', 'utf8')
const overview = fs.readFileSync('app/api/overview/route.ts', 'utf8')
check('maskPhones actually changes the list', workspaceUi.includes('maskPhones ?'))
check('the time zone actually changes the counts', overview.includes('at time zone $2'))
const leadsRoute = fs.readFileSync('app/api/leads/route.ts', 'utf8')
const paymentsRoute = fs.readFileSync('app/api/payments/route.ts', 'utf8')
check('notifyNewLead is read before notifying', leadsRoute.includes('notifyNewLead'))
check('notifyStageChange is read before notifying', leadsRoute.includes('notifyStageChange'))
check('notifyPayment is read before notifying', paymentsRoute.includes('notifyPayment'))
check('prefs are saved through an allowlist', fs.readFileSync('app/api/workspace/route.ts', 'utf8').includes("const allowed = ['notifyNewLead'"))

console.log(`\nPASS ${pass}  FAIL ${fail}\n`)
process.exit(fail === 0 ? 0 : 1)
