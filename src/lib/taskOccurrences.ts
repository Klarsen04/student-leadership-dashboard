import dayjs from "dayjs";
import utc from "dayjs/plugin/utc.js";
import timezone from "dayjs/plugin/timezone.js";
dayjs.extend(utc);
dayjs.extend(timezone);

// Use the original due date as the anchor. UTC here is a calendar for counting
// days, so a 23-hour Sunday still counts as one day. Restore local time last.
export function taskOccurrences(
  recurrence: string,
  anchor: Date,
  zone: string,
  today = new Date(),
  days = 7
) {
  const untimed = anchor.toISOString().endsWith("T00:00:00.000Z");
  const wall = untimed ? dayjs.utc(anchor) : dayjs(anchor).tz(zone);
  const first = dayjs.utc(wall.format("YYYY-MM-DD"));
  const start = dayjs.utc(dayjs(today).tz(zone).format("YYYY-MM-DD"));
  const rows: { key: string; dueDate: Date }[] = [];
  for (let i = 0; i < days; i++) {
    const d = start.add(i, "day");
    const elapsed = d.diff(first, "day");
    // The parent card already represents the first deadline.
    if (elapsed <= 0) continue;
    const matches =
      recurrence === "daily" ||
      (recurrence === "weekdays" && d.day() > 0 && d.day() < 6) ||
      (recurrence === "weekly" && elapsed % 7 === 0) ||
      (recurrence === "biweekly" && elapsed % 14 === 0) ||
      (recurrence === "monthly" && d.date() === first.date());
    if (!matches) continue;
    const key = d.format("YYYY-MM-DD");
    const dueDate = untimed
      ? d.toDate()
      : dayjs.tz(key + "T" + wall.format("HH:mm"), zone).toDate();
    if (!untimed && dueDate.toISOString().endsWith("T00:00:00.000Z")) dueDate.setUTCMilliseconds(1);
    rows.push({ key, dueDate });
  }
  return rows;
}
