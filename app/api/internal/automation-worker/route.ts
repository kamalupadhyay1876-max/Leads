import { timingSafeEqualStr } from '@/lib/crypto'
import { fail, json } from '@/lib/http'
import { processAutomationBatch } from '@/lib/automation-runtime'

export const dynamic = 'force-dynamic'

export async function POST(req: Request) {
  const expected = process.env.AUTOMATION_WORKER_TOKEN || ''
  const supplied = req.headers.get('authorization')?.replace(/^Bearer\s+/i, '') || ''
  if (!expected || !supplied || !timingSafeEqualStr(expected, supplied)) {
    return fail(401, 'worker_unauthorised', 'Automation worker authorization failed.')
  }
  const result = await processAutomationBatch(15)
  return json({ ok: true, ...result })
}
