'use client'

import { useCallback, useEffect, useState } from 'react'

type Trigger = { kind: string; to?: string; days?: number }
type Condition = { field: string; op: string; value: string }
type Action = { kind: string; template?: string; subject?: string; body?: string; url?: string; email?: string; stage?: string; script?: string; message?: string }
type Workflow = { id: string; name: string; graph: { trigger: Trigger; conditions: Condition[]; actions: Action[] }; enabled: boolean; runs: string; last_run: string | null }
type Preview = {
  workflowId: string
  leadId: string
  matched: boolean
  trigger: string
  conditionResults: { condition: Condition; matched: boolean }[]
  actions: { step: number; kind: string; description: string; configured: boolean }[]
}

const TRIGGERS = [
  { kind: 'lead.created', label: 'A lead arrives' },
  { kind: 'lead.stage_changed', label: 'A lead changes stage' },
  { kind: 'lead.idle', label: 'A lead goes quiet' },
  { kind: 'message.received', label: 'A message comes in' },
]
const ACTIONS = [
  { kind: 'whatsapp.send', label: 'Send a WhatsApp' },
  { kind: 'email.send', label: 'Send an email' },
  { kind: 'call.place', label: 'Place a call' },
  { kind: 'lead.stage', label: 'Move the stage' },
  { kind: 'lead.assign', label: 'Assign to a teammate' },
  { kind: 'webhook.call', label: 'Call a webhook' },
  { kind: 'notify.owner', label: 'Tell the owner' },
]
const FIELDS = ['value', 'source', 'stage', 'name', 'phone', 'email']
const OPS = [
  { op: 'eq', label: 'is' }, { op: 'neq', label: 'is not' }, { op: 'gt', label: 'is more than' },
  { op: 'lt', label: 'is less than' }, { op: 'contains', label: 'contains' }, { op: 'exists', label: 'is set' },
]

const describe = (workflow: Workflow) => {
  const trigger = TRIGGERS.find((item) => item.kind === workflow.graph.trigger.kind)?.label ?? workflow.graph.trigger.kind
  const actions = workflow.graph.actions.map((action) => ACTIONS.find((item) => item.kind === action.kind)?.label ?? action.kind)
  return `${trigger} → ${actions.join(' → ')}`
}

/**
 * The builder is a form, not a canvas. A canvas looks impressive and is harder to use than three
 * dropdowns for the three-step automations a business actually runs.
 */
export function Automations({ role }: { role: string }) {
  const [items, setItems] = useState<Workflow[]>([])
  const [previews, setPreviews] = useState<Preview[]>([])
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [draft, setDraft] = useState<{ name: string; trigger: Trigger; conditions: Condition[]; actions: Action[] }>({
    name: '', trigger: { kind: 'lead.created' }, conditions: [], actions: [{ kind: 'whatsapp.send', template: 'Namaste {{name}}, thanks for writing in. When is a good time to talk?' }],
  })

  const load = useCallback(async () => {
    const response = await fetch('/api/workflows', { cache: 'no-store' })
    if (response.status === 401) { window.location.href = '/login'; return }
    const body = await response.json().catch(() => null)
    setItems(body?.items ?? [])
  }, [])

  useEffect(() => { void load() }, [load])

  const save = async () => {
    setBusy(true); setNote('')
    const response = await fetch('/api/workflows', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ name: draft.name, graph: { trigger: draft.trigger, conditions: draft.conditions, actions: draft.actions } }),
    })
    const body = await response.json().catch(() => null)
    setBusy(false)
    setNote(response.ok ? 'Saved. It runs on the next matching event.' : body?.error?.message ?? 'Could not save that.')
    if (response.ok) { setDraft({ ...draft, name: '' }); void load() }
  }

  const toggle = async (workflow: Workflow) => {
    const response = await fetch('/api/workflows', {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ id: workflow.id, enabled: !workflow.enabled }),
    })
    if (!response.ok) {
      const body = await response.json().catch(() => null)
      setNote(body?.error?.message ?? 'Could not update that automation.')
      return
    }
    void load()
  }

  const preview = async (workflow: Workflow) => {
    setBusy(true); setNote('')
    const response = await fetch('/api/workflows/run', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ workflowId: workflow.id }) })
    const body = await response.json().catch(() => null)
    setBusy(false)
    if (!response.ok || !body?.preview) { setNote(body?.error?.message ?? 'Could not preview that workflow.'); return }
    setPreviews((current) => [{ ...body.preview, workflowId: workflow.id, leadId: body.leadId }, ...current].slice(0, 5))
    setNote(body.preview.matched
      ? 'Preview matched. No action was executed.'
      : 'The conditions do not match the latest lead. No action was executed.')
  }

  const setAction = (index: number, patch: Partial<Action>) => {
    const actions = [...draft.actions]
    actions[index] = { ...actions[index], ...patch }
    setDraft({ ...draft, actions })
  }

  return (
    <div className="mx-auto w-full max-w-[1000px] px-5 py-12 sm:px-8">
      <p className="text-[12px] uppercase tracking-[0.08em] text-ink3">Automations</p>
      <h1 className="mt-2 text-[clamp(1.8rem,3.6vw,2.6rem)] leading-tight tracking-[-0.02em]">When this happens, do that</h1>
      <p className="mt-2 max-w-[46rem] text-[14px] leading-relaxed text-ink2">
        A trigger, any conditions, then up to ten actions in order. Every live run is logged line by line. Preview checks the latest lead without sending anything.
      </p>

      {note && <p role="status" aria-live="polite" className="mt-5 rounded-lg border border-line bg-surface px-3 py-2 text-[12px] text-ink2">{note}</p>}

      <section className="mt-8 border-t border-line pt-6">
        <h2 className="text-[15px] font-medium text-ink">Your automations</h2>
        <div className="mt-3 divide-y divide-line border-t border-line">
          {items.length === 0 && <p className="py-4 text-[13px] text-ink3">None yet. Build one below.</p>}
          {items.map((workflow) => (
            <div key={workflow.id} className="grid grid-cols-1 gap-2 py-3 sm:grid-cols-12 sm:items-center">
              <div className="sm:col-span-6">
                <p className="text-[13px] text-ink">{workflow.name}</p>
                <p className="mt-0.5 text-[12px] text-ink2">{describe(workflow)}</p>
              </div>
              <p className="text-[12px] tabular text-ink3 sm:col-span-2">{workflow.runs} runs</p>
              <div className="flex gap-3 text-[12px] sm:col-span-4 sm:justify-self-end">
                <button type="button" disabled={busy || role === 'member'} onClick={() => void preview(workflow)} className="text-ink underline decoration-line underline-offset-4">Preview</button>
                <button type="button" disabled={role === 'member'} onClick={() => void toggle(workflow)} className={workflow.enabled ? 'text-ink2' : 'text-[#1B4D3E]'}>
                  {workflow.enabled ? 'Pause' : 'Resume'}
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="mt-10 border-t border-line pt-6">
        <h2 className="text-[15px] font-medium text-ink">Build one</h2>

        <label className="mt-4 block text-[11px] uppercase tracking-[0.08em] text-ink3">Name</label>
        <input value={draft.name} onChange={(event) => setDraft({ ...draft, name: event.target.value })} placeholder="Message every new enquiry"
          className="mt-1 w-full rounded-lg border border-line bg-surface px-3 py-2 text-[13px] outline-none focus:border-accent" />

        <label className="mt-4 block text-[11px] uppercase tracking-[0.08em] text-ink3">Trigger</label>
        <div className="mt-1 flex flex-wrap gap-2">
          {TRIGGERS.map((trigger) => (
            <button key={trigger.kind} type="button" onClick={() => setDraft({ ...draft, trigger: { ...draft.trigger, kind: trigger.kind } })}
              className={`rounded-full border px-3 py-1.5 text-[12px] transition-colors ${draft.trigger.kind === trigger.kind ? 'border-ink bg-ink text-canvas' : 'border-line text-ink2 hover:border-ink/40'}`}>
              {trigger.label}
            </button>
          ))}
        </div>
        {draft.trigger.kind === 'lead.idle' && (
          <div className="mt-2 flex items-center gap-2 text-[12px] text-ink2">
            after
            <input type="number" min={1} max={90} value={draft.trigger.days ?? 3} onChange={(event) => setDraft({ ...draft, trigger: { ...draft.trigger, days: Number(event.target.value) } })}
              className="w-16 rounded-lg border border-line bg-surface px-2 py-1 tabular outline-none focus:border-accent" />
            days without activity
          </div>
        )}

        <label className="mt-4 block text-[11px] uppercase tracking-[0.08em] text-ink3">Only when</label>
        <div className="mt-1 space-y-2">
          {draft.conditions.map((condition, index) => (
            <div key={index} className="flex flex-wrap items-center gap-2">
              <select value={condition.field} onChange={(event) => { const c = [...draft.conditions]; c[index].field = event.target.value; setDraft({ ...draft, conditions: c }) }}
                className="rounded-lg border border-line bg-surface px-2 py-1.5 text-[12px] outline-none focus:border-accent">
                {FIELDS.map((field) => <option key={field} value={field}>{field}</option>)}
              </select>
              <select value={condition.op} onChange={(event) => { const c = [...draft.conditions]; c[index].op = event.target.value; setDraft({ ...draft, conditions: c }) }}
                className="rounded-lg border border-line bg-surface px-2 py-1.5 text-[12px] outline-none focus:border-accent">
                {OPS.map((op) => <option key={op.op} value={op.op}>{op.label}</option>)}
              </select>
              {condition.op !== 'exists' && (
                <input value={condition.value} onChange={(event) => { const c = [...draft.conditions]; c[index].value = event.target.value; setDraft({ ...draft, conditions: c }) }}
                  placeholder="value" className="w-28 rounded-lg border border-line bg-surface px-2 py-1.5 text-[12px] outline-none focus:border-accent" />
              )}
              <button type="button" onClick={() => setDraft({ ...draft, conditions: draft.conditions.filter((_, i) => i !== index) })} className="text-[12px] text-ink3">remove</button>
            </div>
          ))}
          <button type="button" onClick={() => setDraft({ ...draft, conditions: [...draft.conditions, { field: 'value', op: 'gt', value: '10000' }] })}
            className="text-[12px] text-ink underline decoration-line underline-offset-4">Add a condition</button>
        </div>

        <label className="mt-5 block text-[11px] uppercase tracking-[0.08em] text-ink3">Then</label>
        <div className="mt-1 space-y-3">
          {draft.actions.map((action, index) => (
            <div key={index} className="rounded-xl border border-line p-3">
              <div className="flex items-center justify-between">
                <select value={action.kind} onChange={(event) => setAction(index, { kind: event.target.value })}
                  className="rounded-lg border border-line bg-surface px-2 py-1.5 text-[12px] outline-none focus:border-accent">
                  {ACTIONS.map((item) => <option key={item.kind} value={item.kind}>{item.label}</option>)}
                </select>
                <button type="button" onClick={() => setDraft({ ...draft, actions: draft.actions.filter((_, i) => i !== index) })} className="text-[12px] text-ink3">remove</button>
              </div>

              {(action.kind === 'whatsapp.send' || action.kind === 'call.place' || action.kind === 'notify.owner') && (
                <textarea value={action.kind === 'whatsapp.send' ? action.template ?? '' : action.kind === 'call.place' ? action.script ?? '' : action.message ?? ''}
                  onChange={(event) => setAction(index, action.kind === 'whatsapp.send' ? { template: event.target.value } : action.kind === 'call.place' ? { script: event.target.value } : { message: event.target.value })}
                  rows={2} placeholder="Use {{name}}, {{phone}}, {{value}} — they are filled in per lead."
                  className="mt-2 w-full rounded-lg border border-line bg-surface px-2 py-1.5 text-[12px] outline-none focus:border-accent" />
              )}
              {action.kind === 'email.send' && (
                <div className="mt-2 space-y-2">
                  <input value={action.subject ?? ''} onChange={(event) => setAction(index, { subject: event.target.value })} placeholder="Subject"
                    className="w-full rounded-lg border border-line bg-surface px-2 py-1.5 text-[12px] outline-none focus:border-accent" />
                  <textarea value={action.body ?? ''} onChange={(event) => setAction(index, { body: event.target.value })} rows={2} placeholder="Body"
                    className="w-full rounded-lg border border-line bg-surface px-2 py-1.5 text-[12px] outline-none focus:border-accent" />
                </div>
              )}
              {action.kind === 'webhook.call' && (
                <input value={action.url ?? ''} onChange={(event) => setAction(index, { url: event.target.value })} placeholder="https://…"
                  className="mt-2 w-full rounded-lg border border-line bg-surface px-2 py-1.5 text-[12px] outline-none focus:border-accent" />
              )}
              {action.kind === 'lead.assign' && (
                <input value={action.email ?? ''} onChange={(event) => setAction(index, { email: event.target.value })} placeholder="teammate@company.com"
                  className="mt-2 w-full rounded-lg border border-line bg-surface px-2 py-1.5 text-[12px] outline-none focus:border-accent" />
              )}
              {action.kind === 'lead.stage' && (
                <select value={action.stage ?? 'contacted'} onChange={(event) => setAction(index, { stage: event.target.value })}
                  className="mt-2 rounded-lg border border-line bg-surface px-2 py-1.5 text-[12px] outline-none focus:border-accent">
                  {['new', 'contacted', 'qualified', 'won', 'lost'].map((stage) => <option key={stage} value={stage}>{stage}</option>)}
                </select>
              )}
            </div>
          ))}
          {draft.actions.length < 10 && (
            <button type="button" onClick={() => setDraft({ ...draft, actions: [...draft.actions, { kind: 'notify.owner', message: 'New lead: {{name}}' }] })}
              className="text-[12px] text-ink underline decoration-line underline-offset-4">Add an action</button>
          )}
        </div>

        <button type="button" disabled={busy || role === 'member' || draft.name.trim().length < 2} onClick={() => void save()}
          className="mt-5 rounded-xl bg-ink px-5 py-2.5 text-[13px] text-canvas disabled:opacity-40">
          {busy ? 'Saving…' : 'Save automation'}
        </button>
        {role === 'member' && <p className="mt-2 text-[12px] text-ink3">Only an owner or admin can build automations.</p>}
      </section>

      {previews.length > 0 && (
        <section className="mt-10 border-t border-line pt-6">
          <h2 className="text-[15px] font-medium text-ink">Read-only previews</h2>
          <div className="mt-3 space-y-3">
            {previews.map((item, index) => (
              <div key={`${item.workflowId}-${index}`} className="rounded-xl border border-line p-3">
                <p className={`text-[12px] font-medium ${item.matched ? 'text-[#1B4D3E]' : 'text-ink2'}`}>{item.matched ? 'Conditions match' : 'Conditions do not match'}</p>
                <p className="mt-1 text-[11px] text-ink3">Lead {item.leadId.slice(0, 8)} · {item.trigger}</p>
                <ol className="mt-3 space-y-2">
                  {item.actions.map((action) => (
                    <li key={action.step} className="flex items-start justify-between gap-3 text-[12px]">
                      <span className="text-ink2">{action.step}. {action.description}</span>
                      <span className={action.configured ? 'shrink-0 text-[#1B4D3E]' : 'shrink-0 text-ink3'}>{action.configured ? 'Configured' : 'Needs setup'}</span>
                    </li>
                  ))}
                </ol>
                <p className="mt-3 text-[11px] text-ink3">No action was executed. Preview only.</p>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  )
}
