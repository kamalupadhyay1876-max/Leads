const BLUEPRINTS = [
  {
    id: "speed-to-lead",
    name: "Reply in under a minute",
    category: "Speed",
    blurb: "Every new enquiry gets a WhatsApp immediately, and you get an email about it. The single highest-return automation in a lead business.",
    needs: ["META_ACCESS_TOKEN", "WHATSAPP_PHONE_NUMBER_ID"],
    graph: {
      trigger: { kind: "lead.created" },
      conditions: [],
      actions: [
        { kind: "whatsapp.send", template: "Namaste {{name}}, thanks for writing in. I have your enquiry \u2014 when is a good time to talk today?" },
        { kind: "notify.owner", message: "New lead: {{name}} \xB7 {{phone}} \xB7 {{source}}" }
      ]
    }
  },
  {
    id: "high-value-alert",
    name: "Flag the big ones",
    category: "Team",
    blurb: "A lead worth more than fifty thousand goes straight to Slack and is assigned, so it is not queued behind small enquiries.",
    needs: ["SLACK_WEBHOOK_URL"],
    graph: {
      trigger: { kind: "lead.created" },
      conditions: [{ field: "value", op: "gt", value: 5e4 }],
      actions: [
        { kind: "slack.notify", message: "High-value lead: {{name}} \xB7 \u20B9{{value}} \xB7 {{phone}}" },
        { kind: "notify.owner", message: "A lead worth {{value}} just came in from {{source}}." }
      ]
    }
  },
  {
    id: "welcome-email",
    name: "Send the details by email",
    category: "Speed",
    blurb: "An email with what happens next, the moment someone enquires. Works without WhatsApp credentials.",
    needs: ["RESEND_API_KEY"],
    graph: {
      trigger: { kind: "lead.created" },
      conditions: [],
      actions: [{ kind: "email.send", subject: "We have your enquiry, {{name}}", body: "Hello {{name}},\n\nThank you for writing in. Someone from the team will call you on {{phone}} within the working day.\n\nIf it is urgent, reply to this email and we will move it up.\n" }]
    }
  },
  {
    id: "meta-instant",
    name: "Meta lead ads, answered instantly",
    category: "Speed",
    blurb: "Only for leads that arrive from Meta, so a Facebook form fill gets a WhatsApp before they scroll on.",
    needs: ["META_ACCESS_TOKEN", "WHATSAPP_PHONE_NUMBER_ID"],
    graph: {
      trigger: { kind: "lead.created" },
      conditions: [{ field: "source", op: "eq", value: "facebook" }],
      actions: [{ kind: "whatsapp.send", template: "Hi {{name}}, you just filled our form \u2014 thanks. What are you looking for, exactly?" }]
    }
  },
  {
    id: "idle-nudge",
    name: "Nudge a quiet lead",
    category: "Follow-up",
    blurb: "Three days without a touch and they get a short, non-pushy message. Most replies come from this one.",
    needs: ["META_ACCESS_TOKEN", "WHATSAPP_PHONE_NUMBER_ID"],
    graph: {
      trigger: { kind: "lead.idle", days: 3 },
      conditions: [{ field: "stage", op: "neq", value: "won" }],
      actions: [{ kind: "whatsapp.send", template: "Hi {{name}}, just checking in \u2014 is there anything you need from us to decide?" }]
    }
  },
  {
    id: "idle-call",
    name: "Call after a week of silence",
    category: "Follow-up",
    blurb: "Seven quiet days and a human calls, with the script filled in per lead. Needs a calling provider.",
    needs: ["EXOTEL_SID", "EXOTEL_TOKEN", "EXOTEL_CALLER_ID", "EXOTEL_FLOW_URL"],
    graph: {
      trigger: { kind: "lead.idle", days: 7 },
      conditions: [{ field: "phone", op: "exists" }],
      actions: [{ kind: "call.place", script: "Namaste {{name}}, this is a call from the team about your enquiry. Is now a good time?" }]
    }
  },
  {
    id: "lost-winback",
    name: "Win back a lost lead",
    category: "Follow-up",
    blurb: "When a lead is marked lost, ask one honest question about why. The answers are worth more than the lead.",
    needs: ["META_ACCESS_TOKEN", "WHATSAPP_PHONE_NUMBER_ID"],
    graph: {
      trigger: { kind: "lead.stage_changed", to: "lost" },
      conditions: [],
      actions: [{ kind: "whatsapp.send", template: "Hi {{name}}, we did not go ahead \u2014 could I ask what changed? One line is enough, and it helps us." }]
    }
  },
  {
    id: "won-payment",
    name: "Send the payment link on a win",
    category: "Money",
    blurb: "Stage moves to won, a Razorpay link goes out with the amount already filled in. No chase, no screenshot of a QR.",
    needs: ["RAZORPAY_KEY_ID", "RAZORPAY_KEY_SECRET"],
    graph: {
      trigger: { kind: "lead.stage_changed", to: "won" },
      conditions: [{ field: "value", op: "gt", value: 0 }],
      actions: [{ kind: "payment.link", amount: 0, note: "Advance for {{name}}" }]
    }
  },
  {
    id: "won-review",
    name: "Ask for a review once it is done",
    category: "Money",
    blurb: "The day after a win, one email asking for a review. Sent once, never followed up with a second ask.",
    needs: ["RESEND_API_KEY"],
    graph: {
      trigger: { kind: "lead.stage_changed", to: "won" },
      conditions: [],
      actions: [{ kind: "email.send", subject: "One minute, {{name}}?", body: "Hello {{name}},\n\nGlad we could help. If you have a minute, a short review makes a real difference to a small business.\n\nThank you.\n" }]
    }
  },
  {
    id: "telegram-alert",
    name: "Every enquiry to Telegram",
    category: "Team",
    blurb: "A message in your team channel for each new lead, with the phone number ready to tap.",
    needs: ["TELEGRAM_BOT_TOKEN", "TELEGRAM_CHAT_ID"],
    graph: {
      trigger: { kind: "lead.created" },
      conditions: [],
      actions: [{ kind: "telegram.send", message: "New lead: {{name}} \xB7 {{phone}} \xB7 {{source}} \xB7 \u20B9{{value}}" }]
    }
  },
  {
    id: "ai-summary",
    name: "Summarise the enquiry with AI",
    category: "AI",
    blurb: "Writes a two-line summary and the one question worth asking, into the lead notes. Runs once per new lead.",
    needs: ["OPENAI_API_KEY"],
    graph: {
      trigger: { kind: "lead.created" },
      conditions: [],
      actions: [{ kind: "ai.complete", saveTo: "notes", prompt: "A lead just came in. Name: {{name}}. Source: {{source}}. Value: {{value}}. Write two short lines: what they likely want, and the one question to ask first. No emoji, no sales language." }]
    }
  },
  {
    id: "ai-followup",
    name: "Draft the follow-up with AI",
    category: "AI",
    blurb: "For a quiet lead, an AI drafts a short follow-up into the notes so a person can send it in one tap.",
    needs: ["OPENAI_API_KEY"],
    graph: {
      trigger: { kind: "lead.idle", days: 5 },
      conditions: [],
      actions: [{ kind: "ai.complete", saveTo: "notes", prompt: "Draft a three-line WhatsApp follow-up for {{name}}, who enquired about something worth {{value}} and has gone quiet. Plain language, no pressure, one clear question at the end." }]
    }
  },
  {
    id: "qualify-stage",
    name: "Move real enquiries forward",
    category: "Team",
    blurb: "Anything above twenty thousand that names a phone number moves to qualified, so the pipeline reflects reality without anyone dragging cards.",
    needs: [],
    graph: {
      trigger: { kind: "lead.created" },
      conditions: [{ field: "value", op: "gt", value: 2e4 }, { field: "phone", op: "exists" }],
      actions: [{ kind: "lead.stage", stage: "qualified" }]
    }
  },
  {
    id: "crm-push",
    name: "Push every lead to your CRM",
    category: "Team",
    blurb: "Posts the lead to any HTTPS endpoint \u2014 your own CRM, a Zapier catch hook, or a Google Apps Script. Set the URL after installing.",
    needs: [],
    needsConfig: true,
    graph: {
      trigger: { kind: "lead.created" },
      conditions: [],
      // no URL shipped: installing this creates a workflow that says so until you set one,
      // rather than posting your leads at a domain that belongs to nobody
      actions: [{ kind: "webhook.call", url: "" }]
    }
  },
  {
    id: "message-callback",
    name: "A message becomes a callback",
    category: "Speed",
    blurb: "When someone messages the business number, a call is queued to them within the minute. Needs a calling provider.",
    needs: ["EXOTEL_SID", "EXOTEL_TOKEN", "EXOTEL_CALLER_ID", "EXOTEL_FLOW_URL"],
    graph: {
      trigger: { kind: "message.received" },
      conditions: [{ field: "phone", op: "exists" }],
      actions: [{ kind: "call.place", script: "Namaste {{name}}, you messaged us a moment ago \u2014 calling you back as asked. Is now a good time?" }]
    }
  },
  {
    id: "qualified-next-steps",
    name: "Send next steps when qualified",
    category: "Follow-up",
    blurb: 'The moment a lead is qualified, they get what happens next in writing. Cuts the "so what now?" calls.',
    needs: ["META_ACCESS_TOKEN", "WHATSAPP_PHONE_NUMBER_ID"],
    graph: {
      trigger: { kind: "lead.stage_changed", to: "qualified" },
      conditions: [],
      actions: [{ kind: "whatsapp.send", template: "Good news {{name}} \u2014 we can help. Next: we confirm a time, then send a written quote. Anything you want included before I do?" }]
    }
  }
];
const blueprintFor = (id) => BLUEPRINTS.find((item) => item.id === id);
export {
  BLUEPRINTS,
  blueprintFor
};
