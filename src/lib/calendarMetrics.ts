import type { EngineEvent } from "../components/calendar/engines/types";

export const classMeeting = (e: EngineEvent) => !!e.plannerCourse || e.id.startsWith("class:");

type Range = [number, number];
function merged(ranges: Range[]) {
  const result: Range[] = [];
  for (const [a, b] of ranges.sort((x, y) => x[0] - y[0])) {
    if (!(b > a)) continue;
    const last = result.at(-1);
    if (last && a <= last[1]) last[1] = Math.max(b, last[1]);
    else result.push([a, b]);
  }
  return result;
}
const length = (spans: Range[]) => merged(spans).reduce((sum, [a, b]) => sum + b - a, 0);

export function calendarMetrics(rows: EngineEvent[], start: Date, end: Date) {
  const courses = new Set<string>(),
    meetings = new Set<string>();
  const busy: Range[] = [],
    lectures: Range[] = [];
  let totalEvents = 0;
  for (const e of rows) {
    if (e.id.startsWith("task_")) continue;
    const a = Math.max(+start, Date.parse(e.startTime)),
      b = Math.min(+end, Date.parse(e.endTime));
    if (!(b > a)) continue;
    if (classMeeting(e)) {
      const key = e.title.trim().toLowerCase() + "|" + a + "|" + b;
      if (meetings.has(key)) continue;
      meetings.add(key);
      courses.add(e.plannerCourse || e.id.slice(0, -11));
      lectures.push([a, b]);
    } else totalEvents++;
    busy.push([a, b]);
  }
  return {
    totalClasses: courses.size,
    meetings: meetings.size,
    totalEvents,
    totalHours: length(lectures) / 3600000,
    busyPercentage: Math.round((100 * length(busy)) / (+end - +start)),
  };
}

// Only offer internal gaps between real meetings. Other commitments (including
// days that start with an overnight shift) can split or eliminate a gap.
export function classGaps(rows: EngineEvent[], date: Date) {
  const start = new Date(date);
  start.setHours(0, 0, 0, 0);
  const end = new Date(start);
  end.setDate(end.getDate() + 1);
  const spans: Range[] = [],
    classes: Range[] = [];
  const minutes = (n: number) => new Date(n).getHours() * 60 + new Date(n).getMinutes();
  for (const e of rows) {
    const a = Math.max(+start, Date.parse(e.startTime)),
      b = Math.min(+end, Date.parse(e.endTime));
    if (!(b > a) || (e.allDay && e.id.startsWith("task_"))) continue;
    const span: Range = [minutes(a), b === +end ? 1440 : minutes(b)];
    spans.push(span);
    if (classMeeting(e)) classes.push(span);
  }
  if (classes.length < 2) return [];
  const low = Math.min(...classes.map((c) => c[0])),
    high = Math.max(...classes.map((c) => c[1]));
  const gaps = [];
  let cursor = low;
  for (const [a, b] of merged(spans)) {
    if (a >= high) break;
    if (a - cursor >= 30) gaps.push({ start: cursor, end: a });
    cursor = Math.max(b, cursor);
  }
  return gaps;
}
