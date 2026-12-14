import { audit } from '@/lib/audit'
import { getSession } from '@/lib/auth'
import { one, q } from '@/lib/db'
import { clientIp, fail, guard, json, readJsonObject } from '@/lib/http'
import { leadQuota } from '@/lib/limits'

export const dynamic = 'force-dynamic'

const splitRow = (line: string): string[] => {
  const cells: string[] = []
  let current = ''
  let quoted = false
  for (let index = 0; index < line.length; index += 1) {
    const char = line[index]
    if (char === '"') {
      if (quoted && line[index + 1] === '"') { current += '"'; index += 1 } else quoted = !quoted
    } else if (char === ',' && !quoted) { cells.push(current); current = '' } else current += char
  }
  cells.push(current)
  return cells.map((cell) => cell.trim())
}

export async function POST(req: Request) {
  const blocked = guard(req)
  if (blocked) return blocked
  const session = await getSession()
  if (!session) return fail(401, 'unauthorised', 'Sign in.')

  const parsedBody = await readJsonObject(req, 450 * 1024)
  if (!parsedBody.ok) return parsedBody.response
  const body = parsedBody.data as { csv?: string; connectorId?: string }
  const csv = body?.csv?.trim()
  if (!csv) return fail(422, 'empty', 'Paste a CSV first.')
  if (csv.length > 400_000) return fail(413, 'too_large', 'Keep it under 400 KB per import.')

  const lines = csv.split(/\r?\n/).filter((line) => line.trim())
  if (lines.length < 2) return fail(422, 'no_rows', 'The CSV needs a header row and at least one lead.')

  const header = splitRow(lines[0]).map((cell) => cell.toLowerCase())
  const find = (names: string[]) => header.findIndex((cell) => names.includes(cell))
  const cols = {
    name: find(['name', 'full name', 'fullname', 'customer', 'lead']),
    phone: find(['phone', 'mobile', 'contact', 'phone number']),
    email: find(['email', 'e-mail', 'email address']),
    company: find(['company', 'organisation', 'organization', 'business']),
    value: find(['value', 'budget', 'amount', 'deal value']),
    notes: find(['notes', 'note', 'message', 'comment']),
    source: find(['source', 'channel']),
  }
  if (cols.name < 0 && cols.phone < 0 && cols.email < 0) {
    return fail(422, 'no_columns', 'Add a name, phone or email column so rows can be matched.')
  }

  let connectorId = typeof body.connectorId === 'string' ? body.connectorId : null
  if (connectorId) {
    const ownedConnector = await one<{ id: string }>(
      `select id from connectors where id = $1 and workspace_id = $2`,
      [connectorId, session.workspaceId],
    )
    if (!ownedConnector) return fail(404, 'connector_not_found', 'That connector is not part of this workspace.')
  } else {
    const created = await one<{ id: string }>(
      `insert into connectors (workspace_id, kind, label) values ($1,'csv','CSV import') returning id`,
      [session.workspaceId],
    )
    connectorId = created?.id ?? null
  }

  // stop at the plan limit rather than importing everything and worrying later
  const quota = await leadQuota(session.workspaceId)
  if (!quota.ok) {
    return fail(402, 'plan_limit', `This workspace has used all ${quota.limit} leads on the ${quota.plan.name} plan this month. Upgrade in Billing and the import will run.`)
  }

  let imported = 0
  let skipped = 0
  const room = quota.remaining
  for (const line of lines.slice(1, Math.min(5001, room + 1))) {
    const cells = splitRow(line)
    const name = cols.name >= 0 ? cells[cols.name] ?? '' : ''
    const phone = cols.phone >= 0 ? cells[cols.phone] ?? '' : ''
    const email = cols.email >= 0 ? cells[cols.email] ?? '' : ''
    if (!name && !phone && !email) { skipped += 1; continue }
    const value = cols.value >= 0 ? Number(String(cells[cols.value] ?? '').replace(/[^\d.]/g, '')) : 0
    const row = await one<{ id: string }>(
      `insert into leads (workspace_id, connector_id, source, name, phone, email, company, value, notes)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9) returning id`,
      [
        session.workspaceId, connectorId,
        (cols.source >= 0 ? cells[cols.source] : '') || 'csv',
        name || phone || email, phone.slice(0, 24), email.slice(0, 160),
        cols.company >= 0 ? (cells[cols.company] ?? '').slice(0, 120) : '',
        Number.isFinite(value) && value > 0 ? Math.min(Math.round(value), 1_000_000_000) : 0,
        cols.notes >= 0 ? (cells[cols.notes] ?? '').slice(0, 2000) : '',
      ],
    )
    if (row) imported += 1; else skipped += 1
  }

  await audit({ workspaceId: session.workspaceId, actor: session.email, action: 'lead.created', ip: clientIp(req), detail: { imported, skipped, via: 'csv' } })
  return json({ imported, skipped, connectorId })
}
