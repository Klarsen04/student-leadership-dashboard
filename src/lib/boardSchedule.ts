import type { EngineEvent } from "../components/calendar/engines/types";

type EventRow = Pick<
  EngineEvent,
  "id" | "title" | "startTime" | "endTime" | "role" | "category" | "allDay"
>;
export type Block = {
  id: string;
  sourceId: string;
  title: string;
  start: number;
  end: number;
};

export function blockStatus(block: Block, now: number) {
  if (now >= block.end) return "done";
  if (now >= (block.start + block.end) / 2) return "in_progress";
  return "todo";
}

// Wall-clock times for rounds, elapsed time for status across clock changes.
const at = (date: Date, hour: number, days = 0) =>
  new Date(date.getFullYear(), date.getMonth(), date.getDate() + days, hour).getTime();

export function boardBlocks(events: EventRow[], day: string, roundMinutes: number): Block[] {
  const midnight = new Date(day + "T00:00");
  const tomorrow = at(midnight, 0, 1);
  const blocks: Block[] = [];
  const duration =
    Number.isInteger(roundMinutes) && roundMinutes > 0 && roundMinutes <= 45 ? roundMinutes : 15;
  const seen = new Set<string>();
  for (const event of events) {
    const date = new Date(event.startTime);
    const start = +date,
      end = Date.parse(event.endTime);
    if (!(start < end && start < tomorrow && end > +midnight) || event.allDay || seen.has(event.id))
      continue;
    const finish = new Date(end);
    if (
      start === at(date, 0) &&
      (end === at(finish, 0) || (finish.getHours() === 23 && finish.getMinutes() === 59))
    )
      continue;
    seen.add(event.id);
    const block = { sourceId: event.id, id: event.id, title: event.title, start, end };
    blocks.push(block);
    const long = end === at(date, 17, 1);
    const overnight = long || end === at(date, 9, 1);
    const duty = event.role === "RA" || /\b(RA|duty)\b/i.test(event.category + " " + event.title);
    // Some older overnight duty imports use just the resident assistant's name.
    const legacy = overnight && !event.role && event.category === "Personal";
    if (start !== at(date, 17) || (!legacy && !duty) || !(overnight || end === at(date, 22)))
      continue;
    if (!/duty/i.test(event.title)) block.title = "RA duty · " + event.title;
    function add(hour: number, minutes: number, title: string, match: RegExp) {
      const time = at(date, hour);
      if (time < +midnight || time >= tomorrow || time >= end) return;
      // Prefer existing calendar rows, including a round with an edited duration.
      if (
        events.some(
          (e) =>
            match.test(e.title) &&
            Date.parse(e.startTime) >= time &&
            Date.parse(e.startTime) < time + 3600000
        )
      )
        return;
      blocks.push({
        id: event.id + "/" + hour,
        sourceId: event.id,
        title,
        start: time,
        end: Math.min(end, time + minutes * 60000),
      });
    }
    add(20, 120, "RA office hours", /\boffice hours?\b/i);
    add(22, duration, "RA rounds", /\brounds?\b/i);
    add(23, duration, "RA rounds", /\brounds?\b/i);
    if (long) add(24, duration, "RA rounds", /\brounds?\b/i);
  }
  return blocks.sort((a, b) => a.start - b.start);
}
