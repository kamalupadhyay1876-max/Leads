import { audit } from '@/lib/audit'
import { getSession } from '@/lib/auth'
import { q } from '@/lib/db'
import { clientIp, fail, json } from '@/lib/http'
import { leadStage } from '@/lib/validate'
import { z } from 'zod'

export const dynamic = 'force-dynamic'

const query = z.object({ stage: z.enum(leadStage).optional(), source: z.string().max(40).optional() })

/** Export exactly what the inbox is showing, as a CSV the client can open in Excel. */
const cell = (value: unknown) => {
  const raw = value === null || value === undefined ? '' : String(value)
  // Excel/Sheets interpret cells beginning with formula characters as executable formulas.
  const text = /^[\\u0000-\\u0020]*[=+\\-@]/.test(raw) ? `'${raw}` : raw
  return /[",\\n\\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
}

export async function GET(req: Request) {
  const session = await getSession()
  if (!session) return fail(401, 'unauthorised', 'Sign in.')

  const parsed = query.safeParse(Object.fromEntries(new URL(req.url).searchParams))
  if (!parsed.success) return fail(422, 'bad_query', 'Check the filters.')

  const filters = ['workspace_id = $1']
  const values: unknown[] = [session.workspaceId]
  if (parsed.data.stage) { values.push(parsed.data.stage); filters.push(`stage = $${values.length}`) }
  if (parsed.data.source) { values.push(parsed.data.source); filters.push(`source = $${values.length}`) }

  const rows = await q<Record<string, unknown>>(
    `select created_at, name, phone, email, company, value, stage, source, notes
       from leads where ${filters.join(' and ')} order by created_at desc limit 5000`,
    values,
  )

  const header = ['created_at', 'name', 'phone', 'email', 'company', 'value', 'stage', 'source', 'notes']
  const body = [header.join(','), ...rows.map((row) => header.map((key) => cell(row[key])).join(','))].join('\n')

  await audit({ workspaceId: session.workspaceId, actor: session.email, action: 'lead.updated', ip: clientIp(req), detail: { export: rows.length } })

  return new Response(body, {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="leads-${new Date().toISOString().slice(0, 10)}.csv"`,
      'Cache-Control': 'no-store',
    },
  })
}
