/**
 * What a workspace actually gets, in the customer's words rather than the product's.
 * One list, so the marketing page and the bot panel cannot drift apart.
 */
export type Service = { id: string; name: string; blurb: string; included: string[] }

export const SERVICES: Service[] = [
  {
    id: 'inbox', name: 'One inbox for every source',
    blurb: 'Webhook, CSV, manual entry, Google Sheets, Meta lead ads and WhatsApp all land in the same list.',
    included: ['Duplicate detection on email and phone', 'Stage and owner per lead', 'Notes that save as you type', 'CSV export'],
  },
  {
    id: 'pipeline', name: 'A pipeline that refuses to guess',
    blurb: 'One column per stage. A lead can only move forward, and marking one lost requires a reason.',
    included: ['Kanban with keyboard moves', 'Loss reasons kept for the report', 'Deal value per lead', 'Live updates across the team'],
  },
  {
    id: 'reports', name: 'Four numbers that change a decision',
    blurb: 'Where leads stop, which source pays, how long a close takes, and who has gone quiet.',
    included: ['Conversion by stage', 'Win rate by source', 'Median days to close', 'Speed to first reply'],
  },
  {
    id: 'bot', name: 'A bot that answers in seconds',
    blurb: 'Pick the template closest to your trade. It greets, asks the qualifying questions, and writes every reply into your inbox as a lead.',
    included: ['26 ready-made templates', 'Your own Meta credentials, encrypted', 'Webhook subscribed automatically', 'A handoff rule the bot never breaks'],
  },
  {
    id: 'team', name: 'Team without sharing a password',
    blurb: 'Invite by email, one role each, revocable in a click. Every action is in the audit log.',
    included: ['Owner, admin and member roles', 'Single-use invite links', 'Sign out everywhere', 'Per-session revoke'],
  },
  {
    id: 'security', name: 'Security that is on by default',
    blurb: 'Nothing here is an add-on: passwords are scrypt, sessions are hashed tokens, and credentials are sealed per workspace.',
    included: ['Two-factor with recovery codes', 'AES-256-GCM for provider secrets', 'CSP with a per-request nonce', 'Plan limits enforced at intake'],
  },
  {
    id: 'billing', name: 'Pay by UPI, no card needed',
    blurb: 'Scan, paste the reference, and the plan switches on once the payment is checked.',
    included: ['UPI QR with the amount filled in', 'Twelve-digit reference check', 'Approval by the platform admin', 'Instant limit increase'],
  },
]
