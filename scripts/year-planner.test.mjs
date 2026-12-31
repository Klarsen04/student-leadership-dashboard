// Run on Node 22.18+ with node --test scripts/year-planner.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { findDates } from "../src/lib/year/dates.js";
import {
  add,
  calendarFile,
  cells,
  empty,
  initial,
  month,
  onDay,
  series,
  sum,
  weeks,
} from "../src/lib/year/planner.ts";
import { dayKey, plannerDate, scheduleItems } from "../src/lib/schedule.ts";
import { suggestStudy } from "../src/lib/year/study.js";
import { allTasks } from "../src/lib/year/allTasks.ts";

test("the planner opens on the local day and respects explicit dates", () => {
  for (const today of ["2026-12-31", "2027-01-01", "2027-03-15", "2028-02-29"]) {
    assert.equal(plannerDate(null, today), today);
    assert.equal(plannerDate("2027-02-29", today), today);
    assert.equal(plannerDate("2027-10-07", today), "2027-10-07");
  }
  assert.equal(plannerDate(null), dayKey(new Date()));
  for (const value of Object.values(empty)) if (Array.isArray(value)) assert.equal(value.length, 0);
});
test("study weeks crossing New Year see January meetings, exams and busy periods", () => {
  const start = "2026-12-31",
    through = add(start, 13);
  const events = [
    {
      id: "class:cs:2027-01-04",
      title: "Lecture",
      startTime: "2027-01-04T14:00",
      endTime: "2027-01-04T15:00",
    },
    {
      id: "duty",
      role: "RA",
      title: "Duty",
      startTime: "2027-01-04T17:00",
      endTime: "2027-01-04T18:00",
    },
  ];
  const tasks = [
    { id: "quiz", title: "Math quiz", status: "todo", priority: "medium", dueDate: "2027-01-08" },
  ];
  const items = scheduleItems(tasks, events, new Set(), "2026", { from: start, through });
  assert.equal(items.length, 3);
  const { proposals } = suggestStudy(
    items,
    { start, from: "17:00", to: "21:00", duration: 45, days: [0, 1, 2, 3, 4, 5, 6], limit: 2 },
    new Date(start + "T12:00")
  );
  const review = proposals.find((x) => x.title === "Review · Lecture");
  assert.equal(review.date, "2027-01-04");
  assert.equal(review.time, "18:15");
  assert.ok(proposals.some((x) => x.title === "Recall · Math quiz"));
  assert.ok(proposals.every((x) => x.date >= start && x.date <= add(start, 6)));
});
test("the meal planner keeps its original opening range", () => {
  assert.equal(initial("2026-12-29"), "2027-01-01");
  assert.equal(initial("2027-03-15"), "2027-03-15");
});
test("both week start options cover all 365 days", () => {
  for (const start of [0, 1]) {
    const days = new Set();
    for (let n = 0; n < 12; n++) {
      const first = month("2027-01-01", n);
      const grid = cells(first, start);
      assert.equal(grid.length % 7, 0);
      assert.equal(grid[0], weeks(first, start)[0]);
      grid.filter((x) => x.slice(0, 7) === first.slice(0, 7)).forEach((x) => days.add(x));
    }
    assert.equal(days.size, 365);
  }
});
test("syllabus suggestions require confirmation and exclude invalid or previous dates", () => {
  const source = [
    "Exam 3/14/27 at 12:00 PM",
    "Reading due Apr 3 at 8:15 AM",
    "Essay 2027-11-10 11:59 pm",
    "Old 12/2/26",
    "Bad date Feb 29",
    "Reading due Apr 3 at 8:15 AM",
  ];
  const rows = findDates(source.join("\n"));
  assert.deepEqual(
    rows.map((x) => [x.title, x.date, x.time, x.selected]),
    [
      ["Exam", "2027-03-14", "12:00", false],
      ["Reading", "2027-04-03", "08:15", false],
      ["Essay", "2027-11-10", "23:59", false],
    ]
  );
});
test("overnight weekly duty spans both dates across the March clock change", () => {
  const rows = series(
    {
      date: "2027-03-06",
      until: "2027-03-07",
      time: "21:00",
      end: "07:00",
      title: "Rounds",
      kind: "RA duty",
    },
    "Weekly",
    "2027-03-20",
    [6]
  );
  assert.equal(rows.length, 3);
  assert.equal(rows[1].until, "2027-03-14");
  assert.ok(onDay(rows[1], "2027-03-14"));
  assert.equal(new Set(rows.map((r) => r.id)).size, 3);
  assert.equal(new Set(rows.map((r) => r.series)).size, 1);
  assert.match(calendarFile(rows), /DTEND:20270314T070000/);
  assert.equal(add("2027-12-31", 1), "2028-01-01");
});
test("monthly entries skip dates absent from a shorter month", () => {
  const rows = series({ date: "2027-01-31" }, "Monthly", "2027-04-30", []);
  assert.deepEqual(
    rows.map((r) => r.date),
    ["2027-01-31", "2027-03-31"]
  );
});
test("progress includes withdrawals and rounds to cents", () => {
  assert.equal(sum({ entries: [{ value: 70.2 }, { value: 30.1 }, { value: -60 }] }), 40.3);
});
test("both planner integrations can load more than 100 tasks", async (t) => {
  const fetch = t.mock.method(globalThis, "fetch", async (url) => {
    const page = Number(new URL(url, "http://localhost").searchParams.get("page"));
    return Response.json({
      total: 107,
      tasks: Array.from({ length: page === 1 ? 100 : 7 }, (_, i) => i + (page - 1) * 100),
    });
  });
  const result = await allTasks();
  assert.equal(fetch.mock.callCount(), 2);
  assert.equal(new Set(result).size, 107);
});
