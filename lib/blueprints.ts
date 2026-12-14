/**
 * Ready-made automations. Install one and it works — the only thing left is credentials.
 *
 * Each blueprint names the credentials it needs, so the library can tell you "two things missing"
 * instead of leaving you to discover it from a failed run three days later.
 */
export type Blueprint = {
  id: string
  name: string
  category: 'Speed' | 'Follow-up' | 'Money' | 'Team' | 'AI'
  blurb: string
  needs: string[]
  /** true when the blueprint installs but needs one field filled before it can run */
  needsConfig?: boolean
  graph: {
    trigger: { kind: string; to?: string; days?: number }
    conditions: { field: string; op: string; value?: string | number }[]
    actions: Record<string, unknown>[]
  }
}

export const BLUEPRINTS: Blueprint[] = [
  {
    id: 'speed-to-lead', name: 'Reply in under a minute', category: 'Speed',
    blurb: 'Every new enquiry gets a WhatsApp immediately, and you get an email about it. The single highest-return automation in a lead business.',
    needs: ['META_ACCESS_TOKEN', 'WHATSAPP_PHONE_NUMBER_ID'],
    graph: {
      trigger: { kind: 'lead.created' }, conditions: [],
      actions: [
        { kind: 'whatsapp.send', template: 'Namaste {{name}}, thanks for writing in. I have your enquiry — when is a good time to talk today?' },
        { kind: 'notify.owner', message: 'New lead: {{name}} · {{phone}} · {{source}}' },
      ],
    },
  },
  {
    id: 'high-value-alert', name: 'Flag the big ones', category: 'Team',
    blurb: 'A lead worth more than fifty thousand goes straight to Slack and is assigned, so it is not queued behind small enquiries.',
    needs: ['SLACK_WEBHOOK_URL'],
    graph: {
      trigger: { kind: 'lead.created' }, conditions: [{ field: 'value', op: 'gt', value: 50000 }],
      actions: [
        { kind: 'slack.notify', message: 'High-value lead: {{name}} · ₹{{value}} · {{phone}}' },
        { kind: 'notify.owner', message: 'A lead worth {{value}} just came in from {{source}}.' },
      ],
    },
  },
  {
    id: 'welcome-email', name: 'Send the details by email', category: 'Speed',
    blurb: 'An email with what happens next, the moment someone enquires. Works without WhatsApp credentials.',
    needs: ['RESEND_API_KEY'],
    graph: {
      trigger: { kind: 'lead.created' }, conditions: [],
      actions: [{ kind: 'email.send', subject: 'We have your enquiry, {{name}}', body: 'Hello {{name}},\n\nThank you for writing in. Someone from the team will call you on {{phone}} within the working day.\n\nIf it is urgent, reply to this email and we will move it up.\n' }],
    },
  },
  {
    id: 'meta-instant', name: 'Meta lead ads, answered instantly', category: 'Speed',
    blurb: 'Only for leads that arrive from Meta, so a Facebook form fill gets a WhatsApp before they scroll on.',
    needs: ['META_ACCESS_TOKEN', 'WHATSAPP_PHONE_NUMBER_ID'],
    graph: {
      trigger: { kind: 'lead.created' }, conditions: [{ field: 'source', op: 'eq', value: 'facebook' }],
      actions: [{ kind: 'whatsapp.send', template: 'Hi {{name}}, you just filled our form — thanks. What are you looking for, exactly?' }],
    },
  },
  {
    id: 'idle-nudge', name: 'Nudge a quiet lead', category: 'Follow-up',
    blurb: 'Three days without a touch and they get a short, non-pushy message. Most replies come from this one.',
    needs: ['META_ACCESS_TOKEN', 'WHATSAPP_PHONE_NUMBER_ID'],
    graph: {
      trigger: { kind: 'lead.idle', days: 3 }, conditions: [{ field: 'stage', op: 'neq', value: 'won' }],
      actions: [{ kind: 'whatsapp.send', template: 'Hi {{name}}, just checking in — is there anything you need from us to decide?' }],
    },
  },
  {
    id: 'idle-call', name: 'Call after a week of silence', category: 'Follow-up',
    blurb: 'Seven quiet days and a human calls, with the script filled in per lead. Needs a calling provider.',
    needs: ['EXOTEL_SID', 'EXOTEL_TOKEN', 'EXOTEL_CALLER_ID', 'EXOTEL_FLOW_URL'],
    graph: {
      trigger: { kind: 'lead.idle', days: 7 }, conditions: [{ field: 'phone', op: 'exists' }],
      actions: [{ kind: 'call.place', script: 'Namaste {{name}}, this is a call from the team about your enquiry. Is now a good time?' }],
    },
  },
  {
    id: 'lost-winback', name: 'Win back a lost lead', category: 'Follow-up',
    blurb: 'When a lead is marked lost, ask one honest question about why. The answers are worth more than the lead.',
    needs: ['META_ACCESS_TOKEN', 'WHATSAPP_PHONE_NUMBER_ID'],
    graph: {
      trigger: { kind: 'lead.stage_changed', to: 'lost' }, conditions: [],
      actions: [{ kind: 'whatsapp.send', template: 'Hi {{name}}, we did not go ahead — could I ask what changed? One line is enough, and it helps us.' }],
    },
  },
  {
    id: 'won-payment', name: 'Send the payment link on a win', category: 'Money',
    blurb: 'Stage moves to won, a Razorpay link goes out with the amount already filled in. No chase, no screenshot of a QR.',
    needs: ['RAZORPAY_KEY_ID', 'RAZORPAY_KEY_SECRET'],
    graph: {
      trigger: { kind: 'lead.stage_changed', to: 'won' }, conditions: [{ field: 'value', op: 'gt', value: 0 }],
      actions: [{ kind: 'payment.link', amount: 0, note: 'Advance for {{name}}' }],
    },
  },
  {
    id: 'won-review', name: 'Ask for a review once it is done', category: 'Money',
    blurb: 'The day after a win, one email asking for a review. Sent once, never followed up with a second ask.',
    needs: ['RESEND_API_KEY'],
    graph: {
      trigger: { kind: 'lead.stage_changed', to: 'won' }, conditions: [],
      actions: [{ kind: 'email.send', subject: 'One minute, {{name}}?', body: 'Hello {{name}},\n\nGlad we could help. If you have a minute, a short review makes a real difference to a small business.\n\nThank you.\n' }],
    },
  },
  {
    id: 'telegram-alert', name: 'Every enquiry to Telegram', category: 'Team',
    blurb: 'A message in your team channel for each new lead, with the phone number ready to tap.',
    needs: ['TELEGRAM_BOT_TOKEN', 'TELEGRAM_CHAT_ID'],
    graph: {
      trigger: { kind: 'lead.created' }, conditions: [],
      actions: [{ kind: 'telegram.send', message: 'New lead: {{name}} · {{phone}} · {{source}} · ₹{{value}}' }],
    },
  },
  {
    id: 'ai-summary', name: 'Summarise the enquiry with AI', category: 'AI',
    blurb: 'Writes a two-line summary and the one question worth asking, into the lead notes. Runs once per new lead.',
    needs: ['OPENAI_API_KEY'],
    graph: {
      trigger: { kind: 'lead.created' }, conditions: [],
      actions: [{ kind: 'ai.complete', saveTo: 'notes', prompt: 'A lead just came in. Name: {{name}}. Source: {{source}}. Value: {{value}}. Write two short lines: what they likely want, and the one question to ask first. No emoji, no sales language.' }],
    },
  },
  {
    id: 'ai-followup', name: 'Draft the follow-up with AI', category: 'AI',
    blurb: 'For a quiet lead, an AI drafts a short follow-up into the notes so a person can send it in one tap.',
    needs: ['OPENAI_API_KEY'],
    graph: {
      trigger: { kind: 'lead.idle', days: 5 }, conditions: [],
      actions: [{ kind: 'ai.complete', saveTo: 'notes', prompt: 'Draft a three-line WhatsApp follow-up for {{name}}, who enquired about something worth {{value}} and has gone quiet. Plain language, no pressure, one clear question at the end.' }],
    },
  },
  {
    id: 'qualify-stage', name: 'Move real enquiries forward', category: 'Team',
    blurb: 'Anything above twenty thousand that names a phone number moves to qualified, so the pipeline reflects reality without anyone dragging cards.',
    needs: [],
    graph: {
      trigger: { kind: 'lead.created' }, conditions: [{ field: 'value', op: 'gt', value: 20000 }, { field: 'phone', op: 'exists' }],
      actions: [{ kind: 'lead.stage', stage: 'qualified' }],
    },
  },
  {
    id: 'crm-push', name: 'Push every lead to your CRM', category: 'Team',
    blurb: 'Posts the lead to any HTTPS endpoint — your own CRM, a Zapier catch hook, or a Google Apps Script. Set the URL after installing.',
    needs: [], needsConfig: true,
    graph: {
      trigger: { kind: 'lead.created' }, conditions: [],
      // no URL shipped: installing this creates a workflow that says so until you set one,
      // rather than posting your leads at a domain that belongs to nobody
      actions: [{ kind: 'webhook.call', url: '' }],
    },
  },
  {
    id: 'message-callback', name: 'A message becomes a callback', category: 'Speed',
    blurb: 'When someone messages the business number, a call is queued to them within the minute. Needs a calling provider.',
    needs: ['EXOTEL_SID', 'EXOTEL_TOKEN', 'EXOTEL_CALLER_ID', 'EXOTEL_FLOW_URL'],
    graph: {
      trigger: { kind: 'message.received' }, conditions: [{ field: 'phone', op: 'exists' }],
      actions: [{ kind: 'call.place', script: 'Namaste {{name}}, you messaged us a moment ago — calling you back as asked. Is now a good time?' }],
    },
  },
  {
    id: 'qualified-next-steps', name: 'Send next steps when qualified', category: 'Follow-up',
    blurb: 'The moment a lead is qualified, they get what happens next in writing. Cuts the "so what now?" calls.',
    needs: ['META_ACCESS_TOKEN', 'WHATSAPP_PHONE_NUMBER_ID'],
    graph: {
      trigger: { kind: 'lead.stage_changed', to: 'qualified' }, conditions: [],
      actions: [{ kind: 'whatsapp.send', template: 'Good news {{name}} — we can help. Next: we confirm a time, then send a written quote. Anything you want included before I do?' }],
    },
  },

  // AI-assisted sales operations. These are single-pass, auditable AI steps, not autonomous agents.
  {
    id: 'ai-intent-brief', name: 'AI: Understand the enquiry', category: 'AI',
    blurb: 'Summarises the customer intent, urgency and missing information into the lead notes.',
    needs: ['OPENAI_API_KEY'],
    graph: { trigger: { kind: 'lead.created' }, conditions: [],
      actions: [{ kind: 'ai.complete', saveTo: 'notes', prompt: 'Analyse this business enquiry. Return: intent, urgency (low/medium/high), requested outcome, and missing information. Use only the supplied facts; mark unknowns as unknown. Lead: {{name}}, phone {{phone}}, email {{email}}, source {{source}}, value {{value}}.' }] },
  },
  {
    id: 'ai-qualification-brief', name: 'AI: Qualification checklist', category: 'AI',
    blurb: 'Creates a short qualification checklist for the sales owner; it does not invent budget or authority.',
    needs: ['OPENAI_API_KEY'],
    graph: { trigger: { kind: 'lead.created' }, conditions: [],
      actions: [{ kind: 'ai.complete', saveTo: 'notes', prompt: 'Create a concise qualification checklist for this lead. Separate known facts from unanswered questions. Never infer budget, authority, need or timeline. Lead: {{name}}, {{phone}}, {{email}}, source {{source}}, value {{value}}.' }] },
  },
  {
    id: 'ai-next-action', name: 'AI: Recommend the next action', category: 'AI',
    blurb: 'Suggests one practical next step based on the lead record, for a human to review.',
    needs: ['OPENAI_API_KEY'],
    graph: { trigger: { kind: 'lead.created' }, conditions: [],
      actions: [{ kind: 'ai.complete', saveTo: 'notes', prompt: 'Recommend exactly one next action for the sales owner, with a short reason and one question to ask. Do not contact the customer or change the lead stage. Lead: {{name}}, {{phone}}, {{email}}, {{source}}, value {{value}}, stage {{stage}}.' }] },
  },
  {
    id: 'ai-reply-draft', name: 'AI: Draft the first reply', category: 'AI',
    blurb: 'Drafts a short, personalised first response in notes for a person to approve and send.',
    needs: ['OPENAI_API_KEY'],
    graph: { trigger: { kind: 'lead.created' }, conditions: [{ field: 'phone', op: 'exists' }],
      actions: [{ kind: 'ai.complete', saveTo: 'notes', prompt: 'Draft a polite first response for this enquiry in simple language. Ask one clear question. Do not claim availability, price, delivery or results. Draft only; do not send. Lead: {{name}}, source {{source}}, value {{value}}.' }] },
  },
  {
    id: 'ai-call-brief', name: 'AI: Prepare the sales call', category: 'AI',
    blurb: 'Prepares a call opener and three discovery questions when a lead becomes qualified.',
    needs: ['OPENAI_API_KEY'],
    graph: { trigger: { kind: 'lead.stage_changed', to: 'qualified' }, conditions: [],
      actions: [{ kind: 'ai.complete', saveTo: 'notes', prompt: 'Prepare a 20-second call opener and three discovery questions for this qualified lead. Use no invented facts, no pressure tactics. Lead: {{name}}, {{phone}}, {{email}}, source {{source}}, value {{value}}.' }] },
  },
  {
    id: 'ai-objection-coach', name: 'AI: Objection handling coach', category: 'AI',
    blurb: 'Gives the owner a calm response framework after a lead is contacted.',
    needs: ['OPENAI_API_KEY'],
    graph: { trigger: { kind: 'lead.stage_changed', to: 'contacted' }, conditions: [],
      actions: [{ kind: 'ai.complete', saveTo: 'notes', prompt: 'Create a short objection-handling guide for the owner: listen, clarify, answer only with verified facts, and offer a next step. Do not assume an objection was raised. Lead: {{name}}, source {{source}}, value {{value}}.' }] },
  },
  {
    id: 'ai-loss-review', name: 'AI: Learn from a lost lead', category: 'AI',
    blurb: 'Creates a neutral win/loss review prompt when a lead is marked lost; no customer message is sent.',
    needs: ['OPENAI_API_KEY'],
    graph: { trigger: { kind: 'lead.stage_changed', to: 'lost' }, conditions: [],
      actions: [{ kind: 'ai.complete', saveTo: 'notes', prompt: 'Create a neutral internal loss-review checklist: likely unknowns, what the owner should verify, and one process improvement question. Do not invent why the lead was lost. Lead: {{name}}, source {{source}}, value {{value}}.' }] },
  },
  {
    id: 'ai-win-handoff', name: 'AI: Create a won-deal handoff', category: 'AI',
    blurb: 'Summarises confirmed lead details for the delivery team when a deal is won.',
    needs: ['OPENAI_API_KEY'],
    graph: { trigger: { kind: 'lead.stage_changed', to: 'won' }, conditions: [],
      actions: [{ kind: 'ai.complete', saveTo: 'notes', prompt: 'Prepare an internal handoff summary using only known details: customer, contact, source, recorded value, and information still to confirm. Do not promise delivery dates or scope. Lead: {{name}}, {{phone}}, {{email}}, {{source}}, value {{value}}.' }] },
  },
  {
    id: 'new-lead-app-alert', name: 'Instant in-app new lead alert', category: 'Speed',
    blurb: 'Adds an in-app notification for every new enquiry, without requiring an external messaging account.',
    needs: [],
    graph: { trigger: { kind: 'lead.created' }, conditions: [],
      actions: [{ kind: 'notify.app', message: 'New enquiry from {{name}} · {{source}}' }] },
  },
  {
    id: 'high-value-app-alert', name: 'High-value lead priority alert', category: 'Team',
    blurb: 'Notifies the workspace when a lead above ₹1 lakh arrives.',
    needs: [],
    graph: { trigger: { kind: 'lead.created' }, conditions: [{ field: 'value', op: 'gt', value: 100000 }],
      actions: [{ kind: 'notify.app', message: 'Priority lead: {{name}} · recorded value ₹{{value}}' }] },
  },
  {
    id: 'facebook-lead-alert', name: 'Facebook lead arrival alert', category: 'Speed',
    blurb: 'Highlights Facebook-sourced enquiries inside the workspace.',
    needs: [],
    graph: { trigger: { kind: 'lead.created' }, conditions: [{ field: 'source', op: 'contains', value: 'facebook' }],
      actions: [{ kind: 'notify.app', message: 'New Facebook enquiry: {{name}} · {{phone}}' }] },
  },
  {
    id: 'instagram-lead-alert', name: 'Instagram lead arrival alert', category: 'Speed',
    blurb: 'Highlights Instagram-sourced enquiries inside the workspace.',
    needs: [],
    graph: { trigger: { kind: 'lead.created' }, conditions: [{ field: 'source', op: 'contains', value: 'instagram' }],
      actions: [{ kind: 'notify.app', message: 'New Instagram enquiry: {{name}} · {{phone}}' }] },
  },
  {
    id: 'email-contact-ready', name: 'Flag leads with an email contact', category: 'Team',
    blurb: 'Highlights enquiries that include an email address for follow-up.',
    needs: [],
    graph: { trigger: { kind: 'lead.created' }, conditions: [{ field: 'email', op: 'exists' }],
      actions: [{ kind: 'notify.app', message: 'Email contact available for follow-up: {{name}}.' }] },
  },
  {
    id: 'phone-contact-ready', name: 'Flag leads with a phone contact', category: 'Team',
    blurb: 'Highlights enquiries that include a phone number for calling.',
    needs: [],
    graph: { trigger: { kind: 'lead.created' }, conditions: [{ field: 'phone', op: 'exists' }],
      actions: [{ kind: 'notify.app', message: 'Phone contact available for follow-up: {{name}}.' }] },
  },
  {
    id: 'qualified-stage-alert', name: 'Qualified lead team alert', category: 'Team',
    blurb: 'Notifies the team when a lead enters the qualified stage.',
    needs: [],
    graph: { trigger: { kind: 'lead.stage_changed', to: 'qualified' }, conditions: [],
      actions: [{ kind: 'notify.app', message: 'Qualified lead needs a next step: {{name}} · ₹{{value}}' }] },
  },
  {
    id: 'won-deal-alert', name: 'Won deal handoff alert', category: 'Money',
    blurb: 'Notifies the workspace when a deal is marked won.',
    needs: [],
    graph: { trigger: { kind: 'lead.stage_changed', to: 'won' }, conditions: [],
      actions: [{ kind: 'notify.app', message: 'Deal marked won: {{name}} · recorded value ₹{{value}}' }] },
  },
  {
    id: 'lost-deal-review-alert', name: 'Lost deal review reminder', category: 'Follow-up',
    blurb: 'Reminds the team to record an honest loss reason and review the process.',
    needs: [],
    graph: { trigger: { kind: 'lead.stage_changed', to: 'lost' }, conditions: [],
      actions: [{ kind: 'notify.app', message: 'Review lost lead and record the reason: {{name}}' }] },
  },
  {
    id: 'won-payment-link', name: 'Create payment link for won deals', category: 'Money',
    blurb: 'Creates a Razorpay payment link using the recorded lead value after a deal is marked won.',
    needs: ['RAZORPAY_KEY_ID', 'RAZORPAY_KEY_SECRET'],
    graph: { trigger: { kind: 'lead.stage_changed', to: 'won' }, conditions: [{ field: 'value', op: 'gt', value: 0 }],
      actions: [{ kind: 'payment.link', amount: 0, note: 'Payment for {{name}}' }] },
  },
  {
    id: 'qualified-whatsapp-confirm', name: 'WhatsApp qualified-stage confirmation', category: 'Follow-up',
    blurb: 'Sends a short next-step message when a lead is qualified; WhatsApp credentials and approved messaging policy are required.',
    needs: ['META_ACCESS_TOKEN', 'WHATSAPP_PHONE_NUMBER_ID'],
    graph: { trigger: { kind: 'lead.stage_changed', to: 'qualified' }, conditions: [{ field: 'phone', op: 'exists' }],
      actions: [{ kind: 'whatsapp.send', template: 'Hello {{name}}, your enquiry is being reviewed by our team. We will share the next confirmed step shortly.' }] },
  },
  {
    id: 'won-telegram-alert', name: 'Won deal Telegram alert', category: 'Money',
    blurb: 'Sends the workspace team a Telegram notification when a deal is marked won.',
    needs: ['TELEGRAM_BOT_TOKEN', 'TELEGRAM_CHAT_ID'],
    graph: { trigger: { kind: 'lead.stage_changed', to: 'won' }, conditions: [],
      actions: [{ kind: 'telegram.send', message: 'Won deal: {{name}} · {{phone}} · ₹{{value}}' }] },
  },


  // Twenty additional AI-assisted sales operators. Each is an auditable, single-pass
  // workflow step: it writes a draft/analysis to lead notes and never contacts a customer.
  {
    id: 'agent-lead-enrichment-brief', name: 'AI Agent: Lead research brief', category: 'AI',
    blurb: 'Builds a research checklist from the supplied lead record. It does not browse the web or invent company facts.',
    needs: ['OPENAI_API_KEY'],
    graph: { trigger: { kind: 'lead.created' }, conditions: [],
      actions: [{ kind: 'ai.complete', saveTo: 'notes', prompt: 'Create a lead research brief using only the supplied CRM fields. Separate known facts, unknowns and questions to verify. Never invent company size, revenue, role or intent. Lead: {{name}}, {{email}}, {{phone}}, {{source}}, value {{value}}.' }] },
  },
  {
    id: 'agent-lead-scorecard', name: 'AI Agent: Evidence-based lead scorecard', category: 'AI',
    blurb: 'Creates a transparent scorecard and marks missing evidence instead of guessing.',
    needs: ['OPENAI_API_KEY'],
    graph: { trigger: { kind: 'lead.created' }, conditions: [],
      actions: [{ kind: 'ai.complete', saveTo: 'notes', prompt: 'Create a 0-100 lead scorecard with explicit evidence for each factor. If a factor is unknown, mark it unknown and do not award points for assumptions. Explain score limits and recommend what the owner should verify. Lead: {{name}}, {{email}}, {{phone}}, {{source}}, value {{value}}.' }] },
  },
  {
    id: 'agent-priority-triage', name: 'AI Agent: Priority triage', category: 'AI',
    blurb: 'Classifies urgency as high, medium, low or unknown for a human to review.',
    needs: ['OPENAI_API_KEY'],
    graph: { trigger: { kind: 'lead.created' }, conditions: [],
      actions: [{ kind: 'ai.complete', saveTo: 'notes', prompt: 'Triage this lead as high, medium, low or unknown urgency. Cite only explicit evidence in the record. List one reason and one next step. Never infer urgency from name, phone or source alone. Lead: {{name}}, {{source}}, {{value}}, {{stage}}.' }] },
  },
  {
    id: 'agent-discovery-questions', name: 'AI Agent: Discovery question planner', category: 'AI',
    blurb: 'Suggests five non-leading discovery questions based on missing CRM information.',
    needs: ['OPENAI_API_KEY'],
    graph: { trigger: { kind: 'lead.created' }, conditions: [],
      actions: [{ kind: 'ai.complete', saveTo: 'notes', prompt: 'Suggest up to five neutral discovery questions. Prioritise missing need, desired outcome, timeline and decision process. Do not presume answers or ask for sensitive personal data. Lead: {{name}}, {{source}}, {{value}}.' }] },
  },
  {
    id: 'agent-followup-personalizer', name: 'AI Agent: Follow-up personalizer', category: 'AI',
    blurb: 'Drafts a respectful follow-up for review, never sends it.',
    needs: ['OPENAI_API_KEY'],
    graph: { trigger: { kind: 'lead.idle', days: 2 }, conditions: [{ field: 'stage', op: 'neq', value: 'won' }],
      actions: [{ kind: 'ai.complete', saveTo: 'notes', prompt: 'Draft a concise, respectful follow-up using only known details. No false urgency, discounts, promises or pressure. End with one simple question. Draft only; do not send. Lead: {{name}}, {{source}}, {{value}}, {{stage}}.' }] },
  },
  {
    id: 'agent-objection-library', name: 'AI Agent: Objection response coach', category: 'AI',
    blurb: 'Creates an internal response framework without assuming what the customer objected to.',
    needs: ['OPENAI_API_KEY'],
    graph: { trigger: { kind: 'lead.stage_changed', to: 'contacted' }, conditions: [],
      actions: [{ kind: 'ai.complete', saveTo: 'notes', prompt: 'Prepare an internal objection response framework. State that the actual objection is unknown unless recorded. Recommend listening, clarifying and answering with verified facts only. Do not invent competitor claims or discounts. Lead: {{name}}, {{value}}, {{source}}.' }] },
  },
  {
    id: 'agent-quote-checklist', name: 'AI Agent: Quote preparation checklist', category: 'AI',
    blurb: 'Lists information required before a human prepares a quote.',
    needs: ['OPENAI_API_KEY'],
    graph: { trigger: { kind: 'lead.stage_changed', to: 'qualified' }, conditions: [],
      actions: [{ kind: 'ai.complete', saveTo: 'notes', prompt: 'Prepare a quote-readiness checklist from the known lead details. Separate confirmed scope, unknown scope, assumptions to avoid and questions for the owner. Do not create prices or commitments. Lead: {{name}}, {{value}}, {{source}}, {{phone}}, {{email}}.' }] },
  },
  {
    id: 'agent-meeting-agenda', name: 'AI Agent: Meeting agenda builder', category: 'AI',
    blurb: 'Drafts a short sales meeting agenda from the available lead record.',
    needs: ['OPENAI_API_KEY'],
    graph: { trigger: { kind: 'lead.stage_changed', to: 'qualified' }, conditions: [],
      actions: [{ kind: 'ai.complete', saveTo: 'notes', prompt: 'Create a 15-minute meeting agenda: context, goals to confirm, questions, risks and agreed next step. Do not invent prior discussions or meeting times. Lead: {{name}}, {{source}}, {{value}}.' }] },
  },
  {
    id: 'agent-demo-plan', name: 'AI Agent: Product demo planner', category: 'AI',
    blurb: 'Suggests a demo outline and flags customer needs that remain unknown.',
    needs: ['OPENAI_API_KEY'],
    graph: { trigger: { kind: 'lead.stage_changed', to: 'qualified' }, conditions: [],
      actions: [{ kind: 'ai.complete', saveTo: 'notes', prompt: 'Draft a product/service demo outline tied only to stated needs. Mark unknown needs and avoid claiming features or outcomes not in the record. Include a human verification checklist. Lead: {{name}}, {{source}}, {{value}}.' }] },
  },
  {
    id: 'agent-win-loss-review', name: 'AI Agent: Win/loss analyst', category: 'AI',
    blurb: 'Creates a neutral internal review checklist when a deal is closed lost.',
    needs: ['OPENAI_API_KEY'],
    graph: { trigger: { kind: 'lead.stage_changed', to: 'lost' }, conditions: [],
      actions: [{ kind: 'ai.complete', saveTo: 'notes', prompt: 'Create a neutral win/loss review. Do not infer the reason for loss. List facts, unknowns to ask the owner, process questions and one experiment for future leads. Lead: {{name}}, {{source}}, {{value}}.' }] },
  },
  {
    id: 'agent-renewal-readiness', name: 'AI Agent: Renewal readiness brief', category: 'AI',
    blurb: 'Prepares a renewal conversation checklist from recorded history only.',
    needs: ['OPENAI_API_KEY'],
    graph: { trigger: { kind: 'lead.stage_changed', to: 'won' }, conditions: [],
      actions: [{ kind: 'ai.complete', saveTo: 'notes', prompt: 'Prepare a renewal readiness checklist. The record does not prove contract duration, satisfaction or renewal date; mark these unknown unless provided. Suggest what the account owner should verify. Lead: {{name}}, {{value}}, {{source}}.' }] },
  },
  {
    id: 'agent-referral-request-draft', name: 'AI Agent: Referral request draft', category: 'AI',
    blurb: 'Drafts an optional referral request for the owner to review after a win.',
    needs: ['OPENAI_API_KEY'],
    graph: { trigger: { kind: 'lead.stage_changed', to: 'won' }, conditions: [],
      actions: [{ kind: 'ai.complete', saveTo: 'notes', prompt: 'Draft a polite, optional referral request. Do not imply the customer is satisfied unless recorded. No incentives or claims. Draft only; owner must review and send. Lead: {{name}}, {{value}}.' }] },
  },
  {
    id: 'agent-customer-health-brief', name: 'AI Agent: Customer health brief', category: 'AI',
    blurb: 'Summarises known account signals and gaps for a human account owner.',
    needs: ['OPENAI_API_KEY'],
    graph: { trigger: { kind: 'lead.idle', days: 14 }, conditions: [{ field: 'stage', op: 'eq', value: 'won' }],
      actions: [{ kind: 'ai.complete', saveTo: 'notes', prompt: 'Create a customer health brief using only CRM evidence. Separate activity facts from unknown satisfaction or risk. Recommend one human check-in. Do not claim churn risk without evidence. Lead: {{name}}, {{value}}, {{source}}, {{stage}}.' }] },
  },
  {
    id: 'agent-data-quality-review', name: 'AI Agent: Lead data quality reviewer', category: 'AI',
    blurb: 'Flags missing or inconsistent fields for a human to correct; never overwrites records.',
    needs: ['OPENAI_API_KEY'],
    graph: { trigger: { kind: 'lead.created' }, conditions: [],
      actions: [{ kind: 'ai.complete', saveTo: 'notes', prompt: 'Review this CRM record for missing fields, obvious formatting concerns and ambiguities. Do not guess or rewrite personal data. Output a short correction checklist. Lead: {{name}}, {{phone}}, {{email}}, {{source}}, {{value}}.' }] },
  },
  {
    id: 'agent-source-quality-review', name: 'AI Agent: Lead source quality reviewer', category: 'AI',
    blurb: 'Prepares a source-quality note without inventing conversion statistics.',
    needs: ['OPENAI_API_KEY'],
    graph: { trigger: { kind: 'lead.created' }, conditions: [],
      actions: [{ kind: 'ai.complete', saveTo: 'notes', prompt: 'Assess only the source field available. Do not infer campaign performance from one lead. Suggest what data the owner should collect to compare source quality fairly. Lead: {{name}}, {{source}}, {{value}}.' }] },
  },
  {
    id: 'agent-sales-coaching', name: 'AI Agent: Sales coaching brief', category: 'AI',
    blurb: 'Creates a coaching prompt for the assigned sales owner, based on recorded facts.',
    needs: ['OPENAI_API_KEY'],
    graph: { trigger: { kind: 'lead.stage_changed', to: 'contacted' }, conditions: [],
      actions: [{ kind: 'ai.complete', saveTo: 'notes', prompt: 'Create a short coaching brief for the sales owner: what is known, what remains unknown, one listening tip and one next step. Do not evaluate a rep without interaction evidence. Lead: {{name}}, {{source}}, {{value}}.' }] },
  },
  {
    id: 'agent-pricing-risk-check', name: 'AI Agent: Pricing risk checklist', category: 'AI',
    blurb: 'Flags missing quote inputs and commercial risks; never sets or recommends a price.',
    needs: ['OPENAI_API_KEY'],
    graph: { trigger: { kind: 'lead.stage_changed', to: 'qualified' }, conditions: [],
      actions: [{ kind: 'ai.complete', saveTo: 'notes', prompt: 'Create a pricing-readiness risk checklist. Do not calculate, invent or recommend a price. Identify missing scope, taxes, delivery, validity and approval details for a human to verify. Lead: {{name}}, {{value}}, {{source}}.' }] },
  },
  {
    id: 'agent-compliance-checklist', name: 'AI Agent: Communication compliance check', category: 'AI',
    blurb: 'Creates a consent and communication-preference verification checklist before outreach.',
    needs: ['OPENAI_API_KEY'],
    graph: { trigger: { kind: 'lead.created' }, conditions: [],
      actions: [{ kind: 'ai.complete', saveTo: 'notes', prompt: 'Create a communication compliance checklist for a human. Consent and lawful basis are unknown unless explicitly recorded. Do not suggest bypassing opt-outs, platform rules or local law. Lead: {{name}}, {{phone}}, {{email}}, {{source}}.' }] },
  },
  {
    id: 'agent-next-best-action', name: 'AI Agent: Next-best-action planner', category: 'AI',
    blurb: 'Recommends one reversible next step and explains the evidence behind it.',
    needs: ['OPENAI_API_KEY'],
    graph: { trigger: { kind: 'lead.idle', days: 5 }, conditions: [{ field: 'stage', op: 'neq', value: 'lost' }],
      actions: [{ kind: 'ai.complete', saveTo: 'notes', prompt: 'Recommend one low-risk next action for the owner. Explain the evidence, uncertainty and what would change the recommendation. Never send a message, place a call or alter the record automatically. Lead: {{name}}, {{source}}, {{value}}, {{stage}}.' }] },
  },
  {
    id: 'agent-executive-brief', name: 'AI Agent: Executive lead brief', category: 'AI',
    blurb: 'Creates a concise internal briefing for the owner when a high-value lead arrives.',
    needs: ['OPENAI_API_KEY'],
    graph: { trigger: { kind: 'lead.created' }, conditions: [{ field: 'value', op: 'gt', value: 100000 }],
      actions: [{ kind: 'ai.complete', saveTo: 'notes', prompt: 'Create an executive brief with recorded facts, unknowns, risk flags and one decision needed from the owner. Do not fabricate probability, revenue or customer intent. Lead: {{name}}, {{phone}}, {{email}}, {{source}}, {{value}}.' }] },
  },
  {
    id: 'agent-stage-transition-audit', name: 'AI Agent: Stage transition review', category: 'AI',
    blurb: 'Checks whether a lead record contains enough evidence for its new stage; it never changes the stage.',
    needs: ['OPENAI_API_KEY'],
    graph: { trigger: { kind: 'lead.stage_changed', to: 'qualified' }, conditions: [],
      actions: [{ kind: 'ai.complete', saveTo: 'notes', prompt: 'Review evidence available for a qualified-stage transition. List supporting facts, missing evidence and a human confirmation checklist. Do not change the stage or invent qualification criteria. Lead: {{name}}, {{phone}}, {{email}}, {{source}}, {{value}}, {{stage}}.' }] },
  },

]

export const blueprintFor = (id: string) => BLUEPRINTS.find((item) => item.id === id)
