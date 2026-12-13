'use client'

import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { IntegrationSettings } from '@/components/integration-settings'

type WorkspaceRow = {
  id: string
  name: string
  slug: string
  status: string
  owner_email: string | null
  plan: string
  subscription_status: string
}
type PaymentRow = {
  id: string
  workspace_name: string
  plan_code: string
  amount_paise: number
  upi_reference: string
  payer_name: string
  status: string
}
type AuditRow = {
  id: string
  action: string
  target_type: string
  actor_email: string | null
  created_at: string
}
type PlatformUser = {
  id: string
  name: string
  email: string
  created_at: string
  last_login_at: string | null
  disabled_at: string | null
  platform_role: string | null
  workspaces: { workspaceId: string; workspaceName: string; role: string }[]
}
type UsageRow = {
  id: string
  name: string
  slug: string
  status: string
  plan: string
  subscription_status: string
  leads: number
  users: number
  conversations: number
  automation_events: number
}
type OperationsData = {
  summary: { pending: number; failed: number; processed_24h: number; oldest_pending_at: string | null; last_processed_at: string | null }
  queue: { processing_status: string; count: number; oldest_created_at: string | null; last_processed_at: string | null }[]
  failures: { id: string; workspace_name: string | null; channel: string; event_type: string; attempt_count: number; last_error: string | null; created_at: string }[]
}
type PlatformSettings = {
  upi_id: string | null
  payee_name: string | null
  instructions: string
}
type Filter = 'all' | 'active' | 'suspended' | 'closed'

const money = (paise: number) => (paise / 100).toLocaleString('en-IN', { maximumFractionDigits: 2 })
const dateTime = (value: string) => new Date(value).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })

export default function PlatformPage() {
  const [workspaces, setWorkspaces] = useState<WorkspaceRow[]>([])
  const [payments, setPayments] = useState<PaymentRow[]>([])
  const [events, setEvents] = useState<AuditRow[]>([])
  const [users, setUsers] = useState<PlatformUser[]>([])
  const [usage, setUsage] = useState<UsageRow[]>([])
  const [operations, setOperations] = useState<OperationsData | null>(null)
  const [userSearch, setUserSearch] = useState('')
  const [planDraft, setPlanDraft] = useState<Record<string, string>>({})
  const [summary, setSummary] = useState<Record<string, string | number>>({})
  const [settings, setSettings] = useState<PlatformSettings>({ upi_id: '', payee_name: '', instructions: 'Pay using your UPI app, then submit the UTR/reference. Access activates only after manual verification.' })
  const [billingForm, setBillingForm] = useState({ upiId: '', payeeName: '', instructions: 'Pay using your UPI app, then submit the UTR/reference. Access activates only after manual verification.' })
  const [search, setSearch] = useState('')
  const [filter, setFilter] = useState<Filter>('all')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)

  async function load() {
    setError('')
    const response = await fetch('/api/platform', { cache: 'no-store' })
    const data = await response.json().catch(() => ({}))
    if (!response.ok) {
      setError(data?.error?.message || 'Could not load the platform overview.')
      return
    }
    setWorkspaces(data.workspaces || [])
    setPayments(data.payments || [])
    setSummary(data.summary || {})
    if (data.settings) {
      setSettings(data.settings)
      setBillingForm({
        upiId: data.settings.upi_id || '',
        payeeName: data.settings.payee_name || '',
        instructions: data.settings.instructions || '',
      })
    }
    const [auditResponse, usageResponse, operationsResponse] = await Promise.all([
      fetch('/api/platform/audit', { cache: 'no-store' }),
      fetch('/api/platform/usage', { cache: 'no-store' }),
      fetch('/api/platform/operations', { cache: 'no-store' }),
    ])
    if (auditResponse.ok) {
      const auditData = await auditResponse.json().catch(() => ({}))
      setEvents(auditData.events || [])
    }
    if (usageResponse.ok) {
      const usageData = await usageResponse.json().catch(() => ({}))
      setUsage(usageData.workspaces || [])
    }
    if (operationsResponse.ok) {
      const operationsData = await operationsResponse.json().catch(() => null)
      if (operationsData) setOperations(operationsData)
    }
  }

  async function loadUsers(term: string) {
    const response = await fetch('/api/platform/users?q=' + encodeURIComponent(term), { cache: 'no-store' })
    const data = await response.json().catch(() => ({}))
    if (response.ok) setUsers(data.users || [])
  }

  useEffect(() => { void load() }, [])
  useEffect(() => { void loadUsers(userSearch) }, [userSearch])

  const visibleWorkspaces = useMemo(() => {
    const query = search.trim().toLowerCase()
    return workspaces.filter(workspace => {
      const matchesStatus = filter === 'all' || workspace.status === filter
      const matchesQuery = !query || [workspace.name, workspace.slug, workspace.owner_email || '', workspace.plan]
        .some(value => value.toLowerCase().includes(query))
      return matchesStatus && matchesQuery
    })
  }, [workspaces, search, filter])

  async function setWorkspaceStatus(workspace: WorkspaceRow) {
    const nextStatus = workspace.status === 'active' ? 'suspended' : 'active'
    const reason = nextStatus === 'suspended'
      ? window.prompt('Reason for suspending this business workspace?')?.trim() || ''
      : 'Reactivated by Super Admin'
    if (nextStatus === 'suspended' && reason.length < 5) {
      setNotice('Suspension cancelled. Enter a clear reason of at least 5 characters.')
      return
    }
    if (!window.confirm(`${nextStatus === 'suspended' ? 'Suspend' : 'Reactivate'} ${workspace.name}?`)) return
    setBusy(true)
    const response = await fetch('/api/platform', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'workspace_status', workspaceId: workspace.id, status: nextStatus, reason }),
    })
    const data = await response.json().catch(() => ({}))
    setBusy(false)
    if (!response.ok) {
      setError(data?.error?.message || 'Workspace status update failed.')
      return
    }
    setNotice(`${workspace.name} is now ${nextStatus}.`)
    await load()
  }

  async function reviewPayment(payment: PaymentRow, decision: 'approve' | 'reject') {
    const note = decision === 'reject'
      ? window.prompt('Reason for rejecting this payment request?')?.trim() || ''
      : window.prompt('Confirm bank credit reference checked. Add a short note (optional):')?.trim() || 'Verified against bank credit'
    if (decision === 'reject' && note.length < 5) {
      setNotice('Payment rejection cancelled. A clear reason is required.')
      return
    }
    if (!window.confirm(`${decision === 'approve' ? 'Approve' : 'Reject'} payment for ${payment.workspace_name}?`)) return
    setBusy(true)
    const response = await fetch('/api/billing', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ requestId: payment.id, decision, note }),
    })
    const data = await response.json().catch(() => ({}))
    setBusy(false)
    if (!response.ok) {
      setError(data?.error?.message || 'Payment review failed.')
      return
    }
    setNotice(`Payment request ${decision === 'approve' ? 'approved' : 'rejected'}.`)
    await load()
  }

  async function updatePlatformUser(user: PlatformUser, action: 'disable' | 'enable' | 'platform_role', role?: 'super_admin' | 'support' | 'none') {
    const reason = window.prompt('Enter the reason for this access change (at least 5 characters):')?.trim() || ''
    if (reason.length < 5) {
      setNotice('Access change cancelled. A clear reason is required.')
      return
    }
    const actionLabel = action === 'platform_role' ? (role === 'none' ? 'remove platform access from' : 'set platform role for') : (action === 'disable' ? 'disable' : 'enable')
    if (!window.confirm('Confirm ' + actionLabel + ' ' + user.email + '?')) return
    setBusy(true)
    const response = await fetch('/api/platform/users', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId: user.id, action, role, reason }),
    })
    const data = await response.json().catch(() => ({}))
    setBusy(false)
    if (!response.ok) {
      setError(data?.error?.message || 'User access change failed.')
      return
    }
    setNotice('User access updated.')
    await loadUsers(userSearch)
  }

  async function assignPlan(workspace: WorkspaceRow, planCode: string) {
    const reason = window.prompt('Why are you changing the plan for ' + workspace.name + '?')?.trim() || ''
    if (reason.length < 5) {
      setNotice('Plan change cancelled. A clear reason is required.')
      return
    }
    if (!window.confirm('Assign ' + planCode + ' to ' + workspace.name + '?')) return
    setBusy(true)
    const response = await fetch('/api/platform', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'subscription_plan', workspaceId: workspace.id, planCode, subscriptionStatus: 'active', reason }),
    })
    const data = await response.json().catch(() => ({}))
    setBusy(false)
    if (!response.ok) {
      setError(data?.error?.message || 'Plan assignment failed.')
      return
    }
    setNotice('Plan updated for ' + workspace.name + '.')
    await load()
  }

  async function saveBilling(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setBusy(true)
    setNotice('')
    const response = await fetch('/api/platform', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'billing_settings',
        upiId: billingForm.upiId,
        payeeName: billingForm.payeeName,
        instructions: billingForm.instructions,
      }),
    })
    const data = await response.json().catch(() => ({}))
    setBusy(false)
    if (!response.ok) {
      setError(data?.error?.message || 'Could not save platform billing settings.')
      return
    }
    setSettings({ upi_id: billingForm.upiId || null, payee_name: billingForm.payeeName || null, instructions: billingForm.instructions })
    setNotice('Platform billing settings saved.')
  }

  return (
    <div className="space-y-10">
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-line pb-6">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-[.18em] text-[#806a43]">LEads · Control plane</p>
          <h1 className="mt-2 text-[30px] font-bold tracking-[-.045em] text-[#201e19] sm:text-[34px]">Platform overview</h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-[#625d53]">Manage customer businesses, subscriptions, global integrations and platform operations from one place.</p>
        </div>
        <button type="button" onClick={() => void load()} disabled={busy} className="rounded-lg border border-line-strong bg-white px-4 py-2.5 text-xs font-semibold text-ink2 hover:bg-surface2 disabled:opacity-50">Refresh data</button>
      </header>

      {error && <p role="alert" className="rounded-lg border border-[#edd1cb] bg-[#fff4f1] px-4 py-3 text-sm text-[#9c3428]">{error}</p>}
      {notice && <p role="status" className="rounded-lg border border-line bg-white px-4 py-3 text-sm text-ink2">{notice}</p>}

      <section aria-label="Platform summary" className="grid grid-cols-2 gap-x-6 gap-y-5 border-b border-line pb-7 md:grid-cols-4">
        {[
          ['Businesses', summary.businesses],
          ['Active workspaces', summary.active],
          ['Suspended', summary.suspended],
          ['Payments to review', summary.pending_payments],
        ].map(([label, value]) => (
          <div key={String(label)} className="min-w-0">
            <p className="text-[11px] font-medium text-[#91897d]">{label}</p>
            <p className="mt-2 text-[28px] font-semibold tracking-tight tabular-nums text-[#201e19]">{value ?? '—'}</p>
          </div>
        ))}
      </section>

      <section id="businesses" className="scroll-mt-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[.16em] text-[#806a43]">Customer accounts</p>
            <h2 className="mt-1 text-xl font-semibold tracking-tight text-[#201e19]">Businesses</h2>
            <p className="mt-1 text-xs text-[#91897d]">Search, inspect and control workspace access.</p>
          </div>
          <p className="text-xs tabular-nums text-[#91897d]">{visibleWorkspaces.length} of {workspaces.length} shown</p>
        </div>
        <div className="mt-4 flex flex-col gap-2 sm:flex-row">
          <input value={search} onChange={event => setSearch(event.target.value)} placeholder="Search business, owner, workspace or plan" className="min-h-10 min-w-0 flex-1 rounded-lg border border-line-strong bg-white px-3 py-2 text-sm text-ink" />
          <select value={filter} onChange={event => setFilter(event.target.value as Filter)} aria-label="Filter businesses by status" className="min-h-10 rounded-lg border border-line-strong bg-white px-3 py-2 text-sm text-ink">
            <option value="all">All statuses</option>
            <option value="active">Active</option>
            <option value="suspended">Suspended</option>
            <option value="closed">Closed</option>
          </select>
        </div>
        <div className="mt-3 overflow-x-auto border-y border-line">
          <table className="w-full min-w-[720px] text-left text-sm">
            <thead><tr className="border-b border-line text-[10px] font-bold uppercase tracking-[.1em] text-[#91897d]">
              {['Business', 'Owner', 'Subscription', 'Workspace status', ''].map(label => <th key={label} className="px-3 py-3 font-semibold">{label}</th>)}
            </tr></thead>
            <tbody>
              {visibleWorkspaces.map(workspace => (
                <tr key={workspace.id} className="border-b border-line last:border-0 hover:bg-white/70">
                  <td className="px-3 py-4"><p className="font-semibold text-[#201e19]">{workspace.name}</p><p className="mt-0.5 text-[11px] text-[#91897d]">{workspace.slug}</p></td>
                  <td className="px-3 py-4 text-xs text-[#625d53]">{workspace.owner_email || 'Not assigned'}</td>
                  <td className="px-3 py-4"><p className="text-xs font-semibold capitalize text-[#201e19]">{workspace.plan}</p><p className="mt-0.5 text-[11px] capitalize text-[#91897d]">{workspace.subscription_status}</p></td>
                  <td className="px-3 py-4"><span className="inline-flex items-center gap-2 text-xs capitalize text-[#625d53]"><span className={`h-1.5 w-1.5 rounded-full ${workspace.status === 'active' ? 'bg-[#66836c]' : 'bg-[#a77b53]'}`} />{workspace.status}</span></td>
                  <td className="px-3 py-4 text-right">{workspace.status !== 'closed' && <button type="button" disabled={busy} onClick={() => void setWorkspaceStatus(workspace)} className="rounded-md border border-line-strong px-3 py-1.5 text-[11px] font-semibold text-[#625d53] hover:bg-white disabled:opacity-50">{workspace.status === 'active' ? 'Suspend' : 'Reactivate'}</button>}</td>
                </tr>
              ))}
              {visibleWorkspaces.length === 0 && <tr><td colSpan={5} className="px-3 py-10 text-center text-sm text-[#91897d]">No businesses match these filters.</td></tr>}
            </tbody>
          </table>
        </div>
      </section>

      <section id="payments" className="scroll-mt-8 border-t border-line pt-8">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-[.16em] text-[#806a43]">Revenue operations</p>
          <h2 className="mt-1 text-xl font-semibold tracking-tight text-[#201e19]">Payment review</h2>
          <p className="mt-1 text-xs text-[#91897d]">Verify UPI references against actual bank credit before activating a subscription.</p>
        </div>
        <div className="mt-4 divide-y divide-line border-y border-line">
          {payments.length === 0 && <p className="py-8 text-sm text-[#91897d]">No payment requests yet.</p>}
          {payments.map(payment => (
            <div key={payment.id} className="flex flex-wrap items-center justify-between gap-4 py-4">
              <div className="min-w-0">
                <p className="text-sm font-semibold text-[#201e19]">{payment.workspace_name} <span className="font-normal capitalize text-[#625d53]">· {payment.plan_code}</span></p>
                <p className="mt-1 text-xs text-[#625d53]">₹{money(payment.amount_paise)} · {payment.payer_name} · UTR {payment.upi_reference}</p>
                <p className="mt-1 text-[10px] uppercase tracking-wider text-[#91897d]">{payment.status}</p>
              </div>
              {payment.status === 'pending' && <div className="flex gap-2"><button type="button" disabled={busy} onClick={() => void reviewPayment(payment, 'approve')} className="rounded-md bg-[#211f1a] px-3 py-2 text-xs font-semibold text-white hover:bg-[#403a2e] disabled:opacity-50">Approve</button><button type="button" disabled={busy} onClick={() => void reviewPayment(payment, 'reject')} className="rounded-md border border-line-strong px-3 py-2 text-xs font-semibold text-[#625d53] hover:bg-white disabled:opacity-50">Reject</button></div>}
            </div>
          ))}
        </div>
      </section>

      <section id="audit" className="scroll-mt-8 border-t border-line pt-8">
        <p className="text-[10px] font-bold uppercase tracking-[.16em] text-[#806a43]">Accountability</p>
        <h2 className="mt-1 text-xl font-semibold tracking-tight text-[#201e19]">Platform audit trail</h2>
        <div className="mt-4 divide-y divide-line border-y border-line">
          {events.length === 0 && <p className="py-6 text-sm text-[#91897d]">No platform events recorded yet.</p>}
          {events.map((event, index) => <div key={event.id || index} className="flex flex-wrap items-center justify-between gap-2 py-3"><div><p className="text-xs font-semibold text-[#201e19]">{event.action} <span className="font-normal text-[#625d53]">· {event.target_type}</span></p><p className="mt-1 text-[11px] text-[#91897d]">{event.actor_email || 'System'}</p></div><time className="text-[11px] text-[#91897d]">{dateTime(event.created_at)}</time></div>)}
        </div>
      </section>

      <section id="settings" className="scroll-mt-8 border-t border-line pt-8">
        <p className="text-[10px] font-bold uppercase tracking-[.16em] text-[#806a43]">Commercial setup</p>
        <h2 className="mt-1 text-xl font-semibold tracking-tight text-[#201e19]">Platform billing details</h2>
        <p className="mt-1 text-xs text-[#91897d]">These merchant details are shown to customer workspaces for manual UPI subscription payments.</p>
        <form onSubmit={saveBilling} className="mt-4 grid max-w-3xl gap-4 border-y border-line py-5 sm:grid-cols-2">
          <label className="text-xs font-semibold text-[#625d53]">Merchant UPI ID<input value={billingForm.upiId} onChange={event => setBillingForm(old => ({ ...old, upiId: event.target.value }))} placeholder="merchant@upi" className="mt-1.5 w-full rounded-lg border border-line-strong bg-white px-3 py-2.5 text-sm font-normal text-[#201e19]" /></label>
          <label className="text-xs font-semibold text-[#625d53]">Payee name<input value={billingForm.payeeName} onChange={event => setBillingForm(old => ({ ...old, payeeName: event.target.value }))} placeholder="Registered merchant name" className="mt-1.5 w-full rounded-lg border border-line-strong bg-white px-3 py-2.5 text-sm font-normal text-[#201e19]" /></label>
          <label className="text-xs font-semibold text-[#625d53] sm:col-span-2">Payment instructions<textarea value={billingForm.instructions} onChange={event => setBillingForm(old => ({ ...old, instructions: event.target.value }))} rows={3} className="mt-1.5 w-full rounded-lg border border-line-strong bg-white px-3 py-2.5 text-sm font-normal text-[#201e19]" /></label>
          <button type="submit" disabled={busy} className="w-fit rounded-lg bg-[#211f1a] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#403a2e] disabled:opacity-50">Save billing details</button>
          <p className="self-center text-[11px] text-[#91897d]">{settings.upi_id ? `Configured for ${settings.payee_name || settings.upi_id}` : 'Merchant UPI details are not configured.'}</p>
        </form>
      </section>

      <div id="integrations" className="scroll-mt-8 border-t border-line pt-8">
        <p className="text-[10px] font-bold uppercase tracking-[.16em] text-[#806a43]">Platform connections</p>
        <h2 className="mt-1 text-xl font-semibold tracking-tight text-[#201e19]">Global integrations</h2>
        <p className="mt-1 text-xs text-[#91897d]">Provider app credentials and platform services. These are never editable from customer workspaces.</p>
        <IntegrationSettings />
      </div>
    </div>
  )
}
