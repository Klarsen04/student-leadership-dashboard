import assert from "node:assert/strict";
import test from "node:test";
import { randomUUID } from "node:crypto";
import { csvTable, defaultMap, reviewNotion, applyNotion } from "../src/lib/year/notion.js";
import { fetchNotionTable } from "../src/lib/year/notionSource.ts";

const empty = { courses: [], items: [] };
const label = "MATH_310-W02-2026FALL";
const fixture = (status = "To Do", subject = label, day = "2026-11-10") => ({
  headers: ["Name", "Course", "Due", "Status", "URL"],
  rows: [{ pageId: "a", cells: ["Quiz", subject, day, status, "https://example.org/quiz"] }],
});
function review(t, data = empty) {
  return reviewNotion(t, defaultMap(t.headers, t.types), data.items, data.courses);
}
function apply(data, rows) {
  return applyNotion(data, rows, randomUUID);
}

test("save each selected course once and link previous imports without duplicates or changes to notes", () => {
  const table = fixture("Done");
  table.rows.push({ pageId: "b", cells: ["Exam", label, "2026-12-10", "To Do", ""] });
  table.rows.push({ pageId: "c", cells: ["Lab", "Biology", "2026-12-11", "To Do", ""] });
  const saved = apply(empty, review(table).changes.slice(0, 2));
  assert.equal(saved.courses.length, 1);
  assert.equal(saved.courses[0].title, label);
  assert.equal(saved.courses[0].term, "Fall 2026");
  assert.equal(saved.items[0].course, saved.courses[0].id);
  assert.equal(saved.items[0].done, true);
  assert.equal(saved.items[1].done, false);
  assert.equal(saved.items[1].course, saved.items[0].course);
  assert.equal(review(table, saved).changes.length, 1);
  const legacy = {
    items: saved.items.map((x) => ({
      ...x,
      notionCourse: undefined,
      course: "",
      done: false,
      notionDone: undefined,
      detail: "Keep my own notes",
    })),
    courses: [],
  };
  const repaired = apply(legacy, review(table, legacy).sync);
  assert.equal(repaired.items.length, 2);
  assert.equal(repaired.items[0].id, legacy.items[0].id);
  assert.equal(repaired.items[0].detail, "Keep my own notes");
  assert.equal(repaired.items[0].done, true);
  assert.equal(repaired.courses.length, 1);
  assert.equal(repaired.items[0].course, repaired.courses[0].id);
  assert.equal(review(table, repaired).sync.length, 0);
});

test("status changes propagate in both directions from Notion, preserving local edits on an unchanged refresh", () => {
  const saved = apply(empty, review(fixture()).changes);
  const id = saved.items[0].id;
  const done = apply(saved, review(fixture("Done"), saved).sync);
  assert.equal(done.items[0].done, true);
  assert.equal(done.items[0].id, id);
  const local = { ...done, items: [{ ...done.items[0], done: false }] };
  assert.equal(review(fixture("Done"), local).sync.length, 0);
  assert.equal(review(fixture("Done"), local).changes.length, 0);
  const reopened = apply(done, review(fixture("In progress"), done).sync);
  assert.equal(reopened.items[0].done, false);
  assert.equal(reopened.items[0].id, id);
  const old = { ...saved, items: [{ ...saved.items[0], notionDone: undefined, done: true }] };
  assert.equal(apply(old, review(fixture(), old).sync).items[0].done, true);
  assert.equal(review(fixture("Unrecognized"), done).sync.length, 0);
});

test("a change to the due date, title, or assigned course requires review even when status changes", () => {
  const saved = apply(empty, review(fixture()).changes);
  const next = fixture("Completed", "Physics", "2026-12-01");
  next.rows[0].cells[0] = "New title";
  const updated = apply(saved, review(next, saved).sync);
  assert.equal(updated.items[0].done, true);
  assert.equal(updated.items[0].title, "Quiz");
  assert.equal(updated.items[0].date, "2026-11-10");
  assert.equal(updated.items[0].course, saved.items[0].course);
  const accepted = apply(updated, review(next, updated).changes);
  assert.equal(accepted.items[0].id, saved.items[0].id);
  assert.equal(accepted.items[0].title, "New title");
  assert.equal(accepted.items[0].date, "2026-12-01");
  assert.equal(accepted.courses.find((c) => c.id === accepted.items[0].course).title, "Physics");
  assert.equal(accepted.items[0].done, true);
  assert.equal(review(next, accepted).changes.length, 0);
  const blank = fixture("Done", label, "");
  const missing = apply(saved, review(blank, saved).sync);
  assert.equal(missing.items[0].date, "2026-11-10");
  assert.equal(missing.items[0].done, true);
});

test("match only a unique Canvas course code in a compatible term", () => {
  const math = { title: "Linear Algebra", code: "MATH 310", term: "Fall 2026", id: "original" };
  const spring = { ...math, term: "Spring 2027", id: "other" };
  const state = { courses: [math, spring], items: [] };
  const saved = apply(state, review(fixture(), state).changes);
  assert.equal(saved.items[0].course, math.id);
  assert.equal(saved.courses.length, 2);
  assert.equal(review(fixture(), { courses: [spring], items: [] }).changes[0].entry.course, "");
  assert.equal(
    review(fixture(), { courses: [math, { ...math, id: "two" }], items: [] }).changes[0].entry
      .course,
    ""
  );
});

test("custom Notion Complete groups, checkbox values and private page links survive property filtering", async () => {
  const properties = {
    Name: { type: "title" },
    Due: { type: "date" },
    Progress: {
      type: "status",
      status: {
        options: [
          { name: "Handed in", id: "h" },
          { name: "Done", id: "d" },
        ],
        groups: [
          { name: "Complete", option_ids: ["h"] },
          { name: "In progress", option_ids: ["d"] },
        ],
      },
    },
    Done: { type: "checkbox" },
  };
  const t = await fetchNotionTable("source", "fake", async (url, opts) => {
    if (opts.method === "GET") return Response.json({ properties });
    assert.deepEqual(
      new URL(url).searchParams.getAll("filter_properties"),
      Object.keys(properties)
    );
    return Response.json({
      results: [true, false].map((checked, i) => ({
        id: String(i),
        url: i ? "https://notion.so.example.test/" : "https://www.notion.so/Assignment-1",
        properties: {
          Name: { type: "title", title: [{ plain_text: "Assignment " + i }] },
          Due: { type: "date", date: { start: "2027-01-01" } },
          Progress: { type: "status", status: { name: i ? "Handed in" : "Done" } },
          Done: { type: "checkbox", checkbox: checked },
        },
      })),
      has_more: false,
    });
  });
  const { changes } = review(t);
  assert.deepEqual(
    changes.map((x) => x.entry.done),
    [true, false]
  );
  assert.equal(changes[0].pageUrl, "https://www.notion.so/Assignment-1");
  assert.equal(changes[1].pageUrl, undefined);
  const map = { ...defaultMap(t.headers, t.types), status: 2 };
  assert.deepEqual(
    reviewNotion(t, map, [], []).changes.map((x) => x.entry.done),
    [false, true]
  );
});

test("CSV status updates are manual, including when a Canvas link matches a linked assignment", () => {
  const saved = apply(empty, review(fixture()).changes);
  const csv = csvTable(
    "Name,Course,Due,Completed,URL\nQuiz," + label + ",2026-11-10,Yes,https://example.org/quiz"
  );
  const result = review(csv, saved);
  assert.equal(result.sync.length, 0);
  assert.equal(result.changes[0].entry.done, true);
  assert.equal(result.changes[0].before.id, saved.items[0].id);
});
