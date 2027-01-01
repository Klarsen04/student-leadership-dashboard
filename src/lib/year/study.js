export const studySettings = {
  key: "study-hours-v1",
  fallback: {
    from: "17:00",
    to: "21:00",
    days: [0, 1, 2, 3, 4, 5, 6],
    duration: 45,
    limit: 2,
    bedtime: "23:30",
    lightReview: false,
    early: true,
    shorten: false,
  },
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
export function isAssessment(x) {
  const label = /\b(test|exam|quiz|midterm|finals?|assessment)\b/i;
  if (label.test(x.tag || "")) return true;
  if (!["Task", "Assignment", "Class", "Event"].includes(x.kind)) return false;
  // An imperative such as "Test all the buttons" isn't a school test.
  if (x.kind === "Task" && /^test\s+[^·:0-9]/i.test(x.title)) return false;
  if (/^test (all|the|this|that|my|our|every)\b/i.test(x.title)) return false;
  return label.test(x.title || "");
}
const exam = isAssessment;
const duty = (x) =>
  x.kind === "RA duty" &&
  (!x.tag || x.tag === "Duty shift") &&
  x.time === "17:00" &&
  x.until === later(x.date, 1) &&
  ["09:00", "17:00"].includes(x.end);

// Check the visible study week against live calendar entries, including
// recurring classes and bookings made before Calendar could replan.
export function studyConflicts(saved, items, now, lightReview) {
  const parents = new Map(
    items.filter((x) => x.kind === "Assignment" && x.autoStudy && !x.done).map((x) => [x.id, x])
  );
  return saved.filter((block) => {
    if (!block.autoStudy || !block.studyRef || !block.time || !block.end) return false;
    const parent = parents.get(block.studyRef.split("/")[0]);
    if (!parent || new Date(block.date + "T" + block.time) <= now) return false;
    const a = minutes(block.time),
      b = minutes(block.end);
    return items.some((x) => {
      if (x.id === block.id || x.date > block.date || (x.until || x.date) < block.date)
        return false;
      if (["Task", "Assignment"].includes(x.kind) && (x.done || !x.time)) return false;
      if (
        lightReview &&
        exam(parent) &&
        duty(x) &&
        x.date === block.date &&
        a >= 1210 &&
        b <= 1310 &&
        b - a <= 25
      )
        return false;
      const start = x.date < block.date ? 0 : minutes(x.time || "00:00");
      const end =
        (x.until || x.date) > block.date
          ? 1440
          : x.end
            ? minutes(x.end)
            : x.time
              ? start + 60
              : 1440;
      return a < end + 10 && b > start - 10;
    });
  });
}

const method = [
  "Recall key ideas without notes. Mark anything you can’t explain.",
  "Work through practice questions. Review each missed step.",
  "Do a timed review. Revisit the questions you missed.",
];
export function suggestStudy(items, config, now = new Date()) {
  const { start, from, to, duration, days, limit } = config;
  const last = later(start, 6);
  const proposals = [],
    missed = [],
    issues = [];
  const used = new Set(items.map((x) => x.studyRef).filter(Boolean));
  const bed = minutes(config.bedtime || "23:30");
  const bedtime = bed < 720 ? bed + 1440 : bed;
  const calendar = Array.from({ length: 7 }, (_, i) => {
    const date = later(start, i);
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
      return [{ a: a - 10, b: b + 10, office: duty(x) && x.date === date }];
    });
    const afterRounds = busy.some((x) => duty(x) && x.date < date)
      ? busy.some((x) => duty(x) && x.date < date && x.end === "17:00")
        ? 1470
        : 1410
      : 0;
    const night = Math.max(bedtime, afterRounds);
    const sleepDate = night >= 1440 ? date : later(date, -1);
    const sleepTime = time(night % 1440);
    // Add elapsed hours, including the lost hour when clocks spring forward.
    const wake = new Date(+new Date(sleepDate + "T" + sleepTime) + 8 * 3600000);
    const morning = config.wakeAfter
      ? config.wakeAfter(sleepDate, sleepTime)
      : wake.getHours() * 60 + wake.getMinutes();
    return {
      date,
      open:
        (!config.onlyDate || date === config.onlyDate) &&
        days.includes(new Date(date + "T12:00").getDay()),
      blocks,
      count: busy.filter((x) => x.studyRef).length,
      review: busy.some((x) => x.studyRef && x.time >= "20:00" && x.time < "22:00"),
      begin: Math.max(minutes(from), morning),
      stop: Math.min(minutes(to), bedtime, 1439),
    };
  });
  function available(row, x) {
    if (!row.open || row.count >= limit) return null;
    let backup = null;
    for (let t = row.begin; t < row.stop; t += 5) {
      const office = row.blocks.some((b) => b.office && t >= b.a && t < b.b);
      if (office && (!config.lightReview || !exam(x) || row.review || t < 1210)) continue;
      for (const size of office
        ? [Math.min(duration, 25)]
        : config.shorten && duration > 25
          ? [duration, 25]
          : [duration]) {
        const end = t + size;
        if (end > row.stop || (office && end > 1310)) continue;
        if (
          row.date === x.date &&
          x.time &&
          (x.kind !== "Class" || exam(x)) &&
          end > minutes(x.time) - 10
        )
          continue;
        if (row.blocks.some((b) => !(office && b.office) && t < b.b && end > b.a)) continue;
        if (config.validSlot) {
          if (!config.validSlot(row.date, time(t), time(end), size)) continue;
        } else {
          const begin = new Date(row.date + "T" + time(t)),
            finish = new Date(row.date + "T" + time(end));
          if (
            begin <= now ||
            begin.getHours() !== Math.floor(t / 60) ||
            +finish - +begin !== size * 60000
          )
            continue;
        }
        const slot = { at: t, size, office };
        if (!office && size === duration && (t - row.begin) % 15 === 0) return slot;
        if (!backup || size > backup.size) backup = slot;
      }
    }
    return backup;
  }
  function missing(x, n = 1) {
    if (n < 1) return;
    const current = issues.find((row) => row.item.id === x.id);
    if (current) current.count += n;
    else
      issues.push({
        item: x,
        count: n,
        booked: items.filter((a) => a.studyRef?.startsWith(x.id + "/")).length,
      });
    for (let i = 0; i < n; i++) missed.push(x.title);
  }
  function book(x, key, title, detail, earliest, latest, preferred, exclude) {
    if (used.has(key)) return;
    const options = calendar
      .filter((row) => row.date >= earliest && row.date <= latest && !exclude.has(row.date))
      .map((row) => ({ row, slot: available(row, x) }))
      .filter((o) => o.slot)
      .sort(
        (a, b) =>
          Number(a.slot.office) - Number(b.slot.office) ||
          b.slot.size - a.slot.size ||
          Math.abs(Date.parse(a.row.date) - Date.parse(preferred)) -
            Math.abs(Date.parse(b.row.date) - Date.parse(preferred))
      );
    if (!options.length) {
      missing(x);
      return;
    }
    const {
      row,
      slot: { at, size, office },
    } = options[0];
    row.blocks.push({ a: at - 10, b: at + size + 10 });
    row.count++;
    if (office) row.review = true;
    exclude.add(row.date);
    used.add(key);
    proposals.push({
      title: title.slice(0, 500),
      kind: "Event",
      date: row.date,
      time: time(at),
      end: time(at + size),
      tag: "Study",
      studyRef: key,
      ...(x.course ? { course: x.course } : {}),
      detail:
        (office ? "Office hours, pause for residents. " : "") +
        detail +
        " · " +
        x.title.slice(0, 400),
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
    const before = config.sameDay || config.today === x.date ? x.date : later(x.date, -1);
    const earliest = later(x.date, config.early !== false ? -7 : -gap);
    const count = calendar.filter(
      (row) =>
        row.date <= before &&
        row.date >= earliest &&
        !tried.has(row.date) &&
        available(row, x) !== null
    ).length;
    const scheduled = items.filter((t) => t.studyRef?.startsWith(x.id + "/"));
    // Don't ask someone to start after their finish block. Only stages
    // later than the highest already booked stage are actionable.
    const through = Math.max(
      -1,
      ...scheduled.map((t) => Number(t.studyRef.split("/").pop())).filter(Number.isInteger)
    );
    const pending = ready.filter(
      (t) =>
        (config.moveStage === undefined ? t.i > through : t.i === config.moveStage) &&
        !used.has(x.id + "/" + t.i)
    );
    const combine = config.compact && count === 1 && pending.length > 1;
    if (!combine) missing(x, pending.length - count);
    const selected = count ? pending.slice(-count) : [];
    let after = earliest;
    for (const [position, { i, date }] of selected.entries()) {
      // Leave a free day for each later stage, even with sparse availability.
      const possible = calendar.filter(
        (row) =>
          row.date >= after &&
          row.date <= before &&
          !tried.has(row.date) &&
          available(row, x) !== null &&
          scheduled.every((prev) =>
            Number(prev.studyRef.split("/").pop()) < i ? prev.date < row.date : row.date < prev.date
          )
      );
      const lastFree = possible[Math.max(0, possible.length - selected.length + position)];
      if (!lastFree) {
        missing(x);
        continue;
      }
      const action = test ? ["Recall", "Practice", "Review"][i] : ["Start", "Finish"][i];
      book(
        x,
        x.id + "/" + i,
        (combine ? "Focus" : action) + " · " + x.title,
        combine
          ? "Focus on the most important part and check what remains."
          : test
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
    first.blocks = [...blocks, { a: 0, b: minutes(x.end || "23:59") + 10 }];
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
    issues,
  };
}
