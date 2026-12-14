const ACTION_KINDS = [
  "whatsapp.send",
  "email.send",
  "webhook.call",
  "lead.assign",
  "lead.stage",
  "call.place",
  "notify.owner",
  "slack.notify",
  "telegram.send",
  "payment.link",
  "ai.complete",
  "notify.app"
];
const fieldOf = (lead, field) => {
  if (field === "value") return Number(lead.value ?? 0);
  const raw = lead[field];
  return raw === null || raw === void 0 ? "" : raw;
};
function matches(lead, conditions) {
  return conditions.every((condition) => {
    const actual = fieldOf(lead, condition.field);
    const expected = condition.value;
    switch (condition.op) {
      case "eq":
        return String(actual) === String(expected);
      case "neq":
        return String(actual) !== String(expected);
      case "gt":
        return Number(actual) > Number(expected);
      case "lt":
        return Number(actual) < Number(expected);
      case "contains":
        return String(actual).toLowerCase().includes(String(expected ?? "").toLowerCase());
      case "exists":
        return actual !== "" && actual !== null && actual !== void 0;
      default:
        return false;
    }
  });
}
function validateGraph(graph) {
  if (!graph || typeof graph !== "object") return { ok: false, error: "Not a workflow." };
  const value = graph;
  if (!value.trigger?.kind) return { ok: false, error: "Pick a trigger." };
  const allowed = ["lead.created", "lead.stage_changed", "lead.idle", "message.received"];
  if (!allowed.includes(value.trigger.kind)) return { ok: false, error: "Unknown trigger." };
  if (!Array.isArray(value.actions) || value.actions.length === 0) return { ok: false, error: "Add at least one action." };
  if (value.actions.length > 10) return { ok: false, error: "Ten actions is the limit for one workflow." };
  for (const action of value.actions) {
    if (!action?.kind || !ACTION_KINDS.includes(action.kind)) {
      return { ok: false, error: `Unknown action: ${action?.kind ?? "none"}.` };
    }
  }
  return { ok: true };
}
function render(template, lead) {
  return (template ?? "").replace(/\{\{\s*name\s*\}\}/gi, lead.name?.trim() || "there").replace(/\{\{\s*phone\s*\}\}/gi, lead.phone ?? "").replace(/\{\{\s*email\s*\}\}/gi, lead.email ?? "").replace(/\{\{\s*value\s*\}\}/gi, String(lead.value ?? 0)).replace(/\{\{\s*stage\s*\}\}/gi, lead.stage ?? "");
}
export {
  ACTION_KINDS,
  matches,
  render,
  validateGraph
};
