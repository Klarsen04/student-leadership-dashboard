import test from "node:test";
import assert from "node:assert/strict";
import { showTaskCard, taskInstant } from "../src/lib/schedule.ts";

const parent = { status: "todo", dueDate: "2027-02-01" };
const child = { status: "in_progress", dueDate: taskInstant("2027-02-05", "23:45") };
const now = +new Date("2027-01-01T12:00");
test("a rescheduled subtask has its own card only when the parent is off the board", () => {
  const visible = (day, p) => showTaskCard(child, p, day, "2027-01-01", now);
  assert.ok(visible("2027-02-05", parent));
  assert.ok(!visible("2027-02-01", parent));
  assert.ok(!visible("2027-02-05", { ...parent, dueDate: "2027-02-05" }));
  assert.ok(!visible("2027-02-05", { ...parent, dueDate: null }));
  assert.ok(visible("2027-02-05", undefined));
  assert.ok(!showTaskCard({ ...child, dueDate: null }, parent, "2027-02-05", "2027-01-01", now));
});

test("an overdue checklist item on Today is not duplicated when its parent is visible", () => {
  const today = "2027-02-10";
  const at = +new Date(today + "T12:00");
  assert.ok(!showTaskCard(child, parent, today, today, at));
  assert.ok(showTaskCard(child, { ...parent, status: "done" }, today, today, at));
  assert.ok(!showTaskCard({ ...child, status: "done" }, parent, today, today, at));
});
