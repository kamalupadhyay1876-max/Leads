import { cookies } from 'next/headers'
import { z } from 'zod'
import { cookieOptions, createSession } from '@/lib/auth'
import { hashPassword, timingSafeEqualStr } from '@/lib/crypto'
import { one, tx } from '@/lib/db'
import { clientIp, fail, guard, json } from '@/lib/http'
import { limit } from '@/lib/ratelimit'

export const dynamic = 'force-dynamic'
const PLATFORM_BOOTSTRAP_LOCK = 73190422
const schema = z.object({
  name: z.string().trim().min(2).max(80),
  email: z.string().trim().email().max(254),
  password: z.string().min(12).max(128),
  bootstrapCode: z.string().min(1).max(256),
})

export async function GET() {
  const row = await one<{ count: number | string }>('select count(*)::int as count from platform_admins')
  return json({ available: Number(row?.count ?? 0) === 0 })
}

export async function POST(req: Request) {
  const blocked = guard(req)
  if (blocked) return blocked
  const ip = clientIp(req)
  const gate = await limit(`platform-bootstrap:${ip}`, 5, 60 * 60 * 1000)
  if (!gate.ok) return fail(429, 'rate_limited', 'Too many setup attempts. Try again later.')

  const raw = await req.json().catch(() => null)
  const parsed = schema.safeParse(raw)
  if (!parsed.success) return fail(422, 'invalid_setup', 'Enter a valid name, email, password (12+ characters) and setup code.')
  const data = parsed.data
  const secret = process.env.BOOTSTRAP_TOKEN ?? ''
  if (secret.length < 32) return fail(503, 'bootstrap_unavailable', 'Set a 32+ character BOOTSTRAP_TOKEN in Railway Variables before platform setup.')
  if (!timingSafeEqualStr(data.bootstrapCode, secret)) return fail(403, 'invalid_bootstrap', 'The one-time platform setup code is incorrect.')

  const passwordHash = await hashPassword(data.password)
  const result = await tx(async client => {
    await client.query('select pg_advisory_xact_lock($1)', [PLATFORM_BOOTSTRAP_LOCK])
    const count = await client.query('select count(*)::int as count from platform_admins')
    if (Number((count.rows[0] as { count: number | string }).count) > 0) return { closed: true as const }
    const exists = await client.query('select id from users where lower(email)=lower($1) limit 1', [data.email])
    if (exists.rows.length) return { emailExists: true as const }
    const user = (await client.query(
      'insert into users(email,password_hash,name) values($1,$2,$3) returning id',
      [data.email.toLowerCase(), passwordHash, data.name],
    )).rows[0] as { id: string }
    await client.query("insert into platform_admins(user_id,role) values($1,'super_admin')", [user.id])
    await client.query(
      "insert into platform_audit_log(actor_user_id,action,target_type,target_id,detail) values($1,'platform.bootstrap_created','platform_admin',$1::text,$2)",
      [user.id, JSON.stringify({ email: data.email.toLowerCase(), ip })],
    )
    return { userId: user.id }
  })

  if ('closed' in result) return fail(409, 'bootstrap_closed', 'The first Super Admin has already been created. Platform setup is permanently closed.')
  if ('emailExists' in result) return fail(409, 'email_exists', 'This email already has a LEads account. Sign in and use the one-time existing-account claim flow instead.')

  const session = await createSession(result.userId, { ip, userAgent: req.headers.get('user-agent') ?? '' })
  const jar = await cookies()
  jar.set({ ...cookieOptions(session.expires), value: session.token })
  return json({ ok: true, redirectTo: '/platform' }, { status: 201 })
}
