import { z } from 'zod'

export const email = z.string().trim().toLowerCase().email('That email looks incomplete').max(160)
export const password = z.string().min(10, 'At least 10 characters').max(200)
export const slug = z.string().trim().toLowerCase().regex(/^[a-z0-9-]{3,40}$/, 'Lowercase letters, numbers and dashes')

export const signupSchema = z.object({
  action: z.literal('signup'),
  name: z.string().trim().min(1, 'Your name').max(80),
  email,
  password,
  workspace: z.string().trim().min(1, 'Workspace name').max(80),
  slug,
  acceptedTerms: z.literal(true, { errorMap: () => ({ message: 'Please accept the Terms of Service and Privacy Policy.' }) }),
})

export const loginSchema = z.object({
  action: z.literal('login'),
  email,
  password: z.string().min(1).max(200),
  // only present when the account has a second factor
  code: z.string().trim().max(10).optional(),
  recoveryCode: z.string().trim().max(20).optional(),
})
export const logoutSchema = z.object({ action: z.literal('logout') })
export const authSchema = z.discriminatedUnion('action', [signupSchema, loginSchema, logoutSchema])

export const connectorKinds = ['webhook', 'csv', 'manual', 'google_sheets', 'meta_lead_ads', 'whatsapp'] as const

export const createConnectorSchema = z.object({
  kind: z.enum(connectorKinds),
  label: z.string().trim().min(1, 'Give it a name').max(60),
})

export const leadStage = ['new', 'contacted', 'qualified', 'won', 'lost'] as const

export const leadSchema = z.object({
  name: z.string().trim().min(1, 'A name').max(120),
  phone: z.string().trim().max(24).optional().default(''),
  email: z.string().trim().max(160).optional().default(''),
  company: z.string().trim().max(120).optional().default(''),
  value: z.coerce.number().int().min(0).max(1_000_000_000).optional().default(0),
  notes: z.string().trim().max(2000).optional().default(''),
  stage: z.enum(leadStage).optional().default('new'),
  source: z.string().trim().max(40).optional().default('manual'),
  externalId: z.string().trim().max(120).optional(),
})

export const leadPatchSchema = z.object({
  id: z.string().uuid(),
  stage: z.enum(leadStage).optional(),
  notes: z.string().trim().max(2000).optional(),
  value: z.coerce.number().int().min(0).max(1_000_000_000).optional(),
  /** A lost lead without a reason is a guess, so the API requires one. */
  lostReason: z.string().trim().max(200).optional(),
  assignedTo: z.string().uuid().nullable().optional(),
}).refine((value) => value.stage !== 'lost' || Boolean(value.lostReason && value.lostReason.length >= 3), {
  message: 'Say why it was lost',
  path: ['lostReason'],
})

export const inviteSchema = z.object({
  email,
  role: z.enum(['admin', 'member']),
})

export const teamRoleSchema = z.object({
  userId: z.string().uuid(),
  role: z.enum(['owner', 'admin', 'member']),
})

export const joinSchema = z.object({ token: z.string().trim().min(10).max(200) })

/** The inbound webhook accepts loose shapes; we map what we can and keep the rest in payload. */
export const hookSchema = z.record(z.string(), z.unknown())

export const setupSchema = z.object({
  packId: z.string().trim().min(1).max(80).optional(),
  credentials: z.record(z.string(), z.string().max(8192)).optional(),
  channels: z.array(z.string().max(40)).max(20).optional(),
  botChannel: z.enum(['instagram', 'whatsapp']).optional(),
})
