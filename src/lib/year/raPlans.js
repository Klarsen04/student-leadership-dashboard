const invalid = "Choose a Leadora RA plans v1 file with valid titles, dates and times.";
export const planLimit = 6 * 1024 * 1024;

function check(ok) {
  if (!ok) throw new Error(invalid);
}

function text(value, limit) {
  check(typeof value === "string" && value.trim() && value.length <= limit);
  return value.trim();
}

function validDate(value) {
  return (
    typeof value === "string" &&
    /^\d{4}-\d\d-\d\d$/.test(value) &&
    Number.isFinite(Date.parse(value)) &&
    new Date(value).toISOString().slice(0, 10) === value
  );
}

// Only planner fields are copied. Preview pictures never enter the save payload.
export function readPlans(raw) {
  let file;
  try {
    file = JSON.parse(raw);
  } catch {
    throw new Error(invalid);
  }
  check(file?.format === "leadora-ra-v1" && Array.isArray(file.plans));
  check(file.plans.length && file.plans.length <= 40);
  return file.plans.map((entry) => {
    check(["Board", "Program"].includes(entry?.type));
    const title = text(entry.title, 120);
    const detail = text(entry.detail, 2000);
    const image = entry.preview ?? "";
    check(typeof image === "string" && image.length <= 700000 && /^[A-Za-z0-9+/]*={0,2}$/.test(image));
    const dates = entry.dates ?? [];
    check(Array.isArray(dates) && dates.length <= 12);
    const items = dates.map((row) => {
      check(validDate(row?.date));
      if (row.program === true) {
        const valid = (t) => typeof t === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(t);
        check(entry.type === "Program" && valid(row.time) && valid(row.end) && row.end > row.time);
        return {
          kind: "RA duty", tag: "Program", title, date: row.date,
          time: row.time, end: row.end, detail,
        };
      }
      return { kind: "Task", title: text(row.label, 70) + " · " + title, date: row.date };
    });
    return { type: entry.type, title, detail, image, items, alternate: entry.alternate === true };
  });
}

export const planTitle = (plan) => "RA " + plan.type + " · " + plan.title;

export function newDates(items, existing) {
  const key = (i) => [i.date, i.title.trim().toLowerCase()].join("|");
  const known = new Set(existing.map(key));
  return items.filter((i) => {
    if (known.has(key(i))) return false;
    known.add(key(i));
    return true;
  });
}
