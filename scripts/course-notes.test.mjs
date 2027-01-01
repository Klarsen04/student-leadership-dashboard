import test from "node:test";
import assert from "node:assert/strict";
import {
  groupCourses,
  saveCourseNote,
  exportCourse,
  journalSetting,
} from "../src/lib/course-notes.js";

const cs = { id: "1", title: "Systems", code: "CS 101" };
const assignment = {
  id: "lab",
  kind: "Assignment",
  date: "2027-03-10",
  notionCourse: "CS-101",
  title: "Lab",
};
const note = {
  id: "n",
  course: cs.id,
  date: "2027-03-02",
  body: "  Keep the command list ",
  title: "Lab notes",
  kind: "Assignment",
  entry: "lab",
  courseName: cs.title,
};

test("match unique Notion codes, keep undated assignments and reflect deadline edits", () => {
  const classTime = { id: "m", kind: "Class", date: "2027-03-12", course: cs.id };
  for (const date of ["2027-03-01", "2027-04-20", ""]) {
    const [folder] = groupCourses(
      [cs],
      [classTime, { ...assignment, date }, { ...assignment, kind: "Event" }],
      [note]
    );
    assert.equal(folder.entries.length, 2);
    assert.equal(folder.entries.find((x) => x.id === folder.notes[0].entry).date, date);
  }
});
test("ambiguous course labels keep a separate folder and explicit course IDs win", () => {
  const other = { ...cs, id: "2" };
  const groups = groupCourses(
    [cs, other],
    [assignment, { ...assignment, id: "b", course: "2" }],
    [note]
  );
  assert.equal(groups[0].entries.length, 0);
  assert.equal(groups[1].entries[0].id, "b");
  assert.equal(groups[2].entries[0].id, "lab");
});
test("former courses remain searchable with handwriting references intact", () => {
  const page = {
    ...note,
    id: "p",
    date: "2027-03-05",
    book: "abc",
    slot: 37,
    page: 3,
    bookName: "Lecture sketch",
    body: "",
  };
  const [folder] = groupCourses([], [], [note, page]);
  assert.equal(folder.archived, true);
  assert.equal(folder.notes[0].slot, 37);
  assert.match(exportCourse(folder), /Lecture sketch · page 3/);
  assert.deepEqual(groupCourses([], [], folder.notes, "COMMAND")[0].notes, [note]);
});
test("editing, moving and reloading notes never duplicates them", () => {
  const one = saveCourseNote([], note);
  assert.equal(one[0].body, note.body.trim());
  const moved = saveCourseNote(one, { ...note, course: "2" });
  assert.equal(moved.length, 1);
  assert.equal(moved[0].course, "2");
  assert.deepEqual(journalSetting.revive([null, {}, ...moved]), moved);
  assert.throws(() => saveCourseNote([], { ...note, body: " " }), /attach/);
  assert.throws(() => saveCourseNote(one, { ...note, body: "à".repeat(730000) }), /full/);
});

test("a retained Notion label cannot recreate an active folder after course deletion", () => {
  const orphan = { ...assignment, course: "" };
  const [hidden] = groupCourses([], [orphan], []);
  assert.equal(hidden.archived, true);
  assert.equal(hidden.unlinked, true);
  assert.deepEqual(hidden.entries, [orphan]);
  const retained = { ...note, course: hidden.id, slot: 7 };
  const [found] = groupCourses([], [orphan], [retained], "command");
  assert.equal(found.notes[0].slot, 7);
  const restored = groupCourses([cs], [orphan], [retained]);
  assert.deepEqual(restored.filter((g) => !g.archived).map((g) => g.id), [cs.id]);
  assert.equal(restored[0].entries[0].id, assignment.id);
  assert.equal(restored[1].notes[0].slot, 7);
});
