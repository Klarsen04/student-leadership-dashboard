import type { Item } from "./year/planner";
import type { EngineClass, EngineEvent } from "@/components/calendar/engines/types";
import type { SettingSpec } from "./synced-setting";

export type ClassBlock = EngineClass & { calendar?: string };
export const CLASSES: SettingSpec<ClassBlock[]> = {
  key: "leadership-os-classes",
  fallback: [],
  revive: (raw) =>
    Array.isArray(raw)
      ? raw
          .filter((c) => c && Array.isArray(c.days) && c.startTime && c.endTime)
          .map((c) => ({ ...c, calendar: c.calendar || "Personal" }))
      : null,
};

const pad = (n: number) => String(n).padStart(2, "0");
export const dayKey = (d: Date) =>
  [d.getFullYear(), pad(d.getMonth() + 1), pad(d.getDate())].join("-");
const clock = (d: Date) => pad(d.getHours()) + ":" + pad(d.getMinutes());
export function validDay(value: string | null): value is string {
  return !!value && /^\d{4}-\d\d-\d\d$/.test(value) && dayKey(new Date(value + "T12:00")) === value;
}

// Keep dates chosen in the calendar or opened from Tasks. Otherwise follow
// the device's local day, including on either side of the planner year.
export function plannerDate(requested: string | null, today = dayKey(new Date())) {
  return validDay(requested) ? requested : today;
}

// Task Tape historically stored a date with no time as midnight UTC.
// Keep that date on the user's calendar even west of Greenwich.
export const dateOnly = (s: string) => s.length === 10 || s.endsWith("T00:00:00.000Z");
export const taskDay = (s: string) => (dateOnly(s) ? s.slice(0, 10) : dayKey(new Date(s)));
export const taskTime = (s: string) => (dateOnly(s) ? "" : clock(new Date(s)));
export const deadline = (s: string) =>
  dateOnly(s) ? new Date(s.slice(0, 10) + "T23:59:59.999") : new Date(s);
export function isOverdue(task: { status: string; dueDate?: string | null }, now = Date.now()) {
  return task.status !== "done" && !!task.dueDate && deadline(task.dueDate).getTime() < now;
}

type BoardTask = { dueDate?: string | null; status: string };

export function onTaskBoard(task: BoardTask, day: string, today: string, now = Date.now()) {
  return !task.dueDate || taskDay(task.dueDate) === day || (day === today && isOverdue(task, now));
}

// Retain the checklist under its parent, but give a dated item a card of
// its own when its parent is absent from the board opened by a deep link.
export function showTaskCard(
  task: BoardTask,
  parent: BoardTask | undefined,
  day: string,
  today: string,
  now = Date.now()
) {
  if (!onTaskBoard(task, day, today, now)) return false;
  return !parent || (!!task.dueDate && !onTaskBoard(parent, day, today, now));
}

export function taskInstant(day: string, time: string) {
  if (!day || !time) return day;
  const iso = new Date(day + "T" + time).toISOString();
  // Reserve the historical date-only marker, even for an explicit midnight UTC.
  return dateOnly(iso) ? iso.replace(".000Z", ".001Z") : iso;
}
export function taskHref(id: string, due?: string | null) {
  return (
    "/tasks?date=" + (due ? taskDay(due) : dayKey(new Date())) + "&edit=" + encodeURIComponent(id)
  );
}

type DueTask = {
  id: string;
  title: string;
  dueDate: string | null;
  priority: string;
  status: string;
  description?: string | null;
  role?: string;
};
// Calendar displays only dated, unfinished tasks. Link to the same local
// day and identifier as the agenda row, even for a late-night deadline.
export function taskCalendarHref(task: Pick<DueTask, "id" | "dueDate" | "status">) {
  if (!task.dueDate || task.status === "done") return null;
  return (
    "/calendar?view=day&date=" +
    taskDay(task.dueDate) +
    "&event=" +
    encodeURIComponent("task_" + task.id)
  );
}

export function taskBlock(t: DueTask): EngineEvent {
  const due = t.dueDate!;
  const allDay = dateOnly(due);
  const start = allDay ? new Date(taskDay(due) + "T00:00") : new Date(due);
  return {
    id: "task_" + t.id,
    title: isOverdue(t) ? "Overdue · " + t.title : t.title,
    category: "Personal",
    role: t.role || "",
    description: t.description || undefined,
    location: null,
    isLed: false,
    allDay,
    startTime: start.toISOString(),
    endTime: (allDay ? deadline(due) : new Date(+start + 15 * 60000)).toISOString(),
  };
}
export type ScheduleItem = Item & { source: "calendar" | "tasks" | "class"; href: string };
export function eventItem(e: EngineEvent): ScheduleItem {
  const start = new Date(e.startTime),
    end = new Date(e.endTime);
  const date = dayKey(start),
    until = dayKey(end);
  const cls = e.id.startsWith("class:");
  const allDay = e.allDay || (clock(start) === "00:00" && clock(end) === "23:59");
  return {
    id: e.id,
    title: e.title,
    date,
    until,
    time: allDay ? "" : clock(start),
    end: allDay ? "" : clock(end),
    detail: [e.location, e.description].filter(Boolean).join(" · "),
    kind: cls ? "Class" : e.role === "RA" ? "RA duty" : "Event",
    tag: cls ? "Class" : e.role || e.category,
    source: cls ? "class" : "calendar",
    href: "/calendar?date=" + date + "&view=day&event=" + encodeURIComponent(e.id),
  };
}

// Never copy these rows into the planner document. A scheduled item has one
// owner for edits, deletion, recurrence and its original metadata.
export function scheduleItems(
  tasks: DueTask[],
  events: EngineEvent[],
  linked: Set<string>,
  year: string,
  { from, through } = { from: year + "-01-01", through: year + "-12-31" }
) {
  const rows: ScheduleItem[] = [];
  for (const t of tasks) {
    if (!t.dueDate || linked.has(t.id)) continue;
    const date = taskDay(t.dueDate);
    if (date < from || date > through) continue;
    rows.push({
      id: t.id,
      title: t.title,
      date,
      time: taskTime(t.dueDate),
      kind: "Task",
      done: t.status === "done",
      detail: t.description || "",
      tag: t.status === "in_progress" ? "In progress" : "Task",
      priority: t.priority[0].toUpperCase() + t.priority.slice(1),
      source: "tasks",
      href: taskHref(t.id, t.dueDate),
    });
  }
  for (const e of events) {
    if (linked.has(e.id)) continue;
    const item = eventItem(e);
    if (item.date <= through && item.until! >= from) rows.push(item);
  }
  return rows;
}
