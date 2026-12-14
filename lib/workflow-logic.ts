/**
 * The pure part of the engine: does this event match this workflow?
 *
 * Kept apart from the runner on purpose. The runner needs the database, the network and credentials;
 * this needs none of those, so it can be tested exactly, and a bug here is caught before it can
 * message a customer at 2am.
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
  if (!graph || typeof graph !== 'object') return { ok: false, error: 'Not a workflow.' }
  const value = graph as { trigger?: { kind?: TriggerKind }; actions?: unknown[] }
  if (!value.trigger?.kind) return { ok: false, error: 'Pick a trigger.' }
  const allowed: TriggerKind[] = ['lead.created', 'lead.stage_changed', 'lead.idle', 'message.received']
  if (!allowed.includes(value.trigger.kind)) return { ok: false, error: 'Unknown trigger.' }
  if (!Array.isArray(value.actions) || value.actions.length === 0) return { ok: false, error: 'Add at least one action.' }
  if (value.actions.length > 10) return { ok: false, error: 'Ten actions is the limit for one workflow.' }
  // an unknown action kind would save fine and then do nothing at 2am
  for (const action of value.actions as { kind?: string }[]) {
    if (!action?.kind || !ACTION_KINDS.includes(action.kind as ActionKind)) {
      return { ok: false, error: `Unknown action: ${action?.kind ?? 'none'}.` }
    }
  }
  return { ok: true }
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
