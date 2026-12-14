# Additional AI-assisted workflow catalogue

This release adds 20 installable AI-assisted workflow blueprints to the existing 36 blueprint catalogue (56 total at this revision).

## Operating model

These are single-pass, auditable AI workflow steps built on the existing workflow engine. They are not independent autonomous agents that browse the web, operate external accounts, or make unsupervised decisions. Each AI blueprint:
- runs only on its configured CRM event;
- requires the workspace's own `OPENAI_API_KEY`;
- writes its analysis or draft into the lead notes;
- does not send messages, place calls, change stages, issue refunds, or make financial/legal/medical decisions;
- must be reviewed by a human before any customer-facing action.

## Added blueprints

| Blueprint ID | Purpose |
| --- | --- |
| `agent-lead-enrichment-brief` | Research checklist; no invented company facts |
| `agent-lead-scorecard` | Evidence-based scorecard with unknowns |
| `agent-priority-triage` | Urgency triage with evidence |
| `agent-discovery-questions` | Neutral discovery questions |
| `agent-followup-personalizer` | Follow-up draft for human review |
| `agent-objection-library` | Internal objection-response coach |
| `agent-quote-checklist` | Quote readiness checklist; no pricing |
| `agent-meeting-agenda` | Sales meeting agenda draft |
| `agent-demo-plan` | Demo outline tied to known needs |
| `agent-win-loss-review` | Neutral loss review |
| `agent-renewal-readiness` | Renewal checklist with unknowns |
| `agent-referral-request-draft` | Optional referral request draft |
| `agent-customer-health-brief` | Customer health brief based on CRM evidence |
| `agent-data-quality-review` | Missing/inconsistent CRM field checklist |
| `agent-source-quality-review` | Source-quality analysis without fake statistics |
| `agent-sales-coaching` | Sales coaching brief |
| `agent-pricing-risk-check` | Commercial readiness checklist; no price setting |
| `agent-compliance-checklist` | Consent and communication preference checklist |
| `agent-next-best-action` | One reversible next-step recommendation |
| `agent-executive-brief` | High-value lead executive brief |
| `agent-stage-transition-audit` | Evidence checklist for qualification |

## Customer activation path

1. Customer opens the shared LEads app and creates/signs into a workspace (signup stays gated until transactional email is configured).
2. Owner submits the paid plan payment reference in Billing.
3. Platform operator verifies the payment and approves the workspace plan.
4. Owner adds their own provider credentials in Settings. Secrets are stored in the existing encrypted workspace vault.
5. Owner installs a blueprint. If required credentials are missing, the workflow is saved **disabled**; it is not allowed to run against live customers.
6. Owner verifies provider connection, reviews the workflow, and explicitly enables it.
7. Runs and failures are visible in the existing Automations run history.

## Release boundary

Catalogues and safe installation behavior are implemented in this PR. Provider credential verification, billing approval, email delivery, backup restoration, production tenant-isolation tests, and any customer-specific provider onboarding remain separate release gates. Do not advertise a blueprint as live until its provider credentials are verified and a real sandbox test passes.
