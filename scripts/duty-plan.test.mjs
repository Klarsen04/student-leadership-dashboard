import assert from "node:assert/strict";
import test from "node:test";
import { dutyPlan, dutySettings, sleepWindow, validTargets } from "../src/lib/year/dutyPlan.js";
import { nySpring, dutyEvents } from "../src/lib/year/semester.js";
import { later } from "../src/lib/year/study.js";
import { randomUUID } from "node:crypto";
const now = new Date("2027-01-01T10:00");
const settings = { ...nySpring, off: [] };
const defaults = { ...dutySettings.fallback, end: "2027-05-20" };
const plan = (items = [], changes = {}, meetings = [], prefs = settings, bedtime = "23:30") =>
  dutyPlan(items, meetings, prefs, { ...defaults, ...changes }, bedtime, now);
const picked = (m) => m.days.filter((x) => x.suggested);
test("partial months show shortfalls, avoid adjacent nights across months, cap both quotas", () => {
  const months = plan([], { weekend: 3 });
  assert.equal(months.length, 5);
  assert.equal(months[0].days[0].date, "2027-01-25");
  assert.equal(months[0].days.length, 7);
  assert.ok(picked(months[0]).length <= 4);
  for (const m of months.slice(1, 4)) {
    assert.equal(picked(m).filter((x) => !x.long).length, 5);
    assert.equal(picked(m).filter((x) => x.long).length, 3);
  }
  const days = months.flatMap(picked);
  for (const [i, d] of days.entries()) {
    if (i) assert.ok(later(days[i - 1].date, 1) < d.date);
    assert.equal(+d.sleep.wake - +d.sleep.start, 8 * 3600000);
  }
  assert.equal(plan([], { weekday: 0, weekend: 0 }).flatMap(picked).length, 0);
  assert.equal(validTargets({ ...defaults, weekend: -1 }), false);
  assert.equal(validTargets({ ...defaults, end: "2027-01-24" }), false);
});
test("already booked nights count once, never count rounds, respect adjacent dates", () => {
  const items = [
    ...dutyEvents("2027-02-05", true, 15, randomUUID),
    ...dutyEvents("2027-02-08", false, 15, randomUUID),
  ];
  const feb = plan(items)[1];
  assert.deepEqual(feb.booked, { weekday: 1, weekend: 1 });
  assert.equal(picked(feb).filter((d) => d.long).length, 1);
  assert.equal(picked(feb).filter((d) => !d.long).length, 4);
  for (const d of picked(feb)) assert.ok(d.date < "2027-02-04" || d.date > "2027-02-09");
});
const date = "2027-01-25",
  next = later(date, 1);
const only = { start: date, end: date };
const day = (...args) => plan(...args)[0].days[0];
test("shuttles, classes, 30-minute grace and tentative times affect recommendations", () => {
  const item = { kind: "Class", date, time: "15:00", end: "17:00", tag: "Campus", title: "Lab" };
  assert.match(day([item], only).reason, /Shuttle/);
  assert.ok(day([item], only, [], { ...settings, inbound: "17:10" }).suggested);
  assert.match(day([{ ...item, end: "17:31" }], only).reason, /Lab/);
  assert.match(
    day([{ ...item, date: next, time: "10:00", end: "11:00" }], only).reason,
    /Get ready/
  );
  const t = {
    code: "Lab",
    from: date,
    to: next,
    time: "17:30",
    end: "19:30",
    days: [1],
    mode: "tentative",
  };
  assert.match(day([], only, [t]).reason, /Tentative/);
  assert.ok(day([], only, [{ ...t, mode: "self-paced" }]).suggested);
});
test("prefer lighter deadlines and restore availability after completion", () => {
  const span = { start: date, end: next, weekday: 1, weekend: 0 };
  const due = { date, kind: "Assignment", title: "Exam" };
  const laterTask = { date: later(next, 1), kind: "Task", title: "Homework" };
  assert.equal(picked(plan([due, laterTask], span)[0])[0].date, next);
  assert.ok(day([{ ...due, done: true }, laterTask], span).suggested);
  assert.match(
    day([{ ...laterTask, date: next, time: "06:30" }], only).reason,
    /Deadline during sleep/
  );
  assert.match(
    day([{ kind: "Event", date: next, time: "09:30", end: "10:15" }], only, [], settings, "02:00")
      .reason,
    /during sleep/
  );
});
test("sleep uses round length, bedtime and elapsed hours across daylight saving", () => {
  const tz = process.env.TZ;
  try {
    process.env.TZ = "America/New_York";
    const s = sleepWindow("2027-03-13", true, 15, "23:30");
    assert.equal(s.from, "00:30");
    assert.equal(s.to, "09:30");
    assert.equal(+s.wake - +s.start, 8 * 3600000);
    assert.equal(sleepWindow(date, false, 45, "22:00").from, "00:00");
    assert.equal(sleepWindow(date, false, 15, "01:00").to, "09:00");
  } finally {
    if (tz) process.env.TZ = tz;
    else delete process.env.TZ;
  }
});

test("an early return is conditional, preserves the fallback and never fills a target", () => {
  const row = {
    id: "sample",
    days: [1],
    code: "Lab",
    time: "14:00",
    end: "17:20",
    tentativeReturn: "17:00",
  };
  const campus = {
    date,
    kind: "Class",
    course: row.id,
    tag: "Campus",
    time: row.time,
    end: row.end,
  };
  const ride = {
    date,
    kind: "Event",
    tag: "Shuttle",
    title: "Shuttle home",
    time: "18:00",
    end: "18:20",
    detail: "Semester commute · Confirm service before leaving.",
  };
  const result = day([campus, ride], only, [row]);
  assert.deepEqual(result.conditional, { departure: "17:00", home: "17:20", code: "Lab" });
  assert.ok(!result.suggested);
  assert.equal(campus.end, "17:20");
  assert.equal(ride.time, "18:00");
  for (const prefs of [{ ride: 31 }, { inbound: "18:00" }, { travel: false }])
    assert.ok(!day([campus, ride], only, [row], { ...settings, ...prefs }).conditional);
  for (const extra of [
    { date, kind: "Event", title: "Work", time: "19:00", end: "20:00" },
    { date: next, kind: "Assignment", time: "04:30" },
  ])
    assert.ok(!day([campus, ride, extra], only, [row]).conditional);
});

test("weekly labels track saved overrides and weekend sleep never starts before 12:30 AM", async () => {
  const { shiftType } = await import("../src/lib/year/dutyPlan.js");
  const { rankDuties } = await import("../src/lib/year/semester.js");
  const friday = "2027-01-29";
  const rows = rankDuties(date, dutyEvents(date, true, 15, randomUUID), [], now);
  const label = (d) => shiftType(rows.find((x) => x.date === d).long);
  assert.equal(label(date), "Weekend");
  assert.equal(label("2027-01-27"), "Weekday");
  assert.equal(label(friday), "Weekend");
  assert.equal(label("2027-01-30"), "Weekend");
  assert.equal(label("2027-01-31"), "Weekday");
  const sleep = sleepWindow(friday, true, 5, "22:00");
  assert.deepEqual([sleep.from, sleep.to], ["00:30", "08:30"]);
  assert.equal(sleepWindow(friday, true, 30, "22:00").from, "00:45");
  assert.equal(sleepWindow(friday, true, 15, "01:00").from, "01:00");
});
