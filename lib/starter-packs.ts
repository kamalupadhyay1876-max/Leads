/**
 * A starter pack per trade. Pick one and the app already knows which bot to set up, which
 * automations matter, and which credentials to ask for — so setup is four screens, not a project.
 */
export type StarterPack = {
  id: string
  name: string
  examples: string
  botTemplate: string
  blueprints: string[]
  credentials: string[]
  note: string
}

export const STARTER_PACKS: StarterPack[] = [
  {
    id: 'clinic', name: 'Clinic, dentist, physio', examples: 'Appointments, follow-ups, no-shows',
    botTemplate: 'clinic',
    blueprints: ['speed-to-lead', 'idle-nudge', 'qualified-next-steps', 'ai-summary'],
    credentials: ['META_APP_ID', 'META_APP_SECRET', 'WHATSAPP_VERIFY_TOKEN', 'META_ACCESS_TOKEN', 'WHATSAPP_PHONE_NUMBER_ID'],
    note: 'The bot never advises on medicine or a diagnosis. Anything clinical goes to the doctor.',
  },
  {
    id: 'salon', name: 'Salon, spa, studio', examples: 'Bookings, rebookings, no-shows',
    botTemplate: 'salon',
    blueprints: ['speed-to-lead', 'idle-nudge', 'won-review', 'telegram-alert'],
    credentials: ['META_APP_ID', 'META_APP_SECRET', 'WHATSAPP_VERIFY_TOKEN', 'META_ACCESS_TOKEN', 'WHATSAPP_PHONE_NUMBER_ID'],
    note: 'Never quotes a price that depends on hair length or skin. Books a consultation instead.',
  },
  {
    id: 'realestate', name: 'Property, interiors', examples: 'Site visits, budgets, follow-ups',
    botTemplate: 'realestate',
    blueprints: ['high-value-alert', 'speed-to-lead', 'idle-call', 'qualified-next-steps', 'ai-followup'],
    credentials: ['META_APP_ID', 'META_APP_SECRET', 'WHATSAPP_VERIFY_TOKEN', 'META_ACCESS_TOKEN', 'WHATSAPP_PHONE_NUMBER_ID', 'EXOTEL_SID', 'EXOTEL_TOKEN', 'EXOTEL_CALLER_ID', 'EXOTEL_FLOW_URL'],
    note: 'Never confirms a price or a possession date. Only the agent does that.',
  },
  {
    id: 'coaching', name: 'Coaching, tuition, courses', examples: 'Admissions, batches, demos',
    botTemplate: 'coaching',
    blueprints: ['speed-to-lead', 'welcome-email', 'idle-nudge', 'won-payment'],
    credentials: ['META_APP_ID', 'META_APP_SECRET', 'WHATSAPP_VERIFY_TOKEN', 'META_ACCESS_TOKEN', 'WHATSAPP_PHONE_NUMBER_ID', 'RAZORPAY_KEY_ID', 'RAZORPAY_KEY_SECRET'],
    note: 'Never promises a rank, a score or a seat before the counsellor confirms.',
  },
  {
    id: 'food', name: 'Restaurant, cafe, bakery', examples: 'Tables, takeaway, parties',
    botTemplate: 'restaurant',
    blueprints: ['speed-to-lead', 'telegram-alert', 'message-callback', 'qualified-next-steps'],
    credentials: ['META_APP_ID', 'META_APP_SECRET', 'WHATSAPP_VERIFY_TOKEN', 'META_ACCESS_TOKEN', 'WHATSAPP_PHONE_NUMBER_ID'],
    note: 'Never takes a payment or confirms a large party without a deposit from a human.',
  },
  {
    id: 'fitness', name: 'Gym, yoga, fitness', examples: 'Trials, memberships, renewals',
    botTemplate: 'gym',
    blueprints: ['speed-to-lead', 'idle-nudge', 'won-payment', 'won-review'],
    credentials: ['META_APP_ID', 'META_APP_SECRET', 'WHATSAPP_VERIFY_TOKEN', 'META_ACCESS_TOKEN', 'WHATSAPP_PHONE_NUMBER_ID', 'RAZORPAY_KEY_ID', 'RAZORPAY_KEY_SECRET'],
    note: 'Never gives injury or diet advice. Books an assessment with a trainer.',
  },
  {
    id: 'services', name: 'Home services, repairs, laundry', examples: 'Jobs, quotes, callbacks',
    botTemplate: 'services',
    blueprints: ['speed-to-lead', 'message-callback', 'idle-nudge', 'crm-push'],
    credentials: ['META_APP_ID', 'META_APP_SECRET', 'WHATSAPP_VERIFY_TOKEN', 'META_ACCESS_TOKEN', 'WHATSAPP_PHONE_NUMBER_ID'],
    note: 'Never quotes a final price without seeing the job. Gives a range and books a visit.',
  },
  {
    id: 'retail', name: 'Shop, boutique, D2C', examples: 'Orders, sizes, delivery',
    botTemplate: 'ecommerce',
    blueprints: ['speed-to-lead', 'high-value-alert', 'won-payment', 'won-review', 'telegram-alert'],
    credentials: ['META_APP_ID', 'META_APP_SECRET', 'WHATSAPP_VERIFY_TOKEN', 'META_ACCESS_TOKEN', 'WHATSAPP_PHONE_NUMBER_ID', 'RAZORPAY_KEY_ID', 'RAZORPAY_KEY_SECRET'],
    note: 'Never confirms stock or a delivery date without checking the shop system.',
  },
  {
    id: 'events', name: 'Photographer, events, travel', examples: 'Dates, quotes, availability',
    botTemplate: 'photographer',
    blueprints: ['speed-to-lead', 'high-value-alert', 'idle-call', 'qualified-next-steps', 'won-payment'],
    credentials: ['META_APP_ID', 'META_APP_SECRET', 'WHATSAPP_VERIFY_TOKEN', 'META_ACCESS_TOKEN', 'WHATSAPP_PHONE_NUMBER_ID'],
    note: 'Never promises a date is free until the studio checks the calendar.',
  },
  {
    id: 'professional', name: 'CA, lawyer, insurance, advisor', examples: 'Consultations, documents, deadlines',
    botTemplate: 'ca',
    blueprints: ['speed-to-lead', 'welcome-email', 'idle-nudge', 'ai-summary', 'qualified-next-steps'],
    credentials: ['META_APP_ID', 'META_APP_SECRET', 'WHATSAPP_VERIFY_TOKEN', 'META_ACCESS_TOKEN', 'WHATSAPP_PHONE_NUMBER_ID'],
    note: 'Never gives tax or legal advice, or an opinion on the merits. Books a call.',
  },
]

export const packFor = (id: string) => STARTER_PACKS.find((pack) => pack.id === id)
