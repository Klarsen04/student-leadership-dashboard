// Prefer the saved pattern so holiday makeups don't invent extra weekdays.
// Older imports and manually added meetings still have dated Calendar entries.
export function courseMeetings(id, saved, items, today) {
  const rows = saved.filter((x) => x.id === id);
  const dated = items
    .filter((x) => x.kind === "Class" && x.course === id && x.time)
    .sort((a, b) => a.date.localeCompare(b.date) || a.time.localeCompare(b.time));
  const next = dated.find((x) => x.date >= today);
  const groups = new Map();
  for (const x of dated) {
    if (next && x.date < today) continue;
    if (
      x.series &&
      rows.some((r) => r.time === x.time && r.end === x.end && r.from <= x.date && r.to >= x.date)
    )
      continue;
    const key = [x.time, x.end, x.tag].join("|");
    if (!groups.has(key))
      groups.set(key, { days: [], time: x.time, end: x.end, remote: x.tag === "Online" });
    const days = groups.get(key).days;
    const d = new Date(x.date + "T12:00").getDay();
    if (!days.includes(d)) days.push(d);
  }
  return { rows: [...rows, ...groups.values()], next };
}
