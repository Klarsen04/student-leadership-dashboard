// Input is the selected day's ordered list. Keep gaps local to the view so
// they never become events, reminders or conflicts for the study scheduler.
import { isAssessment } from "./study.js";

const minutes = (t) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3));
const clock = (m) => [Math.floor(m / 60), m % 60].map((n) => String(n).padStart(2, "0")).join(":");

export function agendaRows(items, date) {
  const rows = [];
  let through = null;
  for (const x of items) {
    const deadline = x.kind === "Task" || x.kind === "Assignment";
    if (deadline && (!x.time || x.done || (!x.end && !isAssessment(x)))) {
      rows.push(x);
      continue;
    }
    const start = x.date < date ? 0 : minutes(x.time || "00:00");
    const end = x.until > date ? 1440 : x.end ? minutes(x.end) : x.time ? start + 60 : 1440;
    if (through !== null && start > through) {
      rows.push({ gap: true, time: clock(through), end: clock(start) });
    }
    rows.push(x);
    through = Math.max(through ?? 0, end);
  }
  return rows;
}
