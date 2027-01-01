import type { EngineEvent } from "@/components/calendar/engines/types";

// Use local calendar boundaries, including 23- and 25-hour days.
export function dayAgenda(events: EngineEvent[], date: Date, now: Date) {
  const start = new Date(date);
  start.setHours(0, 0, 0, 0);
  const end = new Date(start);
  end.setDate(end.getDate() + 1);
  const rows = events
    .filter((e) => Date.parse(e.startTime) < +end && Date.parse(e.endTime) > +start)
    .sort((a, b) => Date.parse(a.startTime) - Date.parse(b.startTime));
  const next = rows.find((e) => !e.allDay && Date.parse(e.startTime) > +now);
  const current = rows.filter(
    (e) => !e.allDay && Date.parse(e.startTime) <= +now && Date.parse(e.endTime) > +now
  );
  // A round, class or review during a long duty should be visible first.
  const active = current.sort((a, b) => Date.parse(a.endTime) - Date.parse(b.endTime))[0];
  return { rows, next, active };
}
