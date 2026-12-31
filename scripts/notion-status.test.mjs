import assert from "node:assert/strict";
import test from "node:test";
import { randomUUID } from "node:crypto";
import {
  csvTable,
  defaultMap,
  reviewNotion,
  applyNotion,
  taskStatusForSave,
} from "../src/lib/year/notion.js";
import { isOverdue, taskInstant, taskBlock } from "../src/lib/schedule.ts";

function review(status, items = [], csv = false) {
  const table = csvTable("Name,Due,URL,Status\nQuiz,2026-11-10,https://example.org/quiz," + status);
  if (!csv) {
    table.rows[0].pageId = "one";
    table.statuses = {
      3: [
        { name: "Missed", done: true },
        { name: "Drafting", done: false, inProgress: true },
      ],
    };
  }
  return reviewNotion(table, defaultMap(table.headers), items, []);
}

test("linked status changes update the same task, including Missed in the Complete group", () => {
  let data = { courses: [], items: [] };
  let live;
  let id;
  for (const [label, expected] of [
    ["Doing", "in_progress"],
    ["To Do", "todo"],
    ["Drafting", "in_progress"],
    ["Missed", "todo"],
    ["Done", "done"],
    ["Missed", "todo"],
    ["Doing", "in_progress"],
    ["Done", "done"],
    ["To Do", "todo"],
  ]) {
    const previous = data.items[0];
    const result = review(label, data.items);
    data = applyNotion(data, previous ? result.sync : result.changes, randomUUID);
    const item = data.items[0];
    id ??= item.id;
    assert.equal(data.items.length, 1);
    assert.equal(item.id, id);
    assert.equal(item.done, expected === "done");
    if (label === "Missed") assert.equal(item.notionStatus, "missed");
    live = taskStatusForSave(item, previous, live);
    assert.equal(live, expected);
    assert.equal(review(label, data.items).sync.length, 0);
  }
});

test("migrate legacy Doing, correct a falsely completed Missed, and preserve manual board moves", () => {
  for (const [label, oldDone, expected] of [
    ["Doing", false, "in_progress"],
    ["Missed", true, "todo"],
  ]) {
    const previous = {
      ...review("To Do").changes[0].entry,
      id: "local",
      notionStatus: undefined,
      done: oldDone,
      notionDone: oldDone,
    };
    const item = review(label, [previous]).sync[0].entry;
    assert.equal(taskStatusForSave(item, previous, oldDone ? "done" : "todo"), expected);
    const manual = expected === "todo" ? "in_progress" : "todo";
    assert.equal(taskStatusForSave({ ...item, title: "Edited" }, item, manual), manual);
    assert.equal(taskStatusForSave({ ...item, done: true }, item, manual), "done");
  }
});

test("CSV offers changes between unfinished states for review without auto-syncing", () => {
  const previous = { ...review("To Do", [], true).changes[0].entry, id: "local" };
  const result = review("Doing", [previous], true);
  assert.equal(result.sync.length, 0);
  assert.equal(taskStatusForSave(result.changes[0].entry, previous, "todo"), "in_progress");
  assert.equal(review("Doing", [result.changes[0].entry], true).changes.length, 0);
});

test("overdue depends on the actual deadline and completion independently of the open column", () => {
  const day = "2026-11-10";
  const later = +new Date(day + "T16:00:00");
  for (const status of ["in_progress", "todo", "done"]) {
    const task = { status, dueDate: taskInstant(day, "15:00") };
    assert.equal(isOverdue(task, later), status !== "done");
    assert.equal(isOverdue(task, +new Date(day + "T15:00:00")), false);
    assert.equal(isOverdue({ ...task, dueDate: day }, later), false);
    assert.equal(
      isOverdue({ ...task, dueDate: day + "T00:00:00.000Z" }, +new Date("2026-11-11T00:00")),
      status !== "done"
    );
    assert.equal(isOverdue({ ...task, dueDate: null }, later), false);
    const past = { ...task, id: "one", title: "Quiz", priority: "medium", dueDate: "2001-01-01" };
    assert.equal(taskBlock(past).title, status === "done" ? "Quiz" : "Overdue · Quiz");
    assert.equal(past.title, "Quiz");
  }
});
