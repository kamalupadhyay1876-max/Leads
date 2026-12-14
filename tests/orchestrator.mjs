/**
 * Workflow conditions, validation, safe previews, and shipped templates.
 */
import { matches, validateGraph, render, previewWorkflow } from './.workflow-logic.mjs'

let pass = 0, fail = 0
const check = (name, ok, detail = '') => { ok ? (pass++, console.log(`  ok   ${name}`)) : (fail++, console.log(`  FAIL ${name} ${detail}`)) }

const lead = { id: 'l1', name: 'Rohit Sharma', phone: '9876543210', email: 'rohit@example.com', source: 'meta', stage: 'new', value: 25000, notes: null }

check('empty conditions always match', matches(lead, []) === true)
check('gt on value matches a bigger deal', matches(lead, [{ field: 'value', op: 'gt', value: 10000 }]) === true)
check('gt on value rejects a smaller deal', matches(lead, [{ field: 'value', op: 'gt', value: 50000 }]) === false)
check('lt works', matches(lead, [{ field: 'value', op: 'lt', value: 50000 }]) === true)
check('eq on source', matches(lead, [{ field: 'source', op: 'eq', value: 'meta' }]) === true)
check('neq on source', matches(lead, [{ field: 'source', op: 'neq', value: 'meta' }]) === false)
check('contains is case-insensitive', matches(lead, [{ field: 'name', op: 'contains', value: 'ROHIT' }]) === true)
check('exists on a filled field', matches(lead, [{ field: 'email', op: 'exists' }]) === true)
check('exists on an empty field', matches({ ...lead, email: '' }, [{ field: 'email', op: 'exists' }]) === false)
check('every condition must hold', matches(lead, [{ field: 'source', op: 'eq', value: 'meta' }, { field: 'value', op: 'gt', value: 50000 }]) === false)
check('value as a string still compares numerically', matches({ ...lead, value: '30000' }, [{ field: 'value', op: 'gt', value: 20000 }]) === true)

check('a graph without a trigger is rejected', validateGraph({ actions: [{ kind: 'notify.owner' }] }).ok === false)
check('a graph without actions is rejected', validateGraph({ trigger: { kind: 'lead.created' }, actions: [] }).ok === false)
check('more than ten actions is rejected', validateGraph({ trigger: { kind: 'lead.created' }, actions: Array(11).fill({ kind: 'notify.owner' }) }).ok === false)
check('more than ten conditions is rejected', validateGraph({ trigger: { kind: 'lead.created' }, conditions: Array(11).fill({ field: 'value', op: 'gt', value: 1 }), actions: [{ kind: 'notify.owner' }] }).ok === false)
check('an unknown trigger is rejected', validateGraph({ trigger: { kind: 'lead.exploded' }, actions: [{ kind: 'notify.owner' }] }).ok === false)
check('an unknown condition field is rejected', validateGraph({ trigger: { kind: 'lead.created' }, conditions: [{ field: 'password', op: 'eq', value: 'x' }], actions: [{ kind: 'notify.owner' }] }).ok === false)
check('a sane graph passes', validateGraph({ trigger: { kind: 'lead.created' }, conditions: [], actions: [{ kind: 'notify.owner', message: 'New lead' }] }).ok === true)

const graph = { trigger: { kind: 'lead.created' }, conditions: [{ field: 'value', op: 'gt', value: 10000 }], actions: [{ kind: 'whatsapp.send', template: 'Hi {{name}}' }, { kind: 'lead.stage', stage: 'contacted' }] }
const preview = previewWorkflow(graph, lead)
check('workflow preview validates a real graph', preview.ok === true)
check('workflow preview evaluates conditions', preview.ok && preview.matched === true)
check('workflow preview returns ordered actions', preview.ok && preview.actions.length === 2 && preview.actions[0].step === 1 && preview.actions[1].step === 2)
check('workflow preview flags a configured WhatsApp action', preview.ok && preview.actions[0].configured === true)
const noMatch = previewWorkflow({ ...graph, conditions: [{ field: 'value', op: 'gt', value: 50000 }] }, lead)
check('workflow preview reports non-matching conditions', noMatch.ok && noMatch.matched === false)
check('invalid condition values are rejected', validateGraph({ trigger: { kind: 'lead.created' }, conditions: [{ field: 'value', op: 'gt' }], actions: [{ kind: 'notify.owner', message: 'x' }] }).ok === false)

// templating: a message must never go out with a raw placeholder in it
check('{{name}} is replaced', render('Hi {{name}}', lead) === 'Hi Rohit Sharma')
check('an empty name falls back to "there"', render('Hi {{name}}', { ...lead, name: '' }) === 'Hi there')
check('{{value}} renders the number', render('Worth {{value}}', lead) === 'Worth 25000')
check('unknown placeholders are left alone', render('Hi {{nickname}}', lead) === 'Hi {{nickname}}')
check('case-insensitive placeholders', render('Hi {{NAME}}', lead) === 'Hi Rohit Sharma')

// every shipped blueprint must be installable, or the library hands out broken workflows
const { BLUEPRINTS } = await import('./.blueprints.mjs')
check('there are at least 57 ready-to-install blueprints', BLUEPRINTS.length >= 57, String(BLUEPRINTS.length))
const addedBlueprintIds = ['ai-intent-brief','ai-qualification-brief','ai-next-action','ai-reply-draft','ai-call-brief','ai-objection-coach','ai-loss-review','ai-win-handoff','new-lead-app-alert','high-value-app-alert','facebook-lead-alert','instagram-lead-alert','email-contact-ready','phone-contact-ready','qualified-stage-alert','won-deal-alert','lost-deal-review-alert','won-payment-link','qualified-whatsapp-confirm','won-telegram-alert']
check('all 20 newly added blueprint ids exist', addedBlueprintIds.every((id) => BLUEPRINTS.some((b) => b.id === id)))
check('blueprint ids are unique', new Set(BLUEPRINTS.map((b) => b.id)).size === BLUEPRINTS.length)
check('blueprint names are unique', new Set(BLUEPRINTS.map((b) => b.name)).size === BLUEPRINTS.length)
for (const blueprint of BLUEPRINTS) {
  const verdict = validateGraph(blueprint.graph)
  check(`blueprint "${blueprint.id}" is valid`, verdict.ok, verdict.error ?? '')
  check(`blueprint "${blueprint.id}" names its credentials`, Array.isArray(blueprint.needs))
}

const { STARTER_PACKS } = await import('./.packs.mjs')
const { BOT_TEMPLATES } = await import('./.templates.mjs')
check('there are 10 starter packs', STARTER_PACKS.length === 10, String(STARTER_PACKS.length))
check('pack ids are unique', new Set(STARTER_PACKS.map((p) => p.id)).size === STARTER_PACKS.length)
const blueprintIds = new Set(BLUEPRINTS.map((b) => b.id))
const templateIds = new Set(BOT_TEMPLATES.map((t) => t.id))
for (const pack of STARTER_PACKS) {
  check(`pack "${pack.id}" points at a real bot template`, templateIds.has(pack.botTemplate), pack.botTemplate)
  const bad = pack.blueprints.filter((id) => !blueprintIds.has(id))
  check(`pack "${pack.id}" installs only real blueprints`, bad.length === 0, bad.join(','))
  check(`pack "${pack.id}" asks for credentials`, pack.credentials.length > 0)
}

// no shipped blueprint may point at a documentation domain or an empty webhook
for (const blueprint of BLUEPRINTS) {
  const urls = (blueprint.graph.actions ?? []).map((a) => a.url).filter(Boolean)
  const fake = urls.filter((u) => /example\.(com|org|net)/i.test(u))
  check(`blueprint "${blueprint.id}" has no example.com endpoint`, fake.length === 0, fake.join(','))
  const empty = (blueprint.graph.actions ?? []).filter((a) => a.kind === 'webhook.call' && !a.url)
  check(`blueprint "${blueprint.id}" declares needsConfig if its URL is empty`, empty.length === 0 || blueprint.needsConfig === true)
}

check('all 21 additional blueprint ids exist', ["ai-lead-score","ai-objection-coach","ai-call-prep","ai-followup-subject","ai-win-loss-insight","ai-next-best-action","ai-duplicate-review","ai-source-insight","new-lead-team-alert","qualified-team-alert","won-team-alert","lost-team-alert","high-value-owner-alert","phone-missing-alert","email-missing-alert","meta-source-alert","won-whatsapp-confirm","qualified-email-next-step","lost-whatsapp-feedback","lead-stage-new-reminder","large-deal-slack-alert"].every((id) => BLUEPRINTS.some((b) => b.id === id)))
console.log(`\nPASS ${pass}  FAIL ${fail}\n`)
process.exit(fail === 0 ? 0 : 1)
