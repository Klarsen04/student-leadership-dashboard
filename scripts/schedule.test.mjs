import test from "node:test";
import assert from "node:assert/strict";
import {
  deadline,
  taskDay,
  taskBlock,
  taskTime,
  taskInstant,
  taskHref,
  taskCalendarHref,
  validDay,
  scheduleItems,
} from "../src/lib/schedule.ts";
import {
  classesToEvents,
  classOccurrences,
  findClassForEventId,
} from "../src/components/calendar/engines/classEvents.ts";
import { calendarFile } from "../src/lib/year/planner.ts";

const due = {
  id: "native",
  priority: "high",
  title: "Paper",
  status: "in_progress",
  dueDate: "2027-01-01T00:00:00.000Z",
};
const event = {
  id: "event1",
  title: "Rounds",
  role: "RA",
  startTime: new Date("2027-02-10T21:00").toISOString(),
  endTime: new Date("2027-02-11T07:00").toISOString(),
};
const cls = {
  id: "math",
  days: ["MWF", "Mon"],
  startDate: "2027-03-01",
  endDate: "2027-03-31",
  title: "Math",
  startTime: "10:30",
  endTime: "11:15",
  color: "#123456",
};

test("date-only tasks stay on the intended day and open the exact board", () => {
  assert.equal(taskDay(due.dueDate), "2027-01-01");
  assert.equal(taskTime(due.dueDate), "");
  assert.equal(deadline(due.dueDate).getHours(), 23);
  const block = taskBlock(due);
  assert.equal(block.allDay, true);
  assert.equal(new Date(block.startTime).getDate(), 1);
  assert.equal(new Date(block.endTime).getDate(), 1);
  assert.equal(taskHref("one two", due.dueDate), "/tasks?date=2027-01-01&edit=one%20two");
  assert.equal(validDay("2027-02-29"), false);
  assert.equal(validDay("2027-03-01"), true);
});
test("Calendar links select the same assignment and local date as its Tasks editor", () => {
  for (const value of [
    "2027-03-14T00:00:00.000Z",
    taskInstant("2027-03-14", "23:45"),
    taskInstant("2027-11-07", "00:15"),
  ]) {
    const item = { ...due, id: "a + b/#?", dueDate: value };
    const link = new URL(taskCalendarHref(item), "https://example.test");
    const editor = new URL(taskHref(item.id, value), link);
    assert.equal(link.pathname, "/calendar");
    assert.equal(link.searchParams.get("view"), "day");
    assert.equal(link.searchParams.get("date"), editor.searchParams.get("date"));
    assert.equal(link.searchParams.get("event"), taskBlock(item).id);
  }
  assert.equal(taskCalendarHref({ ...due, status: "done" }), null);
  assert.equal(taskCalendarHref({ ...due, dueDate: null }), null);
});

test("timed deadlines round trip on the user's clock, including UTC midnight", () => {
  for (const date of ["2027-03-14", "2027-11-07", "2027-12-31"]) {
    for (const time of ["00:00", "09:15", "19:00", "20:00", "23:59"]) {
      const value = taskInstant(date, time);
      assert.equal(taskDay(value), date);
      assert.equal(taskTime(value), time);
      assert.equal(taskBlock({ ...due, dueDate: value }).allDay, false);
    }
  }
});
test("one entry per source, excludes unscheduled and off-year rows, preserves statuses and overnight duty", () => {
  const tasks = [
    due,
    { ...due, id: "unscheduled", dueDate: null },
    { ...due, id: "linked" },
    { ...due, id: "completed", status: "done" },
    { ...due, id: "later", dueDate: "2028-02-01" },
  ];
  const events = [event, { ...event, id: "other-linked" }];
  const result = scheduleItems(tasks, events, new Set(["linked", "other-linked"]), "2027");
  assert.deepEqual(
    result.map((x) => x.id),
    ["native", "completed", "event1"]
  );
  assert.equal(result[0].tag, "In progress");
  assert.equal(result[1].done, true);
  assert.equal(result[2].kind, "RA duty");
  assert.equal(result[2].until, "2027-02-11");
  assert.equal(result[2].href, "/calendar?date=2027-02-10&view=day&event=event1");
  assert.ok(!("source" in due));
});
test("classes cover the full month, respect term boundaries and stay at local time across DST", () => {
  const meetings = classesToEvents([cls], new Date("2027-03-31T12:00"), "month");
  assert.equal(meetings.length, 14);
  assert.equal(meetings[0].id, "class:math:2027-03-01");
  assert.equal(meetings.at(-1).id, "class:math:2027-03-31");
  assert.equal(
    meetings.every((x) => new Date(x.startTime).getHours() === 10),
    true
  );
  assert.equal(findClassForEventId(meetings.at(-1).id, [cls]), cls);
  assert.deepEqual(classOccurrences([cls], new Date("2027-01-01T00:00"), 365), meetings);
  assert.equal(classesToEvents([cls], new Date("2027-03-15T00:00"), "day").length, 1);
  assert.equal(classesToEvents([cls], new Date("2027-03-14T00:00"), "day").length, 0);
});
test("shared calendar export includes single task, overnight event and class", () => {
  const meetings = classesToEvents([cls], new Date("2027-03-15T00:00"), "day");
  const ics = calendarFile(scheduleItems([due], [event, ...meetings], new Set(), "2027"));
  assert.equal(ics.match(/BEGIN:VEVENT/g).length, 3);
  assert.ok(ics.includes("DTSTART;VALUE=DATE:20270101"));
  assert.ok(ics.includes("DTEND:20270211T070000"));
  assert.ok(ics.includes("DTSTART:20270315T103000"));
});

import { taskOccurrences } from "../src/lib/taskOccurrences.ts";

test("weekly task generation starts after its due date, including across the spring clock change", () => {
  const zone = "America/New_York";
  const anchor = new Date("2027-03-07T15:00:00Z");
  const rows = taskOccurrences("weekly", anchor, zone, new Date("2027-03-01T10:00:00Z"), 21);
  assert.deepEqual(
    rows.map((x) => x.dueDate.toISOString()),
    ["2027-03-14T14:00:00.000Z", "2027-03-21T14:00:00.000Z"]
  );
  assert.equal(taskOccurrences("daily", anchor, zone, new Date("2026-12-29")).length, 0);
  const untimed = taskOccurrences(
    "biweekly",
    new Date("2027-03-01"),
    zone,
    new Date("2027-03-14T16:00:00Z")
  );
  assert.deepEqual(
    untimed.map((x) => x.dueDate.toISOString()),
    ["2027-03-15T00:00:00.000Z"]
  );
});
