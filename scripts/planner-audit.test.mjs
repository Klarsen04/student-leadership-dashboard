import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { calendarHours } from "../src/lib/analyticsHours.ts";
import { calendarMetrics, classGaps } from "../src/lib/calendarMetrics.ts";
import {
  semesterPlan,
  checkDuty,
  rankDuties,
  nySpring,
  freeHourCommute,
  termDates,
} from "../src/lib/year/semester.js";
import { changeFreeHour, freeHourOptions } from "../src/lib/year/freeHour.js";
import { dutyPlan } from "../src/lib/year/dutyPlan.js";
import { studyTargets } from "../src/lib/year/autoStudy.js";
import { studyConflicts } from "../src/lib/year/study.js";

const meeting = (title, date, from, to, plannerCourse) => ({
  id: randomUUID(),
  title,
  startTime: date + "T" + from,
  endTime: date + "T" + to,
  plannerCourse,
});
const date = "2027-04-06";
test("calendar counts distinct courses, dated meetings and overlap-free hours for the visible period", () => {
  const rows = [
    meeting("Bio", date, "10:00", "12:00", "bio"),
    meeting("Math", date, "14:00", "17:00", "math"),
    meeting("Bio", "2027-04-08", "10:00", "12:00", "bio"),
    meeting("Practice", date, "12:30", "13:30"),
    { ...meeting("Bio", date, "10:00", "12:00"), id: "class:other:" + date },
    { ...meeting("Due", date, "10:00", "10:15"), id: "task_1" },
  ];
  const stats = calendarMetrics(rows, new Date(date + "T00:00"), new Date("2027-04-09T00:00"));
  assert.deepEqual(stats, {
    totalClasses: 2,
    meetings: 3,
    totalEvents: 1,
    totalHours: 7,
    busyPercentage: 11,
  });
  assert.deepEqual(classGaps(rows, new Date(date + "T12:00")), [
    { start: 720, end: 750 },
    { start: 810, end: 840 },
  ]);
  assert.equal(
    calendarMetrics(rows, new Date(date + "T00:00"), new Date(date + "T11:00")).totalHours,
    1
  );
});
const entry = (start, end, role = "RA") => ({
  startTime: new Date(start + "-05:00"),
  endTime: new Date(end + "-05:00"),
  category: "Events",
  role,
  actualMinutes: null,
});
test("coverage splits at midnight, clips at week boundaries, and counts nested rounds once", () => {
  const entries = [
    entry("2027-01-08T17:00", "2027-01-09T17:00"),
    entry("2027-01-08T22:00", "2027-01-08T22:15"),
    entry("2027-01-09T17:00", "2027-01-10T09:00"),
  ];
  const week = new Date("2027-01-10T05:00Z");
  const r = calendarHours(entries, new Date("2027-01-03T05:00Z"), week, 300);
  assert.equal(r.coverageHours, 31);
  assert.equal(r.activeRAHours, 0.25);
  assert.equal(r.hoursByCalendar.Events, 31);
  assert.deepEqual(r.coverageByDay, { "2027-01-08": 7, "2027-01-09": 24 });
  const after = calendarHours(entries, week, new Date("2027-01-17T05:00Z"), 300);
  assert.equal(after.coverageHours, 9);
  assert.equal(after.hoursByCalendar.Events, 9);
});
test("round after accumulating partial hours and respect logged time", () => {
  const rows = Array.from({ length: 3 }, () =>
    entry("2027-01-04T10:00", "2027-01-04T10:20", "Student")
  );
  rows.push({ ...rows[0], actualMinutes: 15 });
  assert.equal(
    calendarHours(rows, new Date("2027-01-03"), new Date("2027-01-07"), 300).hoursByCalendar.Events,
    1.25
  );
});
const term = {
  code: "LAB",
  title: "Lab",
  room: "Room A",
  term: "Spring 2027",
  from: "2027-01-25",
  to: "2027-05-22",
  days: [2],
  remote: false,
  time: "10:00",
  end: "11:00",
};
test("releasing and restoring a standalone free hour updates only its managed travel", () => {
  const p = { ...nySpring, freeHour: freeHourOptions({}, []) };
  const items = semesterPlan([term], p, [], [], randomUUID).items;
  const special = "2027-03-02";
  const manual = {
    date: special,
    kind: "Event",
    title: "Private ride",
    time: "08:30",
    end: "08:50",
    id: randomUUID(),
  };
  items.push(manual);
  const next = changeFreeHour(items, p.freeHour, special, { skip: true }, randomUUID);
  const released = freeHourCommute(next.items, items, special, p, true, randomUUID);
  assert.deepEqual(
    released.filter((x) => x.date === special),
    [manual]
  );
  const back = changeFreeHour(released, next.config, special, { skip: false }, randomUUID);
  const restored = freeHourCommute(back.items, released, special, p, false, randomUUID);
  assert.equal(restored.filter((x) => x.date === special).length, 5);
  assert.equal(
    freeHourCommute(restored, restored, date, p, true, randomUUID).length,
    restored.length
  );
});
test("ordinary early deadlines protect sleep in weekly, semester and overridden choices", () => {
  const fri = "2027-04-02",
    now = new Date("2027-01-01");
  const items = [{ kind: "Assignment", date: "2027-04-03", title: "Lab report", time: "06:30" }];
  const week = rankDuties(fri, items, [], now).find((x) => x.date === fri);
  const month = dutyPlan(
    items,
    [],
    nySpring,
    { start: fri, end: fri, weekday: 1, weekend: 1 },
    "23:30",
    now
  )[0].days[0];
  assert.equal(week.reason, "Deadline during sleep");
  assert.equal(week.reason, month.reason);
  assert.equal(checkDuty(fri, false, items, now).reason, week.reason);
  items[0].time = "08:30";
  assert.equal(checkDuty(fri, true, items, now).reason, "");
  assert.equal(checkDuty(fri, true, items, now, 30, "01:00").reason, week.reason);
});
test("dashboard distinguishes self-paced course and regular start from full term end", () => {
  assert.deepEqual(
    termDates([
      term,
      { ...term, from: "2027-01-05", to: "2027-01-20", days: [], mode: "self-paced" },
    ]),
    { regular: term.from, first: "2027-01-05", end: term.to }
  );
});
test("a new busy event affects only future automatic sessions inside the ten-minute margin", () => {
  const event = {
    ...meeting("Meeting", date, "10:00", "11:00"),
    kind: "Event",
    startISO: date + "T10:00Z",
    endISO: date + "T11:00Z",
  };
  const block = {
    ...event,
    id: "auto",
    autoStudy: true,
    studyRef: "x/0",
    startISO: date + "T11:09Z",
    endISO: date + "T11:54Z",
  };
  const items = [
    block,
    { ...block, id: "manual", studyRef: "y/0", autoStudy: false },
    { ...block, id: "edge", studyRef: "z/0", startISO: date + "T11:10Z" },
  ];
  assert.deepEqual(
    [...studyTargets(items, [...items, event], Date.parse(date + "T09:00Z"))],
    ["x"]
  );
  assert.equal(studyTargets(items, [...items, event], Date.parse(date + "T11:12Z")).size, 0);
});
test("existing overlaps flag only upcoming automatic sessions, including ones beside a manual session", () => {
  const parent = {
    id: "a",
    kind: "Assignment",
    title: "Report",
    date: "2027-04-08",
    autoStudy: true,
  };
  const auto = {
    id: "auto",
    kind: "Event",
    date,
    time: "14:00",
    end: "14:45",
    autoStudy: true,
    studyRef: "a/0",
  };
  const chosen = { ...auto, id: "held", autoStudy: false, studyRef: "other/0" };
  const before = new Date(date + "T13:59");
  const list = [parent, auto, chosen];
  assert.deepEqual(studyConflicts([auto, chosen], list, before, false), [auto]);
  assert.deepEqual(studyConflicts([auto], list, new Date(date + "T14:00"), false), []);
  const pinned = { ...chosen, startISO: date + "T14:00Z", endISO: date + "T14:45Z" };
  const timed = { ...pinned, ...auto };
  assert.deepEqual([...studyTargets([timed], [timed, pinned], 0)], ["a"]);
  const duty = {
    id: "ra",
    kind: "RA duty",
    tag: "Duty shift",
    date,
    time: "17:00",
    until: "2027-04-07",
    end: "09:00",
  };
  const review = { ...auto, time: "20:10", end: "20:35" };
  const office = [duty, review, { ...parent, title: "Exam" }];
  assert.deepEqual(studyConflicts([review], office, before, true), []);
  assert.deepEqual(studyConflicts([review], office, before, false), [review]);
});
