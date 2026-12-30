// The original Task and Event remain authoritative if changed in another view.
import { iso, pad } from "./planner";
const clock = (d) => pad(d.getHours()) + ":" + pad(d.getMinutes());
export function mergeLinks(data, links) {
  if (!data?.items) return data;
  return {
    ...data,
    items: data.items.flatMap((x) => {
      const r = links[x.id];
      if (!r) return [];
      const item = { ...x, title: r.title, detail: r.description || "" };
      const isTask = "dueDate" in r;
      const start = isTask ? r.dueDate : r.startTime;
      if (isTask) {
        if (!start) return [];
        item.done = r.status === "done";
        item.priority = r.priority[0].toUpperCase() + r.priority.slice(1);
      }
      if (x.startISO !== start || (!isTask && x.endISO !== r.endTime)) {
        item.date = iso(new Date(start));
        item.time = clock(new Date(start));
        if (!isTask) {
          item.end = clock(new Date(r.endTime));
          item.until = iso(new Date(r.endTime));
        }
      }
      delete item.startISO;
      delete item.endISO;
      return [item];
    }),
  };
}
export function serializeItem(x) {
  const task = ["Task", "Assignment"].includes(x.kind);
  const start = new Date(x.date + "T" + (x.time || (task ? "23:59" : "00:00")));
  const end = x.end
    ? new Date((x.until || x.date) + "T" + x.end)
    : x.time
      ? new Date(start.getTime() + 3600000)
      : new Date((x.until || x.date) + "T23:59:59");
  return {
    ...x,
    detail: x.detail || "",
    ...(task ? { done: !!x.done, priority: x.priority || "Medium" } : {}),
    startISO: start.toISOString(),
    endISO: end.toISOString(),
  };
}
