/**
 * Pure workflow rules: matching, validation, and safe previews.
 *
 * Keep this module free of database/network access so it can be tested exactly.
 * A preview must never invoke an action or contact a customer.
 */
export type Condition = { field: 'value' | 'source' | 'stage' | 'name' | 'phone' | 'email'; op: 'eq' | 'neq' | 'gt' | 'lt' | 'contains' | 'exists'; value?: string | number }

export type ActionKind =
  | 'whatsapp.send' | 'email.send' | 'webhook.call' | 'lead.assign' | 'lead.stage'
  | 'call.place' | 'notify.owner' | 'slack.notify' | 'telegram.send'
  | 'payment.link' | 'ai.complete' | 'notify.app'

export const ACTION_KINDS: ActionKind[] = [
  'whatsapp.send', 'email.send', 'webhook.call', 'lead.assign', 'lead.stage',
  'call.place', 'notify.owner', 'slack.notify', 'telegram.send', 'payment.link', 'ai.complete', 'notify.app',
]

export type LeadLike = { name?: string | null; phone?: string | null; email?: string | null; source?: string | null; stage?: string | null; value?: number | string | null }

export type TriggerKind = 'lead.created' | 'lead.stage_changed' | 'lead.idle' | 'message.received'

const CONDITION_FIELDS: Condition['field'][] = ['value', 'source', 'stage', 'name', 'phone', 'email']
const CONDITION_OPS: Condition['op'][] = ['eq', 'neq', 'gt', 'lt', 'contains', 'exists']
const TRIGGERS: TriggerKind[] = ['lead.created', 'lead.stage_changed', 'lead.idle', 'message.received']
const STAGES = ['new', 'contacted', 'qualified', 'won', 'lost']

const fieldOf = (lead: LeadLike, field: Condition['field']): string | number => {
  if (field === 'value') return Number(lead.value ?? 0)
  const raw = lead[field as keyof LeadLike]
  return raw === null || raw === undefined ? '' : (raw as string | number)
}

export function matches(lead: LeadLike, conditions: Condition[]): boolean {
  return conditions.every((condition) => {
    const actual = fieldOf(lead, condition.field)
    const expected = condition.value
    switch (condition.op) {
      case 'eq': return String(actual) === String(expected)
      case 'neq': return String(actual) !== String(expected)
      case 'gt': return Number(actual) > Number(expected)
      case 'lt': return Number(actual) < Number(expected)
      case 'contains': return String(actual).toLowerCase().includes(String(expected ?? '').toLowerCase())
      case 'exists': return actual !== '' && actual !== null && actual !== undefined
      default: return false
    }
  })
}

export function validateGraph(graph: unknown): { ok: boolean; error?: string } {
  if (!graph || typeof graph !== 'object' || Array.isArray(graph)) return { ok: false, error: 'Not a workflow.' }
  const value = graph as { trigger?: { kind?: TriggerKind }; conditions?: unknown; actions?: unknown[] }
  if (!value.trigger || typeof value.trigger !== 'object' || !value.trigger.kind) return { ok: false, error: 'Pick a trigger.' }
  if (!TRIGGERS.includes(value.trigger.kind)) return { ok: false, error: 'Unknown trigger.' }
  if (value.conditions !== undefined && !Array.isArray(value.conditions)) return { ok: false, error: 'Conditions must be a list.' }
  const conditions = (value.conditions ?? []) as unknown[]
  if (conditions.length > 10) return { ok: false, error: 'Ten conditions is the limit for one workflow.' }
  for (const item of conditions) {
    if (!item || typeof item !== 'object') return { ok: false, error: 'A condition is incomplete.' }
    const condition = item as Partial<Condition>
    if (!condition.field || !CONDITION_FIELDS.includes(condition.field)) return { ok: false, error: 'A condition has an unknown field.' }
    if (!condition.op || !CONDITION_OPS.includes(condition.op)) return { ok: false, error: 'A condition has an unknown operator.' }
    if (condition.op !== 'exists' && !['string', 'number'].includes(typeof condition.value)) return { ok: false, error: 'A condition needs a comparison value.' }
    if (typeof condition.value === 'string' && condition.value.length > 500) return { ok: false, error: 'A condition value is too long.' }
  }
  if (!Array.isArray(value.actions) || value.actions.length === 0) return { ok: false, error: 'Add at least one action.' }
  if (value.actions.length > 10) return { ok: false, error: 'Ten actions is the limit for one workflow.' }
  for (const action of value.actions as { kind?: string }[]) {
    if (!action || typeof action !== 'object' || !action.kind || !ACTION_KINDS.includes(action.kind as ActionKind)) {
      return { ok: false, error: `Unknown action: ${action?.kind ?? 'none'}.` }
    }
  }
  return { ok: true }
}

export type WorkflowPreview = {
  ok: true
  matched: boolean
  trigger: TriggerKind
  conditionResults: { condition: Condition; matched: boolean }[]
  actions: { step: number; kind: ActionKind; description: string; configured: boolean }[]
}

/**
 * Builds a read-only preview. It intentionally has no executor and cannot send messages,
 * place calls, update records, or invoke webhooks.
 */
export function previewWorkflow(graph: unknown, lead: LeadLike): WorkflowPreview | { ok: false; error: string } {
  const verdict = validateGraph(graph)
  if (!verdict.ok) return { ok: false, error: verdict.error ?? 'Invalid workflow.' }
  const workflow = graph as { trigger: { kind: TriggerKind }; conditions?: Condition[]; actions: Record<string, unknown>[] }
  const conditions = workflow.conditions ?? []
  const conditionResults = conditions.map((condition) => ({ condition, matched: matches(lead, [condition]) }))
  const actions = workflow.actions.map((action, index) => {
    const kind = action.kind as ActionKind
    const descriptions: Record<ActionKind, string> = {
      'whatsapp.send': `Send a WhatsApp to ${lead.phone || 'a lead without a phone number'}`,
      'email.send': `Send an email to ${lead.email || 'a lead without an email address'}`,
      'webhook.call': `POST to ${String(action.url || 'an endpoint that is not configured')}`,
      'lead.assign': `Assign to ${String(action.email || 'a teammate that is not configured')}`,
      'lead.stage': `Move the lead to ${String(action.stage || 'an unspecified stage')}`,
      'call.place': `Place a call to ${lead.phone || 'a lead without a phone number'}`,
      'notify.owner': 'Notify the workspace owner',
      'slack.notify': 'Post a message to the connected Slack channel',
      'telegram.send': 'Send a Telegram message',
      'payment.link': `Create a payment link for ${Number(action.amount) > 0 ? action.amount : Number(lead.value) > 0 ? `the recorded lead value ₹${lead.value}` : 'an amount that must be configured'}`,
      'ai.complete': 'Generate an AI-assisted result',
      'notify.app': 'Create an in-app notification',
    }
    const configured = kind === 'whatsapp.send' ? Boolean(action.template && lead.phone)
      : kind === 'email.send' ? Boolean(action.subject && action.body && lead.email)
      : kind === 'webhook.call' ? typeof action.url === 'string' && action.url.startsWith('https://')
      : kind === 'lead.assign' ? Boolean(action.email)
      : kind === 'lead.stage' ? typeof action.stage === 'string' && STAGES.includes(action.stage)
      : kind === 'call.place' ? Boolean(action.script && lead.phone)
      : kind === 'notify.owner' ? Boolean(action.message)
      : kind === 'slack.notify' || kind === 'telegram.send' || kind === 'notify.app' ? Boolean(action.message)
      : kind === 'payment.link' ? (Number(action.amount) > 0 || Number(lead.value) > 0)
      : Boolean(action.prompt)
    return { step: index + 1, kind, description: descriptions[kind], configured }
  })
  return {
    ok: true,
    matched: conditionResults.every((result) => result.matched),
    trigger: workflow.trigger.kind,
    conditionResults,
    actions,
  }
}

/** `{{name}}` and friends, with a fallback so a message never goes out as "Hi {{name}}". */
export function render(template: string, lead: LeadLike): string {
  return (template ?? '')
    .replace(/\{\{\s*name\s*\}\}/gi, lead.name?.trim() || 'there')
    .replace(/\{\{\s*phone\s*\}\}/gi, lead.phone ?? '')
    .replace(/\{\{\s*email\s*\}\}/gi, lead.email ?? '')
    .replace(/\{\{\s*value\s*\}\}/gi, String(lead.value ?? 0))
    .replace(/\{\{\s*stage\s*\}\}/gi, lead.stage ?? '')
}
