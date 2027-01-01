const day = 86400000;

type ScheduleTask = {
  status: string;
  dueDate: Date | null;
  description: string | null;
  role: string;
};

// Only the desktop sidebar needs history. Preserve the original ordering of
// open tasks and let the browser interpret timed vs date-only deadlines.
export function calendarSidebar<T extends ScheduleTask>(
  tasks: T[],
  from: number,
  to: number,
  sidebarDay: string
) {
  const today = Date.parse(sidebarDay + "T00:00:00Z");
  const dates = new Set<string>();
  let count = 0;
  const open = [];
  for (const task of tasks) {
    const due = task.dueDate;
    if (task.status === "done") {
      count++;
      // One extra day on each side covers local midnight, including DST.
      // The streak ends yesterday, independent of the period being viewed.
      if (due && +due >= today - 31 * day && +due < today + day) {
        dates.add(due.toISOString());
      }
      continue;
    }
    if (due && +due >= from - day && +due < to + day) {
      // Keep descriptions and roles available for display and exports.
      open.push(task);
    } else {
      const { description, role, ...summary } = task;
      open.push(summary);
    }
  }
  return { tasks: open, completed: { count, dates: [...dates] } };
}
