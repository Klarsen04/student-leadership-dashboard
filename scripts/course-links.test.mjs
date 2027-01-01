import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { courseMeetings } from "../src/lib/year/courseMeetings.js";
import {
  courseResolver,
  courseRepairs,
  applyNotion,
  reviewNotion,
  defaultMap,
} from "../src/lib/year/notion.js";

const course = { id: "one", title: "History of Art", code: "ART 219", term: "Spring 2027" };
const prior = { ...course, id: "old", term: "Fall 2026" };
test("match a whole code inside labels, check term and reject ambiguity", () => {
  const resolve = courseResolver([course, prior], []);
  for (const label of [
    "Art History (ART-219-X1) Spring 2027",
    "2027SP: Module ART_219_01",
    "ART219 (2027 Spring)",
  ])
    assert.equal(resolve(label), course);
  for (const label of ["ART 219", "ART 2190", "ART 219A", "ART_219-2025FA"])
    assert.equal(resolve(label), undefined);
  assert.equal(courseResolver([course, { ...course, id: "two" }], [])("ART 219"), undefined);
});
test("unmatched labels can be reviewed once and reused in later imports", () => {
  const courses = [course],
    subject = "Studio Group 2";
  const table = {
    headers: ["Name", "Course", "Due"],
    rows: ["Visit", "Sketch"].map((title) => ({ cells: [title, subject, "2027-02-12"] })),
  };
  const rows = reviewNotion(table, defaultMap(table.headers), [], courses).changes;
  const apply = (id) =>
    applyNotion({ courses, items: [] }, rows, randomUUID, new Map([[subject, id]]));
  assert.equal(apply("create").courses.length, 2);
  assert.ok(apply("unfiled").items.every((x) => !x.course));
  const saved = apply(course.id);
  assert.equal(saved.courses.length, 1);
  assert.equal(saved.items.length, 2);
  assert.equal(courseResolver(courses, saved.items)(subject), course);
  const other = { ...course, id: "other" };
  const misplaced = { ...saved.items[0], course: other.id };
  const items = [...saved.items, misplaced, { ...misplaced, kind: "Class" }];
  assert.equal(courseResolver([...courses, other], items)(subject), undefined);
  assert.deepEqual(courseRepairs(items, subject, course.id), [misplaced]);
  assert.equal(courseResolver([], saved.items)(subject), undefined);
});
test("automatic status refresh never creates an unrecognized course", () => {
  const entry = { id: "1", kind: "Assignment", course: "", notionCourse: "Mystery" };
  const next = applyNotion(
    { courses: [course], items: [entry] },
    [{ before: { id: "1" }, entry, subject: "Mystery" }],
    randomUUID,
    new Map()
  );
  assert.equal(next.courses.length, 1);
  assert.equal(next.items[0].course, "");
});
test("show saved formats and fallback class times without repeating a recurring class", () => {
  const row = {
    id: "one",
    from: "2027-01-01",
    to: "2027-05-01",
    days: [2],
    time: "10:00",
    end: "11:00",
  };
  const first = {
    kind: "Class",
    course: "one",
    series: "s",
    date: "2027-01-12",
    time: row.time,
    end: row.end,
  };
  const second = { ...first, date: "2027-01-19" };
  const today = "2027-01-13";
  const items = [first, second, { ...first, kind: "Assignment", date: today }];
  assert.deepEqual(courseMeetings("one", [row], items, today), { rows: [row], next: second });
  assert.deepEqual(courseMeetings("one", [], items, today).rows[0].days, [2]);
  for (const mode of ["self-paced", "tentative", "tba"])
    assert.equal(courseMeetings("one", [{ ...row, mode }], [], today).rows[0].mode, mode);
});
