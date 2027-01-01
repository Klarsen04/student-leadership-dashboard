// Only planner text and scheduling controls belong in local drafts. Never
// serialize the full planner, uploaded syllabi or arbitrary form fields.
const fields = [
  "title",
  "detail",
  "date",
  "time",
  "end",
  "until",
  "tag",
  "course",
  "term",
  "newCourse",
  "priority",
  "link",
  "repeat",
  "stop",
  "flyer",
];
const lifetime = 7 * 24 * 60 * 60 * 1000;

const prefix = (owner) => "leadora:draft:v1:" + encodeURIComponent(owner) + ":";

export function draftKey(owner, type, id) {
  if (!owner || !["Assignment", "RA duty"].includes(type)) return null;
  return prefix(owner) + [type, id || "new"].map(encodeURIComponent).join(":");
}

export function draftSource(item) {
  if (!item.id) return "";
  // Preserve the fingerprints of drafts saved before flyers were supported.
  const keys = fields.filter((k) => k !== "flyer" || item.flyer);
  return JSON.stringify([...keys.map((k) => item[k] ?? ""), !!item.done]);
}

export function snapshot(form, days, source) {
  const values = {};
  for (const key of fields) {
    const value = form.get(key);
    if (typeof value === "string") values[key] = value;
  }
  return { values, days, done: form.has("done"), source, saved: Date.now() };
}

export function readDraft(storage, key) {
  const raw = storage.getItem(key);
  if (!raw) return null;
  let draft;
  try {
    draft = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!draft || !Number.isFinite(draft.saved)) return null;
  if (Date.now() - draft.saved > lifetime) {
    storage.removeItem(key);
    return null;
  }
  if (
    !draft.values ||
    typeof draft.source !== "string" ||
    !Object.entries(draft.values).every(([k, v]) => fields.includes(k) && typeof v === "string") ||
    typeof draft.done !== "boolean" ||
    !Array.isArray(draft.days) ||
    !draft.days.every((n) => Number.isInteger(n) && n >= 0 && n <= 6)
  )
    return null;
  return draft;
}

// Also expire drafts for records that were deleted on another device and
// will never be opened here again. Don't inspect another account's drafts.
export function expireDrafts(storage, owner) {
  if (!owner) return;
  const scope = prefix(owner);
  for (let i = storage.length - 1; i >= 0; i--) {
    const key = storage.key(i);
    if (key?.startsWith(scope) && !readDraft(storage, key)) storage.removeItem(key);
  }
}
