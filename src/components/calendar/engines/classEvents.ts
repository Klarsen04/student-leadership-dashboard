// Shared helper: expand recurring weekly classes into concrete EngineEvents so
// every engine can render classes the same way it renders events. Engines only
// natively understand dated events; a class ("Mon/Wed 10:00–10:50") is expanded
// into one event per matching weekday across the visible range.

import type { EngineClass, EngineEvent, EngineView } from "./types";

// A `days` entry may be a single weekday ("Mon", "Wednesday") OR a multi-day
// preset the class form emits ("MWF", "TuTh", "MW"). Map every token the UI can
// produce to the concrete weekday indices (0 = Sun … 6 = Sat) it represents.
const DAY_TOKEN_TO_INDICES: Record<string, number[]> = {
  // Presets from the "Add Class" form
  mwf: [1, 3, 5],
  tuth: [2, 4],
  tth: [2, 4],
  mw: [1, 3],
  tuthf: [2, 4, 5],
  mtwthf: [1, 2, 3, 4, 5],
  daily: [1, 2, 3, 4, 5],
  // Single weekdays (long + short spellings)
  sun: [0], sunday: [0],
  mon: [1], monday: [1],
  tue: [2], tues: [2], tuesday: [2],
  wed: [3], weds: [3], wednesday: [3],
  thu: [4], thur: [4], thurs: [4], thursday: [4],
  fri: [5], friday: [5],
  sat: [6], saturday: [6],
};

function dayIndices(day: string): number[] {
  const key = day.trim().toLowerCase();
  return DAY_TOKEN_TO_INDICES[key] ?? [];
}

export function classesToEvents(classes: EngineClass[], currentDate: Date, view: EngineView) {
  const start = new Date(currentDate);
  start.setHours(0, 0, 0, 0);
  if (view === "month") start.setDate(1);
  if (view !== "day") start.setDate(start.getDate() - ((start.getDay()+6)%7));
  const days = { day:1, "5day":5, week:7, month:42 };
  return classOccurrences(classes, start, days[view]);
}

export function classOccurrences(classes: EngineClass[], start: Date, days: number): EngineEvent[] {
  if (!classes.length) return [];
  const out: EngineEvent[] = [];

  for (let offset = 0; offset < days; offset++) {
    const day = new Date(start);
    day.setDate(start.getDate() + offset);
    const wd = day.getDay();

    for (const cls of classes) {
      const matches = cls.days.some((d) => dayIndices(d).includes(wd));
      if (!matches) continue;

      // Respect the optional term window: skip days outside [startDate, endDate].
      const dayKey = [day.getFullYear(), String(day.getMonth()+1).padStart(2,"0"), String(day.getDate()).padStart(2,"0")].join("-");
      if (cls.startDate && dayKey < cls.startDate) continue;
      if (cls.endDate && dayKey > cls.endDate) continue;

      const [sh, sm] = cls.startTime.split(":").map(Number);
      const [eh, em] = cls.endTime.split(":").map(Number);
      if (Number.isNaN(sh) || Number.isNaN(eh)) continue;

      const startTime = new Date(day);
      startTime.setHours(sh, sm || 0, 0, 0);
      const endTime = new Date(day);
      endTime.setHours(eh, em || 0, 0, 0);

      out.push({
        // stable per-day id so drag/click handlers can ignore class instances
        id: `class:${cls.id}:${dayKey}`,
        title: cls.title,
        startTime: startTime.toISOString(),
        endTime: endTime.toISOString(),
        category: `__class__:${cls.color}`, // marker so getColor can pick the class color
        role: "Class",
        location: cls.location || null,
        isLed: false,
        description: cls.professor ? `${cls.professor}` : undefined,
      });
    }
  }

  return out;
}

/** True if an EngineEvent id refers to an expanded class instance. */
export function isClassEvent(id: string): boolean {
  return id.startsWith("class:");
}

/** Extract the original class id from an expanded instance id ("class:<id>:<date>"). */
export function classIdFromEventId(id: string): string | null {
  if (!isClassEvent(id)) return null;
  // ids look like "class:<classId>:<YYYY-MM-DD>"; classId is the middle segment
  const rest = id.slice("class:".length);
  const lastColon = rest.lastIndexOf(":");
  return lastColon === -1 ? rest : rest.slice(0, lastColon);
}

/**
 * Resolve a clicked engine-event id back to its source EngineClass, if it is an
 * expanded class instance. Engines call this in their click handler so tapping a
 * class opens the class editor (like the classic view).
 */
export function findClassForEventId(
  id: string,
  classes: EngineClass[]
): EngineClass | null {
  const classId = classIdFromEventId(id);
  if (!classId) return null;
  return classes.find((c) => c.id === classId) ?? null;
}
