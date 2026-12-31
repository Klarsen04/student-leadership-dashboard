export const studySettings = {
  key: "study-hours-v1",
  fallback: { from: "17:00", to: "21:00", days: [0, 1, 2, 3, 4, 5, 6], duration: 45, limit: 2 },
};

// Work in local calendar days, so a 6 pm study session stays at 6 pm across DST.
const pad = (n) => String(n).padStart(2, "0");
const time = (n) => pad(Math.floor(n / 60)) + ":" + pad(n % 60);
const minutes = (t) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
export function later(day, n) {
  const d = new Date(day + "T12:00");
  d.setDate(d.getDate() + n);
  return [d.getFullYear(), pad(d.getMonth() + 1), pad(d.getDate())].join("-");
}
const exam = (x) =>
  /\b(test|exam|quiz|midterm|finals?|assessment)\b/i.test(x.title + " " + (x.tag || ""));
const method = [
  "Recall key ideas without notes. Mark anything you can’t explain.",
  "Work through practice questions. Review each missed step.",
  "Do a timed review. Revisit the questions you missed.",
];
export function suggestStudy(items, config, now = new Date()) {
  const { start, from, to, duration, days, limit } = config;
  const last = later(start, 6);
  const proposals = [],
    missed = [];
  const used = new Set(items.map((x) => x.studyRef).filter(Boolean));
  const calendar = Array.from({ length: 7 }, (_, i) => {
    const date = later(start, i);
    const d = new Date(date + "T12:00");
    const open = days.includes(d.getDay());
    const busy = items.filter(
      (x) =>
        x.date <= date &&
        (x.until || x.date) >= date &&
        !(x.done && ["Assignment", "Task"].includes(x.kind))
    );
    const blocks = busy.flatMap((x) => {
      if (!x.time && ["Assignment", "Task"].includes(x.kind)) return [];
      const a = x.date < date ? 0 : minutes(x.time || "00:00");
      const b = (x.until || x.date) > date ? 1440 : x.end ? minutes(x.end) : x.time ? a + 60 : 1440;
      return [[a - 10, b + 10]];
    });
    const count = busy.filter((x) => x.studyRef).length;
    return { date, open, blocks, count };
  });
  function available(row) {
    if (!row.open || row.count >= limit) return null;
    for (let t = minutes(from); t + duration <= minutes(to); t += 15) {
      if (row.blocks.some(([a, b]) => t < b && t + duration > a)) continue;
      if (config.validSlot) {
        if (!config.validSlot(row.date, time(t), time(t + duration))) continue;
      } else {
        const stamp = new Date(row.date + "T" + time(t));
        if (stamp <= now || stamp.getHours() !== Math.floor(t / 60)) continue;
      }
      return t;
    }
    return null;
  }
  function book(x, key, title, detail, earliest, latest, preferred, exclude) {
    if (used.has(key)) return;
    const options = calendar
      .filter((row) => row.date >= earliest && row.date <= latest && !exclude.has(row.date))
      .map((row) => ({ row, at: available(row) }))
      .filter((o) => o.at !== null)
      .sort(
        (a, b) =>
          Math.abs(Date.parse(a.row.date) - Date.parse(preferred)) -
          Math.abs(Date.parse(b.row.date) - Date.parse(preferred))
      );
    if (!options.length) {
      missed.push(title);
      return;
    }
    const { row, at } = options[0];
    row.blocks.push([at - 10, at + duration + 10]);
    row.count++;
    exclude.add(row.date);
    used.add(key);
    proposals.push({
      title: title.slice(0, 500),
      kind: "Event",
      date: row.date,
      time: time(at),
      end: time(at + duration),
      tag: "Study",
      studyRef: key,
      detail: detail + " · " + x.title.slice(0, 400),
    });
  }
  const targets = items
    .filter(
      (x) =>
        (!config.targetId || config.targetId === x.id) &&
        !x.done &&
        !x.studyRef &&
        (x.kind === "Assignment" || exam(x)) &&
        x.date >= start &&
        x.date <= later(last, 7)
    )
    .sort((a, b) => a.date.localeCompare(b.date) || Number(exam(b)) - Number(exam(a)));
  for (const x of targets) {
    const test = exam(x),
      gap = test ? 7 : 3;
    if (x.date > later(last, gap)) continue;
    const tried = new Set(
      items.filter((t) => t.studyRef?.startsWith(x.id + "/")).map((t) => t.date)
    );
    const steps = test ? [6, 3, 1] : [2, 1];
    const ready = steps
      .map((n, i) => ({ i, date: later(x.date, -n) }))
      .filter((t) => t.date <= last);
    const before = config.sameDay ? x.date : later(x.date, -1);
    const count = calendar.filter(
      (row) =>
        row.date <= before &&
        row.date >= later(x.date, -gap) &&
        !tried.has(row.date) &&
        available(row) !== null
    ).length;
    const scheduled = items.filter((t) => t.studyRef?.startsWith(x.id + "/"));
    const pending = ready.filter((t) => !used.has(x.id + "/" + t.i));
    for (let n = count; n < pending.length; n++) missed.push(x.title);
    const selected = count ? pending.slice(-count) : [];
    let after = later(x.date, -gap);
    for (const [position, { i, date }] of selected.entries()) {
      // Leave a free day for each later stage, even with sparse availability.
      const possible = calendar.filter(
        (row) =>
          row.date >= after &&
          row.date <= before &&
          !tried.has(row.date) &&
          available(row) !== null &&
          scheduled.every((prev) =>
            Number(prev.studyRef.split("/").pop()) < i ? prev.date < row.date : row.date < prev.date
          )
      );
      const lastFree = possible[Math.max(0, possible.length - selected.length + position)];
      if (!lastFree) {
        missed.push(x.title);
        continue;
      }
      const action = test ? ["Recall", "Practice", "Review"][i] : ["Start", "Finish"][i];
      book(
        x,
        x.id + "/" + i,
        action + " · " + x.title,
        test
          ? method[i]
          : i
            ? "Check the rubric, proofread and submit."
            : "Read the instructions, outline your approach and start the first part.",
        possible[0].date,
        lastFree.date,
        date,
        tried
      );
      after = later(proposals[proposals.length - 1].date, 1);
    }
  }
  for (const x of items.filter(
    (x) => !config.targetId && x.kind === "Class" && !exam(x) && x.date >= start && x.date <= last
  )) {
    const first = calendar.find((row) => row.date === x.date);
    // Only review a class after it finishes.
    const blocks = first.blocks;
    first.blocks = [...blocks, [0, minutes(x.end || "23:59") + 10]];
    book(
      x,
      x.id + "/class",
      "Review · " + x.title,
      "Summarize the class from memory and write one question for next time.",
      x.date,
      later(x.date, 1),
      x.date,
      new Set()
    );
    first.blocks = [...blocks, ...first.blocks.slice(blocks.length + 1)];
  }
  return {
    proposals: proposals.sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time)),
    missed,
  };
}
