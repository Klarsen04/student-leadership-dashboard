import test from "node:test";
import assert from "node:assert/strict";
import { calendarSidebar } from "../src/lib/calendarSummary.ts";

const task = (id, iso, status = "todo") => ({
  id,
  title: "Example " + id,
  status,
  dueDate: iso ? new Date(iso) : null,
  priority: "high",
  description: "Instructions " + id,
  role: "Student",
});

const week = (tasks) =>
  calendarSidebar(
    tasks,
    Date.parse("2027-01-01T05:00:00Z"),
    Date.parse("2027-01-08T05:00:00Z"),
    "2027-01-01"
  );

test("history contributes to the total without returning completed task records", () => {
  const history = Array.from({ length: 900 }, (_, i) => task(i, "2025-03-01", "done"));
  history.push(task("undated", null, "done"), task("future", "2027-07-03", "done"));
  const result = week(history);
  assert.deepEqual(result, { tasks: [], completed: { count: 902, dates: [] } });
  assert.deepEqual(week([]), { tasks: [], completed: { count: 0, dates: [] } });
});

test("keep streak dates near local midnight even when viewing an unrelated month", () => {
  const completed = [
    "2027-03-01T10:15:00.000Z", // March 2 in UTC+14
    "2027-03-14T00:00:00.000Z", // date-only marker
    "2027-03-14T07:00:00.000Z", // timed deadline across the DST change
    "2027-04-01T03:59:00.000Z", // March 31 in New York
  ];
  const rows = [...completed, completed[1]].map((s, i) => task(i, s, "done"));
  const sameDay = task("open", completed[1], "in_progress");
  const result = calendarSidebar(
    [sameDay, ...rows],
    Date.parse("2027-08-01"),
    Date.parse("2027-09-01"),
    "2027-04-01"
  );
  assert.deepEqual(result.completed, { count: 5, dates: completed });
  assert.equal(result.tasks[0].status, "in_progress");
  assert.equal(result.tasks[0].dueDate, sameDay.dueDate);
});

test("retain all open links and visible export details, trim offscreen and undated notes", () => {
  const visible = [task(1, "2027-01-01"), task(2, "2027-01-08T04:59:00Z", "in_progress")];
  const rows = [task(0, null), ...visible, task(3, "2026-01-10"), task(4, "2028-01-10")];
  const { tasks } = week(rows);
  assert.deepEqual(tasks.map((t) => t.id), [0, 1, 2, 3, 4]);
  assert.deepEqual(tasks.slice(1, 3), visible);
  for (const index of [0, 3, 4]) {
    const { description, role, ...summary } = rows[index];
    assert.deepEqual(tasks[index], summary);
    assert.ok(description && role);
  }
});
