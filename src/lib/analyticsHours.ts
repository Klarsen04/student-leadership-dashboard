type Entry = {
  category: string;
  role: string;
  startTime: Date;
  endTime: Date;
  actualMinutes: number | null;
};
type Span = [number, number];
const hours = (ms: number) => Math.round(ms / 36000) / 100;
function union(spans: Span[]) {
  const out: Span[] = [];
  for (const [a, b] of spans.sort((x, y) => x[0] - y[0])) {
    const last = out.at(-1);
    if (last && a <= last[1]) last[1] = Math.max(last[1], b);
    else out.push([a, b]);
  }
  return out;
}
const duration = (rows: Span[]) => rows.reduce((total, [a, b]) => total + b - a, 0);

// Use half-open bounds and round only after summing. A shift is coverage,
// while rounds and office hours inside it are active parts of that time.
export function calendarHours(events: Entry[], start: Date, until: Date, offset: number) {
  const totals: Record<string, number> = Object.create(null);
  const shifts: Span[] = [],
    active: Span[] = [];
  const clipped = events.flatMap((e) => {
    const a = Math.max(+start, +e.startTime),
      b = Math.min(+until, +e.endTime);
    if (!(b > a)) return [];
    const full = +e.endTime - +e.startTime;
    const ra = e.role === "RA";
    const shift = ra && full > 12 * 3600000;
    const elapsed =
      e.actualMinutes == null || shift
        ? b - a
        : (Math.max(0, e.actualMinutes) * 60000 * (b - a)) / full;
    if (shift) shifts.push([a, b]);
    else if (ra) active.push([a, Math.min(b, a + elapsed)]);
    return [{ a, b, elapsed, shift, ra, category: e.category || "Personal" }];
  });
  const covered = union(shifts);
  const counted: Span[] = [];
  for (const { a, b, elapsed, shift, ra, category } of clipped.sort(
    (x, y) => Number(y.shift) - Number(x.shift) || x.a - y.a
  )) {
    let contribution = elapsed;
    if (ra) {
      const end = Math.min(b, a + elapsed);
      contribution = end - a;
      for (const [s, t] of counted) contribution -= Math.max(0, Math.min(t, end) - Math.max(a, s));
      if (end > a) counted.splice(0, counted.length, ...union([...counted, [a, end]]));
    }
    if (contribution > 0) totals[category] = (totals[category] || 0) + contribution;
  }
  for (const key of Object.keys(totals)) totals[key] = hours(totals[key]);
  const coverageByDay: Record<string, number> = {};
  for (const [a, b] of covered) {
    for (let cursor = a; cursor < b;) {
      const local = new Date(cursor - offset * 60000);
      const key = local.toISOString().slice(0, 10);
      local.setUTCHours(24, 0, 0, 0);
      const next = Math.min(b, +local + offset * 60000);
      coverageByDay[key] = (coverageByDay[key] || 0) + next - cursor;
      cursor = next;
    }
  }
  for (const key in coverageByDay) coverageByDay[key] = hours(coverageByDay[key]);
  return {
    hoursByCalendar: totals,
    coverageHours: hours(duration(covered)),
    activeRAHours: hours(duration(union(active))),
    coverageByDay,
  };
}
