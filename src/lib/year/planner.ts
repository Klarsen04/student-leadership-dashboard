export type Kind = "Task" | "Assignment" | "Event" | "RA duty" | "Class";
export type Item = {
  id: string;
  title: string;
  kind: Kind;
  date: string;
  time?: string;
  end?: string;
  until?: string;
  course?: string;
  detail?: string;
  link?: string;
  flyer?: string;
  notionId?: string;
  notionDone?: boolean;
  notionStatus?: "todo" | "in_progress" | "missed" | "done";
  notionCourse?: string;
  studyRef?: string;
  autoStudy?: boolean;
  notionDue?: string;
  done?: boolean;
  priority?: string;
  series?: string;
  tag?: string;
  file?: string;
};
export type Course = {
  id: string;
  title: string;
  code: string;
  term: string;
  teacher?: string;
  detail?: string;
  color: string;
};
export type Doc = { id: string; title: string; course: string; size: number; date: string };
export type Goal = {
  id: string;
  title: string;
  travel?: boolean;
  target: number;
  unit: string;
  date: string;
  detail?: string;
  entries: { id: string; date: string; value: number; note: string }[];
};
export type Habit = { id: string; title: string; dates: string[] };
export type Note = { id: string; title: string; detail: string; date: string; flyer?: string };
export type Data = {
  items: Item[];
  courses: Course[];
  files: Doc[];
  goals: Goal[];
  habits: Habit[];
  notes: Note[];
  name: string;
  weekStart: number;
};
export const empty: Data = {
  items: [],
  courses: [],
  files: [],
  goals: [],
  habits: [],
  notes: [],
  name: "",
  weekStart: 0,
};
export const kinds: Kind[] = ["Task", "Event", "Assignment", "Class", "RA duty"];
export const tones: Record<string, string> = {
  Task: "purple",
  Event: "peach",
  Assignment: "purple",
  Class: "blue",
  "RA duty": "green",
};
export const uid = () => crypto.randomUUID();
export const pad = (n: number) => String(n).padStart(2, "0");
export const iso = (d: Date) =>
  [d.getFullYear(), pad(d.getMonth() + 1), pad(d.getDate())].join("-");
export const day = (s: string) => new Date(s + "T12:00:00");
export const add = (s: string, n: number) => {
  const d = day(s);
  d.setDate(d.getDate() + n);
  return iso(d);
};
export const month = (s: string, n = 0) => {
  const d = day(s);
  d.setDate(1);
  d.setMonth(d.getMonth() + n);
  return iso(d);
};
export function weeks(s: string, start: number) {
  const first = add(s, -((day(s).getDay() - start + 7) % 7));
  return Array.from({ length: 7 }, (_, i) => add(first, i));
}
export const fmt = (
  s: string,
  format: Intl.DateTimeFormatOptions = { month: "short", day: "numeric" }
) => (s ? day(s).toLocaleDateString("en-US", format) : "");
export const longDay = (s: string) =>
  fmt(s, { weekday: "long", month: "long", day: "numeric", year: "numeric" });
export const monthName = (s: string) => fmt(s, { month: "long", year: "numeric" });
export function cells(s: string, start: number) {
  const first = weeks(month(s), start)[0],
    last = weeks(add(month(s, 1), -1), start)[6];
  const result: string[] = [];
  for (let d = first; d <= last; d = add(d, 1)) result.push(d);
  return result;
}
export const current = () => iso(new Date());
export const initial = (d: string) =>
  d < "2027-01-01" ? "2027-01-01" : d > "2027-12-31" ? "2027-12-31" : d;
export const hm = (s?: string) =>
  s ? (+s.slice(0, 2) % 12 || 12) + s.slice(2, 5) + (+s.slice(0, 2) < 12 ? " AM" : " PM") : "";
export const ordered = (list: Item[]) =>
  [...list].sort((x, y) =>
    (x.date + (x.time || "00:00")).localeCompare(y.date + (y.time || "00:00"))
  );
export const onDay = (x: Item, d: string) => x.date <= d && (x.until || x.date) >= d;
export const money = (v: number) =>
  v.toLocaleString("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 2,
    minimumFractionDigits: 0,
  });
export const sum = (g: Goal) => Math.round(g.entries.reduce((n, x) => n + x.value, 0) * 100) / 100;
export const series = (item: Item, repeat: string, stop: string, days: number[]) => {
  if (!repeat) return [item];
  const result: Item[] = [];
  const key = uid();
  for (let d = item.date; d <= stop && d <= add(item.date, 366); d = add(d, 1)) {
    if (repeat === "Weekly" && !days.includes(day(d).getDay())) continue;
    if (repeat === "Monthly" && d.slice(-2) !== item.date.slice(-2)) continue;
    result.push({
      ...item,
      date: d,
      series: key,
      id: uid(),
      until: item.until && item.until > item.date ? add(d, 1) : "",
    });
  }
  return result;
};
export function calendarFile(items: Item[]) {
  const escape = (s: string) =>
    s
      .replace(/\\/g, "\\\\")
      .replace(/\r?\n/g, "\\n")
      .replace(/[,;]/g, (m) => "\\" + m);
  const stamp = new Date().toISOString().replace(/[-:]/g, "").slice(0, 15) + "Z";
  const val = (d: string, t?: string) =>
    (t ? ":" : ";VALUE=DATE:") + d.replace(/-/g, "") + (t ? "T" + t.replace(":", "") + "00" : "");
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Leadora//Planner//EN",
    "CALSCALE:GREGORIAN",
  ];
  for (const x of items) {
    lines.push(
      "BEGIN:VEVENT",
      "UID:" + x.id + "@leadora",
      "DTSTAMP:" + stamp,
      "SUMMARY:" + escape(x.title),
      "DTSTART" + val(x.date, x.time)
    );
    if (!x.time) lines.push("DTEND" + val(add(x.until || x.date, 1)));
    else if (x.end) lines.push("DTEND" + val(x.until || x.date, x.end));
    lines.push(
      "DESCRIPTION:" + escape([x.kind, x.detail, x.link].filter(Boolean).join("\n")),
      "END:VEVENT"
    );
  }
  return [...lines, "END:VCALENDAR", ""].join("\r\n");
}
