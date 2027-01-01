import { addDays, format, isToday } from "date-fns";
import { ChevronRight, Plus } from "lucide-react";
import { classMeeting } from "@/lib/calendarMetrics";
import { dayKey } from "@/lib/schedule";
import type { EngineEvent } from "./engines/types";

type Props = {
  start: Date;
  end: Date;
  items: EngineEvent[];
  onOpen: (item: EngineEvent) => void;
  onAdd: (day: Date) => void;
};

// Use day boundaries in the viewer's zone, including on 23- and 25-hour days.
// A task is a deadline, so its visual grid duration never creates a second row.
export function Agenda({ start, end, items, onOpen, onAdd }: Props) {
  const days = new Map<string, { day: Date; rows: EngineEvent[] }>();
  for (let d = start; d < end; d = addDays(d, 1)) {
    days.set(dayKey(d), { day: d, rows: [] });
  }
  for (const item of items) {
    const from = new Date(item.startTime);
    const until = new Date(item.endTime);
    let d = from < start ? start : new Date(from.getFullYear(), from.getMonth(), from.getDate());
    while (d < end && d < until) {
      days.get(dayKey(d))?.rows.push(item);
      if (item.id.startsWith("task_")) break;
      d = addDays(d, 1);
    }
  }
  const populated = [...days.values()].filter(({ rows }) => rows.length);
  if (!populated.length) {
    return (
      <div className="rounded-2xl bg-white px-4 py-7 text-center border border-black/10">
        <p className="font-semibold">Nothing scheduled in this view</p>
        <p className="text-sm text-black/65 mt-1">Choose a date above to add an event.</p>
      </div>
    );
  }
  return (
    <div aria-label="Agenda" role="region" className="space-y-3">
      {populated.map(({ day, rows }) => (
        <section key={dayKey(day)} className="rounded-2xl bg-white border border-black/10 px-4">
          <div className="flex justify-between items-center gap-2">
            <h2 className="font-semibold text-[15px]">
              {isToday(day) ? "Today" : format(day, "EEEE")}, {format(day, "MMM d")}
            </h2>
            <button
              className="size-11 grid place-items-center text-violet-800 -mr-2"
              aria-label={"Add event on " + format(day, "MMMM d")}
              onClick={() => onAdd(day)}
            >
              <Plus className="size-5" aria-hidden="true" />
            </button>
          </div>
          {rows
            .sort(
              (a, b) =>
                Number(!!b.allDay) - Number(!!a.allDay) ||
                +new Date(a.startTime) - +new Date(b.startTime)
            )
            .map((item) => {
              const task = item.id.startsWith("task_");
              const from = new Date(item.startTime);
              const until = new Date(item.endTime);
              const time = (d: Date) => format(d, "h:mm a");
              const label = item.allDay
                ? "All day"
                : task
                  ? "Due " + time(from)
                  : (from < day ? "Continues" : time(from)) +
                    " – " +
                    (until > addDays(day, 1) ? format(until, "MMM d, h:mm a") : time(until));
              const type = task
                ? "Task"
                : classMeeting(item)
                  ? "Class"
                  : item.role === "RA"
                    ? "RA duty"
                    : "Event";
              return (
                <button
                  key={item.id}
                  id={task ? 'agenda-' + item.id : undefined}
                  onClick={() => onOpen(item)}
                  className="text-left flex w-full items-center gap-3 border-t border-black/10 py-3"
                >
                  <span
                    aria-hidden="true"
                    className={`w-1.5 h-10 rounded-full shrink-0 ${task ? "bg-violet-400" : type === "Class" ? "bg-teal-500" : "bg-amber-400"}`}
                  />
                  <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">
                    <span className="block font-semibold text-sm">{item.title}</span>
                    <span className="block text-[13px] text-black/70">
                      {type} · {label}
                      {item.location ? " · " + item.location : ""}
                    </span>
                  </span>
                  <ChevronRight aria-hidden="true" className="size-4 text-black/55 shrink-0" />
                </button>
              );
            })}
        </section>
      ))}
    </div>
  );
}
