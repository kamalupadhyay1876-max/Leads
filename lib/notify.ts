import { q } from './db'

/**
 * The in-app feed. Everything a person needs to act on lands here, so a business owner does not have
 * to keep Slack, email and WhatsApp open to know what happened.
 */
export async function notify(workspaceId: string, input: { title: string; body?: string; href?: string; kind?: 'info' | 'lead' | 'money' | 'warning' }) {
  await q(
    `insert into notifications (workspace_id, kind, title, body, href) values ($1,$2,$3,$4,$5)`,
    [workspaceId, input.kind ?? 'info', input.title.slice(0, 160), (input.body ?? '').slice(0, 600), input.href ?? null],
  )
}
