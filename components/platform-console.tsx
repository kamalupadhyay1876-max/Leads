'use client'

import { useEffect, useMemo, useState, type FormEvent } from 'react'
import Link from 'next/link'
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
  isCurrent: boolean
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

const SECTION_META: Record<string, { title: string; description: string }> = {
  overview: { title: 'Platform overview', description: 'A clear view of the LEads service and the areas that need your attention.' },
  businesses: { title: 'Businesses', description: 'Find customer workspaces, review their plan and control access.' },
  plans: { title: 'Plans & billing', description: 'Manage subscription plans and the current billing catalogue.' },
  users: { title: 'Users & access', description: 'Manage platform roles and review account access across workspaces.' },
  usage: { title: 'Workspace usage', description: 'Review actual platform consumption. Quotas are not enforced yet.' },
  operations: { title: 'Automation operations', description: 'Monitor inbound event processing and safely retry failed events.' },
  payments: { title: 'Payment review', description: 'Verify UPI references against bank credits before activating subscriptions.' },
  audit: { title: 'Platform audit trail', description: 'Review privileged changes and the account that performed them.' },
  settings: { title: 'Platform settings', description: 'Configure the merchant details shown during manual UPI checkout.' },
  integrations: { title: 'Global integrations', description: 'Manage provider credentials used by the LEads platform.' },
}

export function PlatformConsole({ section = 'overview' }: { section?: string }) {
  const [workspaces, setWorkspaces] = useState<WorkspaceRow[]>([])
  const [payments, setPayments] = useState<PaymentRow[]>([])
  const [events, setEvents] = useState<AuditRow[]>([])
  const [users, setUsers] = useState<PlatformUser[]>([])
  const [usage, setUsage] = useState<UsageRow[]>([])
  const [operations, setOperations] = useState<OperationsData | null>(null)
  const [userSearch, setUserSearch] = useState('')
  const [planDraft, setPlanDraft] = useState<Record<string, string>>({})
  const [subscriptionStatusDraft, setSubscriptionStatusDraft] = useState<Record<string, string>>({})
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
    const needsOverview = ['overview', 'businesses', 'plans', 'payments', 'settings'].includes(section)
    if (needsOverview) {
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
    }
    if (section === 'audit') {
      const response = await fetch('/api/platform/audit', { cache: 'no-store' })
      const data = await response.json().catch(() => ({}))
      if (response.ok) setEvents(data.events || [])
      else setError(data?.error?.message || 'Could not load the platform audit trail.')
    }
    if (section === 'usage') {
      const response = await fetch('/api/platform/usage', { cache: 'no-store' })
      const data = await response.json().catch(() => ({}))
      if (response.ok) setUsage(data.workspaces || [])
      else setError(data?.error?.message || 'Could not load workspace usage.')
    }
    if (section === 'operations') {
      const response = await fetch('/api/platform/operations', { cache: 'no-store' })
      const data = await response.json().catch(() => null)
      if (response.ok && data) setOperations(data)
      else setError(data?.error?.message || 'Could not load automation operations.')
    }
  }

  async function loadUsers(term: string) {
    const response = await fetch('/api/platform/users?q=' + encodeURIComponent(term), { cache: 'no-store' })
    const data = await response.json().catch(() => ({}))
    if (response.ok) setUsers(data.users || [])
  }

  useEffect(() => { void load() }, [section])
  useEffect(() => { if (section === 'users') void loadUsers(userSearch) }, [userSearch, section])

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

  async function updatePlatformUser(user: PlatformUser, action: 'disable' | 'enable' | 'platform_role', role?: 'super_admin' | 'none') {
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

  async function assignPlan(workspace: WorkspaceRow, planCode: string, subscriptionStatus: string) {
    const reason = window.prompt('Why are you changing the plan for ' + workspace.name + '?')?.trim() || ''
    if (reason.length < 5) {
      setNotice('Plan change cancelled. A clear reason is required.')
      return
    }
    if (!window.confirm('Save ' + planCode + ' · ' + subscriptionStatus + ' for ' + workspace.name + '?')) return
    setBusy(true)
    const response = await fetch('/api/platform', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'subscription_plan', workspaceId: workspace.id, planCode, subscriptionStatus, reason }),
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

  async function retryFailedEvent(eventId: string, workspaceName: string | null) {
    const reason = window.prompt('Why are you retrying this failed event for ' + (workspaceName || 'this workspace') + '?')?.trim() || ''
    if (reason.length < 5) {
      setNotice('Retry cancelled. A clear reason is required.')
      return
    }
    if (!window.confirm('Requeue this failed automation event?')) return
    setBusy(true)
    const response = await fetch('/api/platform/operations', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ eventId, reason }),
    })
    const data = await response.json().catch(() => ({}))
    setBusy(false)
    if (!response.ok) {
      setError(data?.error?.message || 'Could not requeue this event.')
      return
    }
    setNotice('Event queued for retry. It will run when the worker is available.')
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
          <h1 className="mt-2 text-[30px] font-bold tracking-[-.045em] text-[#201e19] sm:text-[34px]">{SECTION_META[section]?.title ?? SECTION_META.overview.title}</h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-[#625d53]">{SECTION_META[section]?.description ?? SECTION_META.overview.description}</p>
        </div>
        <button type="button" onClick={() => void load()} disabled={busy} className="rounded-lg border border-line-strong bg-white px-4 py-2.5 text-xs font-semibold text-ink2 hover:bg-surface2 disabled:opacity-50">Refresh data</button>
      </header>

      {error && <p role="alert" className="rounded-lg border border-[#edd1cb] bg-[#fff4f1] px-4 py-3 text-sm text-[#9c3428]">{error}</p>}
      {notice && <p role="status" className="rounded-lg border border-line bg-white px-4 py-3 text-sm text-ink2">{notice}</p>}

      {section === 'overview' && <>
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

        <section className="border-t border-line pt-8">
          <p className="text-[10px] font-bold uppercase tracking-[.16em] text-[#806a43]">Control centre</p>
          <h2 className="mt-1 text-xl font-semibold tracking-tight text-[#201e19]">Platform management</h2>
          <p className="mt-1 text-xs text-[#91897d]">Choose a focused area to manage the LEads service.</p>
          <div className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {[
              ['Businesses', 'Customer workspaces and lifecycle', '/platform/businesses'],
              ['Users & access', 'Accounts, memberships and platform roles', '/platform/users'],
              ['Plans & billing', 'Plan catalogue and subscription state', '/platform/plans'],
              ['Usage', 'Cross-workspace service consumption', '/platform/usage'],
              ['Operations', 'Automation queue and failed events', '/platform/operations'],
              ['Payment review', 'Verify manual UPI requests', '/platform/payments'],
              ['Audit trail', 'Privileged platform activity', '/platform/audit'],
              ['Platform settings', 'Merchant billing details', '/platform/settings'],
              ['Global integrations', 'Provider credentials and services', '/platform/integrations'],
            ].map(([title, description, href]) => <Link key={href} href={href} className="group border border-line bg-white px-4 py-4 transition hover:border-[#b6a47e]"><span className="text-sm font-semibold text-[#201e19]">{title}</span><span className="mt-1 block text-xs leading-5 text-[#91897d]">{description}</span><span className="mt-3 block text-[11px] font-semibold text-[#806a43]">Open section →</span></Link>)}
          </div>
        </section>
      </>}
      {section === 'businesses' && (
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
              {['Business', 'Owner', 'Current plan', 'Workspace status', ''].map(label => <th key={label} className="px-3 py-3 font-semibold">{label}</th>)}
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

      )}
      {section === 'plans' && (
      <section id="plans" className="scroll-mt-8 border-t border-line pt-8">
        <p className="text-[10px] font-bold uppercase tracking-[.16em] text-[#806a43]">Commercial model</p>
        <h2 className="mt-1 text-xl font-semibold tracking-tight text-[#201e19]">Plans &amp; billing</h2>
        <p className="mt-1 text-xs text-[#91897d]">Current monthly catalogue prices. Assign a plan and subscription state below; all changes are audited with a reason.</p>
        <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {[['Free', '₹0', 'free'], ['Starter', '₹499', 'starter'], ['Growth', '₹1,499', 'growth'], ['Business', '₹3,999', 'business']].map(([name, price, code]) => <div key={code} className="border-y border-line py-4"><p className="text-xs text-[#91897d]">{name}</p><p className="mt-1 text-2xl font-semibold tracking-tight text-[#201e19]">{price}<span className="ml-1 text-xs font-normal text-[#91897d]">/ month</span></p><p className="mt-1 text-[10px] uppercase tracking-wider text-[#91897d]">{code}</p></div>)}
        </div>
        <div className="mt-8">
          <h3 className="text-sm font-semibold text-[#201e19]">Workspace subscriptions</h3>
          <p className="mt-1 text-xs text-[#91897d]">Assign a plan and control the subscription state for each customer workspace. Every change requires a reason and is audited.</p>
          <div className="mt-3 overflow-x-auto border-y border-line">
            <table className="w-full min-w-[760px] text-left text-sm">
              <thead><tr className="border-b border-line text-[10px] font-bold uppercase tracking-[.1em] text-[#91897d]">{['Workspace', 'Current subscription', 'Plan', 'Status', ''].map(label => <th key={label} className="px-3 py-3 font-semibold">{label}</th>)}</tr></thead>
              <tbody>
                {workspaces.map(workspace => <tr key={workspace.id} className="border-b border-line last:border-0">
                  <td className="px-3 py-3"><p className="text-xs font-semibold text-[#201e19]">{workspace.name}</p><p className="text-[10px] text-[#91897d]">{workspace.slug}</p></td>
                  <td className="px-3 py-3 text-xs capitalize text-[#625d53]">{workspace.plan} · {workspace.subscription_status}</td>
                  <td className="px-3 py-3"><select aria-label={`Plan for ${workspace.name}`} value={planDraft[workspace.id] ?? (['free','starter','growth','business'].includes(workspace.plan) ? workspace.plan : 'free')} onChange={event => setPlanDraft(old => ({ ...old, [workspace.id]: event.target.value }))} className="rounded-md border border-line-strong bg-white px-2 py-1.5 text-[11px]"><option value="free">Free</option><option value="starter">Starter</option><option value="growth">Growth</option><option value="business">Business</option></select></td>
                  <td className="px-3 py-3"><select aria-label={`Subscription status for ${workspace.name}`} value={subscriptionStatusDraft[workspace.id] ?? (['trialing','active','past_due','pending','cancelled','suspended'].includes(workspace.subscription_status) ? workspace.subscription_status : 'active')} onChange={event => setSubscriptionStatusDraft(old => ({ ...old, [workspace.id]: event.target.value }))} className="rounded-md border border-line-strong bg-white px-2 py-1.5 text-[11px]"><option value="trialing">Trialing</option><option value="active">Active</option><option value="past_due">Past due</option><option value="pending">Pending payment</option><option value="cancelled">Cancelled</option><option value="suspended">Suspended</option></select></td>
                  <td className="px-3 py-3"><button type="button" disabled={busy} onClick={() => void assignPlan(workspace, planDraft[workspace.id] ?? (['free','starter','growth','business'].includes(workspace.plan) ? workspace.plan : 'free'), subscriptionStatusDraft[workspace.id] ?? (['trialing','active','past_due','pending','cancelled','suspended'].includes(workspace.subscription_status) ? workspace.subscription_status : 'active'))} className="rounded-md border border-line-strong px-3 py-1.5 text-[10px] font-semibold text-[#625d53] disabled:opacity-50">Save</button></td>
                </tr>)}
                {workspaces.length === 0 && <tr><td colSpan={5} className="px-3 py-8 text-center text-sm text-[#91897d]">No workspaces found.</td></tr>}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      )}
      {section === 'users' && (
      <section id="users" className="scroll-mt-8 border-t border-line pt-8">
        <p className="text-[10px] font-bold uppercase tracking-[.16em] text-[#806a43]">Identity &amp; access</p>
        <h2 className="mt-1 text-xl font-semibold tracking-tight text-[#201e19]">Users &amp; platform operators</h2>
        <p className="mt-1 text-xs text-[#91897d]">Review account access across the platform. Platform roles are separate from each user’s workspace memberships.</p>
        <input value={userSearch} onChange={event => setUserSearch(event.target.value)} placeholder="Search users by name or email" className="mt-4 min-h-10 w-full max-w-md rounded-lg border border-line-strong bg-white px-3 py-2 text-sm" />
        <div className="mt-3 overflow-x-auto border-y border-line">
          <table className="w-full min-w-[900px] text-left text-sm">
            <thead><tr className="border-b border-line text-[10px] font-bold uppercase tracking-[.1em] text-[#91897d]">{['User', 'Workspace memberships', 'Platform role', 'Account', 'Last sign-in', 'Access'].map(label => <th key={label} className="px-3 py-3 font-semibold">{label}</th>)}</tr></thead>
            <tbody>
              {users.map(user => (
                <tr key={user.id} className="border-b border-line last:border-0 hover:bg-white/70">
                  <td className="px-3 py-4"><p className="text-xs font-semibold text-[#201e19]">{user.name}{user.isCurrent ? ' · You' : ''}</p><p className="mt-0.5 text-[11px] text-[#91897d]">{user.email}</p></td>
                  <td className="px-3 py-4"><div className="space-y-1">{user.workspaces.length ? user.workspaces.map(workspace => <p key={workspace.workspaceId} className="text-[11px] text-[#625d53]">{workspace.workspaceName} <span className="text-[#91897d]">· {workspace.role}</span></p>) : <span className="text-[11px] text-[#91897d]">No workspace</span>}</div></td>
                  <td className="px-3 py-4"><select aria-label={`Platform role for ${user.email}`} disabled={user.isCurrent || busy} value={user.platform_role || 'none'} onChange={event => void updatePlatformUser(user, 'platform_role', event.target.value as 'super_admin'|'none')} className="rounded-md border border-line-strong bg-white px-2 py-1.5 text-[11px] disabled:opacity-50"><option value="none">No platform access</option>{user.platform_role === 'support' && <option value="support" disabled>Support · limited console not enabled</option>}<option value="super_admin">Super Admin</option></select></td>
                  <td className="px-3 py-4"><span className={`text-xs ${user.disabled_at ? 'text-[#a33a31]' : 'text-[#66836c]'}`}>{user.disabled_at ? 'Disabled' : 'Active'}</span></td>
                  <td className="px-3 py-4 text-[11px] text-[#91897d]">{user.last_login_at ? dateTime(user.last_login_at) : 'Never'}</td>
                  <td className="px-3 py-4">{!user.isCurrent && <button type="button" disabled={busy} onClick={() => void updatePlatformUser(user, user.disabled_at ? 'enable' : 'disable')} className="rounded-md border border-line-strong px-3 py-1.5 text-[11px] font-semibold text-[#625d53] disabled:opacity-50">{user.disabled_at ? 'Enable' : 'Disable'}</button>}</td>
                </tr>
              ))}
              {users.length === 0 && <tr><td colSpan={6} className="px-3 py-8 text-center text-sm text-[#91897d]">No users found.</td></tr>}
            </tbody>
          </table>
        </div>
      </section>

      )}
      {section === 'usage' && (
      <section id="usage" className="scroll-mt-8 border-t border-line pt-8">
        <p className="text-[10px] font-bold uppercase tracking-[.16em] text-[#806a43]">Service usage</p>
        <h2 className="mt-1 text-xl font-semibold tracking-tight text-[#201e19]">Workspace usage</h2>
        <p className="mt-1 text-xs text-[#91897d]">Actual counts from the database; these are not yet enforced quotas.</p>
        <div className="mt-4 overflow-x-auto border-y border-line">
          <table className="w-full min-w-[760px] text-left text-sm">
            <thead><tr className="border-b border-line text-[10px] font-bold uppercase tracking-[.1em] text-[#91897d]">{['Workspace', 'Plan', 'Users', 'Leads', 'Conversations', 'Automation events'].map(label => <th key={label} className="px-3 py-3 font-semibold">{label}</th>)}</tr></thead>
            <tbody>
              {usage.map(row => <tr key={row.id} className="border-b border-line last:border-0"><td className="px-3 py-3"><p className="text-xs font-semibold text-[#201e19]">{row.name}</p><p className="text-[10px] text-[#91897d]">{row.slug}</p></td><td className="px-3 py-3 text-xs capitalize">{row.plan} · {row.subscription_status}</td><td className="px-3 py-3 text-xs tabular-nums">{row.users}</td><td className="px-3 py-3 text-xs tabular-nums">{row.leads}</td><td className="px-3 py-3 text-xs tabular-nums">{row.conversations}</td><td className="px-3 py-3 text-xs tabular-nums">{row.automation_events}</td></tr>)}
              {usage.length === 0 && <tr><td colSpan={6} className="px-3 py-8 text-center text-sm text-[#91897d]">No usage data available.</td></tr>}
            </tbody>
          </table>
        </div>
      </section>

      )}
      {section === 'operations' && (
      <section id="operations" className="scroll-mt-8 border-t border-line pt-8">
        <p className="text-[10px] font-bold uppercase tracking-[.16em] text-[#806a43]">Reliability</p>
        <h2 className="mt-1 text-xl font-semibold tracking-tight text-[#201e19]">Automation operations</h2>
        <p className="mt-1 text-xs text-[#91897d]">Queue visibility for inbound automation events. Scheduler heartbeat and provider delivery reconciliation are not yet available.</p>
        {operations && <>
          <div className="mt-4 grid grid-cols-2 gap-4 border-y border-line py-4 sm:grid-cols-4">
            {[['Pending', operations.summary.pending], ['Failed', operations.summary.failed], ['Processed · 24h', operations.summary.processed_24h], ['Last processed', operations.summary.last_processed_at ? dateTime(operations.summary.last_processed_at) : '—']].map(([label, value]) => <div key={String(label)}><p className="text-[10px] text-[#91897d]">{label}</p><p className="mt-1 text-lg font-semibold tabular-nums text-[#201e19]">{value}</p></div>)}
          </div>
          <div className="mt-4"><h3 className="text-xs font-semibold text-[#201e19]">Queue by status</h3><div className="mt-2 flex flex-wrap gap-2">{operations.queue.map(item => <span key={item.processing_status} className="rounded-md border border-line px-3 py-2 text-xs text-[#625d53]">{item.processing_status}: <strong>{item.count}</strong></span>)}</div></div>
          <div className="mt-6"><h3 className="text-xs font-semibold text-[#201e19]">Recent failed events</h3><div className="mt-2 divide-y divide-line border-y border-line">{operations.failures.length === 0 && <p className="py-5 text-sm text-[#91897d]">No failed automation events.</p>}{operations.failures.map(failure => <div key={failure.id} className="flex flex-wrap items-start justify-between gap-3 py-3"><div className="min-w-0"><p className="text-xs font-semibold text-[#201e19]">{failure.workspace_name || 'Unknown workspace'} · {failure.channel} · {failure.event_type}</p><p className="mt-1 break-words text-[11px] text-[#a33a31]">{failure.last_error || 'No error detail recorded'} · attempts {failure.attempt_count}</p><p className="mt-1 text-[10px] text-[#91897d]">{dateTime(failure.created_at)}</p></div><button type="button" disabled={busy} onClick={() => void retryFailedEvent(failure.id, failure.workspace_name)} className="rounded-md border border-line-strong px-3 py-1.5 text-[11px] font-semibold text-[#625d53] disabled:opacity-50">Requeue</button></div>)}</div></div>
        </>}
        {!operations && <p className="mt-4 text-sm text-[#91897d]">Operations data is unavailable.</p>}
      </section>

      )}
      {section === 'payments' && (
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

      )}
      {section === 'audit' && (
      <section id="audit" className="scroll-mt-8 border-t border-line pt-8">
        <p className="text-[10px] font-bold uppercase tracking-[.16em] text-[#806a43]">Accountability</p>
        <h2 className="mt-1 text-xl font-semibold tracking-tight text-[#201e19]">Platform audit trail</h2>
        <div className="mt-4 divide-y divide-line border-y border-line">
          {events.length === 0 && <p className="py-6 text-sm text-[#91897d]">No platform events recorded yet.</p>}
          {events.map((event, index) => <div key={event.id || index} className="flex flex-wrap items-center justify-between gap-2 py-3"><div><p className="text-xs font-semibold text-[#201e19]">{event.action} <span className="font-normal text-[#625d53]">· {event.target_type}</span></p><p className="mt-1 text-[11px] text-[#91897d]">{event.actor_email || 'System'}</p></div><time className="text-[11px] text-[#91897d]">{dateTime(event.created_at)}</time></div>)}
        </div>
      </section>

      )}
      {section === 'settings' && (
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

      )}
      {section === 'integrations' && (
      <div id="integrations" className="scroll-mt-8 border-t border-line pt-8">
        <p className="text-[10px] font-bold uppercase tracking-[.16em] text-[#806a43]">Platform connections</p>
        <h2 className="mt-1 text-xl font-semibold tracking-tight text-[#201e19]">Global integrations</h2>
        <p className="mt-1 text-xs text-[#91897d]">Provider app credentials and platform services. These are never editable from customer workspaces.</p>
        <IntegrationSettings />
      </div>
      )}
    </div>
  )
}
