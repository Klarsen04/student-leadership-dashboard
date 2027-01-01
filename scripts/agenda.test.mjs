import test from "node:test";
import assert from "node:assert/strict";
import { agendaRows } from "../src/lib/year/agenda.js";
import { checkDuty, rankDuties, nySpring, dutyEvents } from "../src/lib/year/semester.js";
import { dutyPlan } from "../src/lib/year/dutyPlan.js";
import { randomUUID } from "node:crypto";

const date = "2027-04-12";
const next = "2027-04-13";
const now = new Date("2027-04-01T08:00");
const block = (time, end) => ({ kind: "Event", date, time, end });
const gaps = (...items) =>
  agendaRows(items, date)
    .filter((x) => x.gap)
    .map((x) => [x.time, x.end]);

test("only interior gaps are shown, including after study edits and overlapping meetings", () => {
  const morning = block("09:00", "11:00");
  const afternoon = block("15:30", "16:00");
  const study = { ...block("12:00", "13:00"), tag: "Study" };
  assert.deepEqual(gaps(morning, afternoon), [["11:00", "15:30"]]);
  assert.deepEqual(gaps(morning, block("10:00", "10:15"), study, afternoon), [
    ["11:00", "12:00"],
    ["13:00", "15:30"],
  ]);
  assert.deepEqual(gaps(morning, block("11:00", "15:30"), afternoon), []);
  assert.deepEqual(gaps(morning), []);
});

test("overnight shifts, all-day holds, untimed deadlines and timed exams", () => {
  const shift = { ...block("17:00", "09:00"), date: "2027-04-11", until: date };
  const after = block("12:00", "13:00");
  const quiz = { kind: "Assignment", date, title: "Quiz" };
  assert.deepEqual(gaps(shift, quiz, after), [["09:00", "12:00"]]);
  assert.deepEqual(gaps(shift, { ...quiz, time: "10:00" }, after), [
    ["09:00", "10:00"],
    ["11:00", "12:00"],
  ]);
  assert.deepEqual(gaps(shift, { kind: "Event", date }, after), []);
  assert.deepEqual(gaps({ ...shift, until: next }, after), []);
});

const quiz = { kind: "Assignment", date: next, title: "Quiz 2" };
const targets = { start: date, end: "2027-04-14", weekday: 1, weekend: 0 };
const plan = (items) => dutyPlan(items, [], nySpring, targets, "23:30", now)[0].days;

test("both lists protect the assessment day and previous night and offer an alternative", () => {
  for (const days of [rankDuties(date, [quiz], [], now), plan([quiz])]) {
    assert.match(days.find((x) => x.date === date).reason, /Next day · Quiz 2/);
    assert.match(days.find((x) => x.date === next).reason, /Same day · Quiz 2/);
  }
  assert.deepEqual(
    plan([quiz])
      .filter((d) => d.suggested)
      .map((d) => d.date),
    [targets.end]
  );
  assert.match(
    checkDuty(next, true, [{ ...quiz, title: "Unit 2", tag: "Test", time: "08:00" }], now).reason,
    /Unit 2/
  );
  assert.equal(plan([{ ...quiz, done: true }])[0].reason, "");
  assert.equal(plan([{ ...quiz, date: targets.end }])[0].reason, "");
});

test("retain booked shifts with warnings, ignore quiz prep and unrelated tasks", () => {
  const day = plan([quiz, ...dutyEvents(date, false, 15, randomUUID)])[0];
  assert.ok(day.booked);
  assert.match(day.assessment, /Quiz 2/);
  assert.equal(
    plan([
      { ...block("10:00", "11:00"), title: "Practice · Quiz 2", studyRef: "a/1", tag: "Study" },
      { kind: "Task", title: "Test all buttons", date },
    ])[0].reason,
    ""
  );
});
