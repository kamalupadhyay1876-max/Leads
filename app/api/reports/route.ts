import { getSession } from '@/lib/auth'
import { q } from '@/lib/db'
import { fail, json } from '@/lib/http'

export const dynamic = 'force-dynamic'

/**
 * The four numbers that change a decision this week:
 * conversion by stage, win rate by source, median days to close, and how many leads have gone quiet.
 */
export async function GET() {
  const session = await getSession()
  if (!session) return fail(401, 'unauthorised', 'Sign in.')
  const ws = session.workspaceId

  const byStage = await q<{ stage: string; n: string; value: string }>(
    `select stage, count(*)::text as n, coalesce(sum(value),0)::text as value from leads where workspace_id = $1 group by stage`,
    [ws],
  )
  const bySource = await q<{ source: string; total: string; won: string; lost: string; value: string; won_value: string }>(
    `select source,
            count(*)::text as total,
            count(*) filter (where stage = 'won')::text as won,
            count(*) filter (where stage = 'lost')::text as lost,
            coalesce(sum(value),0)::text as value,
            coalesce(sum(value) filter (where stage = 'won'),0)::text as won_value
       from leads where workspace_id = $1 group by source order by count(*) desc`,
    [ws],
  )
  const cycle = await q<{ median_days: string | null; avg_days: string | null }>(
    `select
       percentile_cont(0.5) within group (order by extract(epoch from (updated_at - created_at))/86400)::text as median_days,
       avg(extract(epoch from (updated_at - created_at))/86400)::text as avg_days
     from leads where workspace_id = $1 and stage in ('won','lost')`,
    [ws],
  )
  const speed = await q<{ median_hours: string | null; within_hour: string; contacted: string }>(
    `select
       percentile_cont(0.5) within group (order by extract(epoch from (first_contact_at - created_at))/3600)::text as median_hours,
       count(*) filter (where first_contact_at is not null and first_contact_at - created_at <= interval '1 hour')::text as within_hour,
       count(*) filter (where first_contact_at is not null)::text as contacted
     from leads where workspace_id = $1`,
    [ws],
  )
  const idle = await q<{ id: string; name: string; stage: string; value: number; days: string }>(
    `select id, name, stage, value, round(extract(epoch from (now() - updated_at))/86400)::text as days
       from leads where workspace_id = $1 and stage in ('new','contacted','qualified')
        and updated_at < now() - interval '7 days'
      order by updated_at asc limit 20`,
    [ws],
  )
  const lostReasons = await q<{ lost_reason: string; n: string }>(
    `select nullif(lost_reason,'') as lost_reason, count(*)::text as n from leads
      where workspace_id = $1 and stage = 'lost' group by 1 order by count(*) desc limit 8`,
    [ws],
  )

  const stageMap = Object.fromEntries(byStage.map((row) => [row.stage, { count: Number(row.n), value: Number(row.value) }]))
  const total = byStage.reduce((sum, row) => sum + Number(row.n), 0)
  const won = stageMap.won?.count ?? 0
  const lost = stageMap.lost?.count ?? 0
  const closed = won + lost
  const openValue = ['new', 'contacted', 'qualified'].reduce((sum, stage) => sum + (stageMap[stage]?.value ?? 0), 0)

  return json({
    totals: {
      leads: total,
      open: (stageMap.new?.count ?? 0) + (stageMap.contacted?.count ?? 0) + (stageMap.qualified?.count ?? 0),
      won,
      lost,
      winRate: closed > 0 ? Math.round((won / closed) * 100) : null,
      openValue,
      avgWonValue: won > 0 ? Math.round((stageMap.won?.value ?? 0) / won) : 0,
    },
    byStage: ['new', 'contacted', 'qualified', 'won', 'lost'].map((stage) => ({
      stage,
      count: stageMap[stage]?.count ?? 0,
      value: stageMap[stage]?.value ?? 0,
      share: total > 0 ? Math.round(((stageMap[stage]?.count ?? 0) / total) * 100) : 0,
    })),
    bySource: bySource.map((row) => {
      const closedHere = Number(row.won) + Number(row.lost)
      return {
        source: row.source,
        total: Number(row.total),
        won: Number(row.won),
        lost: Number(row.lost),
        value: Number(row.value),
        wonValue: Number(row.won_value),
        winRate: closedHere > 0 ? Math.round((Number(row.won) / closedHere) * 100) : null,
      }
    }),
    cycle: {
      medianDays: cycle[0]?.median_days ? Math.round(Number(cycle[0].median_days)) : null,
      avgDays: cycle[0]?.avg_days ? Math.round(Number(cycle[0].avg_days)) : null,
    },
    speed: {
      medianHours: speed[0]?.median_hours ? Math.round(Number(speed[0].median_hours)) : null,
      withinHour: Number(speed[0]?.within_hour ?? 0),
      contacted: Number(speed[0]?.contacted ?? 0),
    },
    idle: idle.map((row) => ({ ...row, value: Number(row.value), days: Number(row.days) })),
    lostReasons: lostReasons.map((row) => ({ reason: row.lost_reason ?? 'not recorded', count: Number(row.n) })),
  })
}
