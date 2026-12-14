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
    id: 'qualified-stage-alert', name: 'Qualified stage in-app ping', category: 'Team',
    blurb: 'Notifies the team when a lead enters the qualified stage.',
    needs: [],
    graph: { trigger: { kind: 'lead.stage_changed', to: 'qualified' }, conditions: [],
      actions: [{ kind: 'notify.app', message: 'Qualified lead needs a next step: {{name}} · ₹{{value}}' }] },
  },
  {
    id: 'won-deal-alert', name: 'Won deal in-app handoff ping', category: 'Money',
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

  {
    id: 'ai-lead-score', name: 'AI lead scoring note', category: 'AI',
    blurb: 'AI reviews the enquiry context and records a concise, explainable qualification note. A human still decides the score and next step.',
    needs: ["OPENAI_API_KEY"],
    graph: { trigger: {"kind":"lead.created"}, conditions: [], actions: [{"kind":"ai.complete","saveTo":"notes","prompt":"Review this lead using only the supplied fields. Write: (1) evidence of intent, (2) missing qualification facts, (3) one next question. Do not invent a numeric score. Lead: {{name}}, source {{source}}, value {{value}}, stage {{stage}}."}] },
  },
  {
    id: 'ai-objection-prep-coach', name: 'AI objection response prep', category: 'AI',
    blurb: 'When a lead reaches qualified, draft a calm response plan for the likely objection; never send it automatically.',
    needs: ["OPENAI_API_KEY"],
    graph: { trigger: {"kind":"lead.stage_changed","to":"qualified"}, conditions: [], actions: [{"kind":"ai.complete","saveTo":"notes","prompt":"Create a short objection-handling prep note for {{name}}. List likely concerns only as hypotheses, one discovery question, and a truthful response framework. Do not invent product facts or send a message."}] },
  },
  {
    id: 'ai-call-prep', name: 'AI call preparation brief', category: 'AI',
    blurb: 'Prepare a short call brief from the lead record for the sales rep.',
    needs: ["OPENAI_API_KEY"],
    graph: { trigger: {"kind":"lead.created"}, conditions: [{"field":"phone","op":"exists"}], actions: [{"kind":"ai.complete","saveTo":"notes","prompt":"Prepare a call brief for {{name}}: known facts, unknowns, three discovery questions and a clear opening. Do not invent details."}] },
  },
  {
    id: 'ai-followup-subject', name: 'AI follow-up email draft', category: 'AI',
    blurb: 'Draft a personalised follow-up email for a lead with an email address.',
    needs: ["OPENAI_API_KEY"],
    graph: { trigger: {"kind":"lead.created"}, conditions: [{"field":"email","op":"exists"}], actions: [{"kind":"ai.complete","saveTo":"notes","prompt":"Draft a concise, respectful follow-up email for {{name}}. Mention only known facts: source {{source}}, stage {{stage}}. Include a subject and one clear question. Draft only; do not send."}] },
  },
  {
    id: 'ai-win-loss-insight', name: 'AI win/loss learning note', category: 'AI',
    blurb: 'When a deal is marked lost, suggest what the team should learn without guessing the reason.',
    needs: ["OPENAI_API_KEY"],
    graph: { trigger: {"kind":"lead.stage_changed","to":"lost"}, conditions: [], actions: [{"kind":"ai.complete","saveTo":"notes","prompt":"Create a win/loss review checklist for {{name}}. State that the loss reason is unknown unless notes contain it; suggest 3 neutral questions for the salesperson to ask internally."}] },
  },
  {
    id: 'ai-next-best-action', name: 'AI next-best-action suggestion', category: 'AI',
    blurb: 'Suggest one next step when a new lead arrives; save it for a human to review.',
    needs: ["OPENAI_API_KEY"],
    graph: { trigger: {"kind":"lead.created"}, conditions: [], actions: [{"kind":"ai.complete","saveTo":"notes","prompt":"For {{name}}, recommend exactly one next action based only on available information (source {{source}}, stage {{stage}}, value {{value}}). Explain the evidence and uncertainty. Suggest, do not execute."}] },
  },
  {
    id: 'ai-duplicate-review', name: 'AI duplicate review note', category: 'AI',
    blurb: 'Flag possible duplicate context for manual review; does not merge records.',
    needs: ["OPENAI_API_KEY"],
    graph: { trigger: {"kind":"lead.created"}, conditions: [{"field":"email","op":"exists"}], actions: [{"kind":"ai.complete","saveTo":"notes","prompt":"Write a short duplicate-review checklist for {{name}} using email {{email}} and phone {{phone}}. Do not claim a duplicate exists; list what a human should compare."}] },
  },
  {
    id: 'ai-source-insight', name: 'AI source quality note', category: 'AI',
    blurb: 'Summarise the available source context and suggest what to measure next.',
    needs: ["OPENAI_API_KEY"],
    graph: { trigger: {"kind":"lead.created"}, conditions: [], actions: [{"kind":"ai.complete","saveTo":"notes","prompt":"Write a concise source insight for {{name}} from {{source}}. Do not claim conversion performance from one lead. Suggest the metric to track across a cohort."}] },
  },
  {
    id: 'new-lead-team-alert', name: 'New lead in team inbox', category: 'Team',
    blurb: 'Create an in-app alert for every new lead.',
    needs: [],
    graph: { trigger: {"kind":"lead.created"}, conditions: [], actions: [{"kind":"notify.app","message":"New enquiry: {{name}} · {{phone}} · {{source}}"}] },
  },
  {
    id: 'qualified-team-alert', name: 'Qualified stage team notification', category: 'Team',
    blurb: 'Notify the workspace when a lead becomes qualified.',
    needs: [],
    graph: { trigger: {"kind":"lead.stage_changed","to":"qualified"}, conditions: [], actions: [{"kind":"notify.app","message":"Qualified lead: {{name}} · ₹{{value}}"}] },
  },
  {
    id: 'won-team-alert', name: 'Won deal handoff notification', category: 'Team',
    blurb: 'Notify the workspace when a deal is won.',
    needs: [],
    graph: { trigger: {"kind":"lead.stage_changed","to":"won"}, conditions: [], actions: [{"kind":"notify.app","message":"Won: {{name}} · ₹{{value}}. Prepare the handoff."}] },
  },
  {
    id: 'lost-team-alert', name: 'Lost deal review alert', category: 'Team',
    blurb: 'Notify the team to record a loss reason and review the deal.',
    needs: [],
    graph: { trigger: {"kind":"lead.stage_changed","to":"lost"}, conditions: [], actions: [{"kind":"notify.app","message":"Lost deal review needed: {{name}}. Record the reason before closing the loop."}] },
  },
  {
    id: 'high-value-owner-alert', name: 'High-value lead owner alert', category: 'Team',
    blurb: 'Alert the workspace owner when a new high-value enquiry arrives.',
    needs: [],
    graph: { trigger: {"kind":"lead.created"}, conditions: [{"field":"value","op":"gt","value":100000}], actions: [{"kind":"notify.owner","message":"High-value enquiry: {{name}} · ₹{{value}} · {{phone}}"}] },
  },
  {
    id: 'phone-missing-alert', name: 'Lead missing contact number', category: 'Team',
    blurb: 'Alert the team when a new lead has no phone number.',
    needs: [],
    graph: { trigger: {"kind":"lead.created"}, conditions: [{"field":"phone","op":"eq","value":""}], actions: [{"kind":"notify.app","message":"Contact details incomplete for {{name}}. Add a phone number before outreach."}] },
  },
  {
    id: 'email-missing-alert', name: 'Lead missing email alert', category: 'Team',
    blurb: 'Alert the team when a lead arrives without an email address.',
    needs: [],
    graph: { trigger: {"kind":"lead.created"}, conditions: [{"field":"email","op":"eq","value":""}], actions: [{"kind":"notify.app","message":"Email missing for {{name}}. Confirm the preferred contact channel."}] },
  },
  {
    id: 'meta-source-alert', name: 'Meta source notification', category: 'Team',
    blurb: 'Route Meta-sourced leads to the in-app notification centre.',
    needs: [],
    graph: { trigger: {"kind":"lead.created"}, conditions: [{"field":"source","op":"contains","value":"meta"}], actions: [{"kind":"notify.app","message":"Meta enquiry received: {{name}} · {{phone}}"}] },
  },
  {
    id: 'won-whatsapp-confirm', name: 'Won deal WhatsApp confirmation', category: 'Follow-up',
    blurb: 'Send a customer confirmation after a deal is marked won. Requires WhatsApp credentials and customer contact consent.',
    needs: ["META_ACCESS_TOKEN","WHATSAPP_PHONE_NUMBER_ID"],
    graph: { trigger: {"kind":"lead.stage_changed","to":"won"}, conditions: [{"field":"phone","op":"exists"}], actions: [{"kind":"whatsapp.send","template":"Hello {{name}}, thank you for confirming with us. Our team will share the next steps shortly."}] },
  },
  {
    id: 'qualified-email-next-step', name: 'Qualified lead next-step email', category: 'Follow-up',
    blurb: 'Email the next-step note to qualified leads with an email address.',
    needs: ["RESEND_API_KEY"],
    graph: { trigger: {"kind":"lead.stage_changed","to":"qualified"}, conditions: [{"field":"email","op":"exists"}], actions: [{"kind":"email.send","subject":"Next steps for your enquiry","body":"Hello {{name}},\\n\\nYour enquiry is with our team. We will follow up with the next steps shortly.\\n\\nThank you."}] },
  },
  {
    id: 'lost-whatsapp-feedback', name: 'Lost lead feedback request', category: 'Follow-up',
    blurb: 'Ask once for feedback after a lead is marked lost; use only where messaging consent and applicable channel rules allow.',
    needs: ["META_ACCESS_TOKEN","WHATSAPP_PHONE_NUMBER_ID"],
    graph: { trigger: {"kind":"lead.stage_changed","to":"lost"}, conditions: [{"field":"phone","op":"exists"}], actions: [{"kind":"whatsapp.send","template":"Hello {{name}}, thank you for considering us. If you are comfortable sharing, what was the main reason we were not the right fit?"}] },
  },
  {
    id: 'lead-stage-new-reminder', name: 'New lead owner reminder', category: 'Team',
    blurb: 'Create a reminder notification for new leads that remain in the new stage.',
    needs: [],
    graph: { trigger: {"kind":"lead.created"}, conditions: [{"field":"stage","op":"eq","value":"new"}], actions: [{"kind":"notify.owner","message":"Follow-up needed: {{name}} is still new. Assign an owner and set the next action."}] },
  },
  {
    id: 'large-deal-slack-alert', name: 'Large deal Slack alert', category: 'Team',
    blurb: 'Send a Slack alert for deals above ₹2 lakh.',
    needs: ["SLACK_WEBHOOK_URL"],
    graph: { trigger: {"kind":"lead.stage_changed","to":"qualified"}, conditions: [{"field":"value","op":"gt","value":200000}], actions: [{"kind":"slack.notify","message":"Large qualified deal: {{name}} · ₹{{value}} · {{phone}}"}] },
  },
]

export const blueprintFor = (id: string) => BLUEPRINTS.find((item) => item.id === id)
