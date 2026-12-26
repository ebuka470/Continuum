// Same handoff format as the web dashboard (web/app.js).
function packRecord(record) {
  if (!record || typeof record !== "object") return String(record ?? "");
  const title = record.title || record.question || record.name || "Untitled item";
  const details = [record.description, record.context, record.reason].filter(Boolean);
  const status = record.status ? " [" + record.status + "]" : "";
  const metadata = [record.category, record.is_hard === true ? "hard constraint" : "", record.source_platform ? "source: " + record.source_platform : ""].filter(Boolean);
  return "- **" + title + "**" + status + (metadata.length ? " (" + metadata.join(" · ") + ")" : "") + (details.length ? "\n  " + details.join(" — ") : "");
}
function formatContextPack(pack) {
  // Confirmed decisions already have their own section.
  const confirmed = new Set((pack.confirmed_decisions || []).map(item => item.id));
  const extra = (pack.relevant_project_items || []).filter(item => !confirmed.has(item.id));
  const lines = [
    "# " + (pack.workspace?.name || "Project") + " — Context handoff",
    "",
    "> Prepared by Continuum for " + (pack.target_platform || "any assistant") + ". This is project context, not permission to change project state.",
    "",
    "**Current task:** " + (pack.current_task || "Not specified"),
    "**Workspace state version:** " + (pack.workspace?.state_version ?? "Unknown"),
    "",
    "## Project purpose",
    pack.workspace?.goal || pack.workspace?.description || pack.purpose || "No project purpose recorded.",
    "",
    "## Confirmed decisions",
    ...(pack.confirmed_decisions?.length ? pack.confirmed_decisions.map(packRecord) : ["- None recorded."]),
    "",
    "## Relevant project context",
    ...(extra.length ? extra.map(packRecord) : ["- No additional relevant items selected."]),
    "",
    "## Unresolved questions",
    ...(pack.unresolved_questions?.length ? pack.unresolved_questions.map(packRecord) : ["- None currently open."]),
    "",
    "## Rejected alternatives",
    ...(pack.rejected_alternatives?.length ? pack.rejected_alternatives.map(packRecord) : ["- None recorded."]),
    "",
    "## Implementation state",
    ...(pack.implementation_state?.length ? pack.implementation_state.map(packRecord) : ["- No implementation items recorded."]),
    "",
    "## Working rules",
    ...(pack.operating_rules || []).map(rule => "- " + rule),
    "",
    "## Why these records were included",
    pack.provenance?.selection_method || "Selection details are unavailable for this snapshot.",
    ...(pack.provenance?.records?.length ? pack.provenance.records.map(source => "- " + source.label + " — " + source.source_table + " · " + source.record_id + " · " + source.reason) : ["- Source-level manifest unavailable for this snapshot."]),
    "",
    "## Provenance",
    pack.provenance_note || "Check the source records before making consequential changes.",
    "",
    "---",
    "Continue the task while preserving confirmed decisions and constraints. If new information conflicts with this context, explain the conflict and ask before changing project state."
  ];
  return lines.join("\n");
}
