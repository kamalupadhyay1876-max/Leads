'use client'

import { useCallback, useEffect, useState } from 'react'
import { PageHead } from './app-shell'

type Member = { id: string; name: string; email: string; role: string; created_at: string; last_login_at: string | null }
type Invite = { id: string; email: string; role: string; created_at: string; expires_at: string }
const roleLabel = (role: string) => role === 'owner' ? 'Workspace owner' : role === 'admin' ? 'Workspace admin' : 'Member'

export function Team() {
  const [members, setMembers] = useState<Member[]>([])
  const [invites, setInvites] = useState<Invite[]>([])
  const [you, setYou] = useState('')
  const [canManage, setCanManage] = useState(false)
  const [canInvite, setCanInvite] = useState(false)
  const [canInviteAdmin, setCanInviteAdmin] = useState(false)
  const [email, setEmail] = useState('')
  const [role, setRole] = useState('member')
  const [link, setLink] = useState('')
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    const response = await fetch('/api/team')
    if (response.status === 401) { window.location.href = '/login'; return }
    const data = await response.json().catch(() => null)
    if (!data) return
    setMembers(data.members ?? []); setInvites(data.invites ?? []); setYou(data.you ?? ''); setCanManage(Boolean(data.canManage)); setCanInvite(Boolean(data.canInvite)); setCanInviteAdmin(Boolean(data.canInviteAdmin))
  }, [])

  useEffect(() => { load() }, [load])

  const invite = async (event: React.FormEvent) => {
    event.preventDefault()
    setBusy(true); setNotice(''); setLink('')
    const response = await fetch('/api/team', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, role }) })
    const data = await response.json().catch(() => null)
    setBusy(false)
    if (!response.ok) { setNotice(data?.error?.message ?? 'Could not invite.'); return }
    setLink(`${window.location.origin}${data.link}`)
    setEmail('')
    load()
  }

  const changeRole = async (userId: string, nextRole: string) => {
    const response = await fetch('/api/team', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ userId, role: nextRole }) })
    if (!response.ok) { const data = await response.json().catch(() => null); setNotice(data?.error?.message ?? 'Could not change the role.'); return }
    load()
  }

  const removeMember = async (userId: string) => {
    await fetch(`/api/team?userId=${userId}`, { method: 'DELETE' })
    load()
  }

  const removeInvite = async (inviteId: string) => {
    await fetch(`/api/team?inviteId=${inviteId}`, { method: 'DELETE' })
    load()
  }

  return (
    <div>
      <PageHead title="Team" blurb="The workspace owner controls roles and billing. Workspace admins manage day-to-day operations and invite members. Members work the inbox and pipeline." />
      {notice && <p className="mt-4 rounded-xl bg-accentSoft px-4 py-3 text-[13px] text-ink2">{notice}</p>}

      <section className="mt-6">
        <h2 className="text-[13px] uppercase tracking-wide text-ink3">Members</h2>
        <ul className="mt-3 divide-y divide-line2">
          {members.map((member) => (
            <li key={member.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
              <div className="min-w-0">
                <p className="text-[14px] text-ink">{member.name}{member.id === you ? ' (you)' : ''}</p>
                <p className="text-[12px] text-ink3">{member.email}{member.last_login_at ? ` · last seen ${new Date(member.last_login_at).toLocaleDateString('en-IN')}` : ''}</p>
              </div>
              {canManage && member.id !== you ? (
                <div className="flex items-center gap-3">
                  <select value={member.role} onChange={(event) => changeRole(member.id, event.target.value)} className="rounded-lg border border-line bg-surface px-2 py-1 text-[13px] capitalize">
                    {['admin', 'member'].map((option) => <option key={option} value={option}>{roleLabel(option)}</option>)}
                  </select>
                  <button type="button" onClick={() => removeMember(member.id)} className="text-[13px] text-danger">Remove</button>
                </div>
              ) : (
                <span className="text-[13px] text-ink3">{roleLabel(member.role)}</span>
              )}
            </li>
          ))}
        </ul>
      </section>

      {canInvite && (
        <section className="mt-10 grid grid-cols-1 gap-8 lg:grid-cols-2">
          <div>
            <h2 className="text-[13px] uppercase tracking-wide text-ink3">Invite someone</h2>
            <form onSubmit={invite} className="mt-3 space-y-3">
              <input type="email" required value={email} onChange={(event) => setEmail(event.target.value)} placeholder="their@email.com" className="w-full rounded-xl border border-line bg-surface px-3 py-2 text-[14px] outline-none focus:border-accent" />
              {canInviteAdmin ? (
                <select value={role} onChange={(event) => setRole(event.target.value)} className="w-full rounded-xl border border-line bg-surface px-3 py-2 text-[14px] capitalize">
                  <option value="member">Member — works the inbox</option>
                  <option value="admin">Workspace admin — manages operations</option>
                </select>
              ) : (
                <p className="rounded-lg border border-line bg-paper px-3 py-2 text-[13px] text-ink2">Invite role: Member</p>
              )}
              <button type="submit" disabled={busy} className="rounded-xl bg-accent px-4 py-2 text-[14px] text-white disabled:opacity-50">Create invite link</button>
            </form>
            {link && (
              <div className="mt-3 rounded-xl bg-accentSoft px-3 py-2">
                <p className="text-[12px] text-ink2">Send this link to them. It works once and expires in seven days.</p>
                <p className="mt-1 break-all font-mono text-[12px] text-ink">{link}</p>
              </div>
            )}
            <p className="mt-2 text-[12px] text-ink3">An invitation email is sent to the address. You can also copy the one-time link.</p>
          </div>

          <div>
            <h2 className="text-[13px] uppercase tracking-wide text-ink3">Waiting to join</h2>
            {invites.length === 0 ? <p className="mt-2 text-[13px] text-ink2">No open invites.</p> : (
              <ul className="mt-3 divide-y divide-line2">
                {invites.map((invite) => (
                  <li key={invite.id} className="flex items-center justify-between gap-3 py-2.5">
                    <div>
                      <p className="text-[13px] text-ink">{invite.email}</p>
                      <p className="text-[12px] text-ink3">{roleLabel(invite.role)} · expires {new Date(invite.expires_at).toLocaleDateString('en-IN')}</p>
                    </div>
                    {canManage && <button type="button" onClick={() => removeInvite(invite.id)} className="text-[13px] text-danger">Cancel</button>}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>
      )}
    </div>
  )
}
