import test from "node:test";
import assert from "node:assert/strict";
import { semesterInfo } from "../src/lib/semester.ts";
import { createTaskSchema, updateTaskSchema } from "../src/lib/validations.ts";
import {
  defaults,
  blankWeek,
  generate,
  shopping,
  byId,
  choices,
  recipes,
} from "../src/lib/meals.js";
import { csvTable, defaultMap, notionDue, reviewNotion } from "../src/lib/year/notion.js";
import { suggestStudy, later } from "../src/lib/year/study.js";

test("inclusive local dates across a clock change and partial last week", () => {
  const term = {
    startDate: "2027-03-08",
    endDate: "2027-03-15",
    examStart: "2027-03-14",
    name: "Spring",
  };
  const info = semesterInfo(term, new Date(2027, 2, 15, 23, 59));
  assert.deepEqual(
    [info.weekNumber, info.totalWeeks, info.daysUntilEnd, info.phase, info.isExamPeriod],
    [2, 2, 0, "active", true]
  );
  assert.equal(semesterInfo(term, new Date(2027, 2, 7, 23)).daysUntilStart, 1);
  assert.equal(semesterInfo(term, new Date(2027, 2, 16)).phase, "after");
});
test("create directly in a board column and validate focus minutes separately", () => {
  assert.equal(createTaskSchema.parse({ title: " Quiz ", status: "in_progress" }).title, "Quiz");
  assert.equal(createTaskSchema.parse({ title: "Quiz" }).status, "todo");
  for (const row of [{ title: "   " }, { title: "x", status: "bad" }])
    assert.ok(!createTaskSchema.safeParse(row).success);
  for (const focusMinutes of [61, 0, 0.5, -10])
    assert.ok(!updateTaskSchema.safeParse({ focusMinutes, id: "a" }).success);
  assert.ok(!updateTaskSchema.safeParse({ focusMinutes: 45, hours: 2, id: "a" }).success);
  assert.ok(updateTaskSchema.safeParse({ focusMinutes: 60, id: "a" }).success);
});
test("three meals daily, Ghanaian majority, one pin retained across replanning", () => {
  const plan = generate(defaults, blankWeek);
  assert.equal(plan.filter(Boolean).length, 21);
  assert.ok(plan.filter((id) => byId.get(id).ghana).length > 10);
  assert.equal(new Set(recipes.map((r) => r.id)).size, recipes.length);
  for (let i = 0; i < 21; i++) assert.ok(choices(defaults, i).includes(byId.get(plan[i])));
  const next = generate(defaults, { ...blankWeek, round: 1, plan, locked: [3] });
  assert.equal(next[3], plan[3]);
  assert.notDeepEqual(next, plan);
});
test("strict pantry, excluded foods and disabled tools never silently add a dish", () => {
  const p = {
    ...defaults,
    pantry: ["rice", "black-eyed peas", "shito", "sorghum leaves"],
    devices: [1],
    strict: true,
  };
  const plan = generate(p, blankWeek);
  assert.equal(plan[0], "");
  assert.equal(plan[1], "waakye");
  assert.deepEqual(shopping(p, { ...blankWeek, plan }), []);
  assert.ok(
    !generate({ ...p, avoid: ["shito"] }, { ...blankWeek, plan, locked: [1] }).some(Boolean)
  );
});
test("shopping multiplies servings, merges ingredients and omits stocked items", () => {
  const list = shopping(
    { ...defaults, pantry: ["onions"] },
    { ...blankWeek, plan: ["jollof", "jollof", "waakye"], portions: 2 }
  );
  assert.equal(list.find((x) => x.name === "rice").quantity, 3);
  assert.ok(!list.find((x) => x.name === "onions"));
});
const csv =
  '\uFEFFName,Course,Due Date,URL\r\n"Lab, ""A""",CS,"January 10, 2027 5:00 PM",https://example.org/a\r\nWork,CS,,\r\n';
test("Notion CSV respects commas, quotes, ranges, dates and time zones", () => {
  const t = csvTable(csv);
  const r = reviewNotion(t, defaultMap(t.headers), [], [{ id: "course", code: "CS" }]);
  assert.equal(r.skipped, 1);
  const { entry } = r.changes[0];
  assert.deepEqual(
    [entry.title, entry.date, entry.time, entry.course],
    ['Lab, "A"', "2027-01-10", "17:00", "course"]
  );
  assert.equal(notionDue("2027-01-02 → 2027-01-10").date, "2027-01-10");
  assert.equal(notionDue("2027-02-30"), null);
  assert.equal(
    notionDue("2027-01-10T23:00:00Z").time,
    String(new Date("2027-01-10T23:00:00Z").getHours()).padStart(2, "0") + ":00"
  );
});
test("repeat imports skip unchanged rows, move a deadline in place and retain completion", () => {
  const t = csvTable(csv);
  const m = defaultMap(t.headers);
  const item = { ...reviewNotion(t, m, [], []).changes[0].entry, id: "a", done: true };
  assert.equal(reviewNotion(t, m, [item], []).changes.length, 0);
  const updated = reviewNotion(csvTable(csv.replace("10,", "12,")), m, [item], []).changes[0].entry;
  assert.equal(updated.id, "a");
  assert.equal(updated.done, true);
  assert.equal(updated.date, "2027-01-12");
  const api = {
    headers: ["Name", "Date"],
    rows: [{ pageId: "page", cells: ["Renamed", "2027-01-16"] }],
  };
  assert.equal(
    reviewNotion(api, defaultMap(api.headers), [{ ...item, notionId: "page" }], []).changes[0].entry
      .id,
    "a"
  );
});
const config = {
  start: "2027-01-04",
  from: "17:00",
  to: "21:00",
  duration: 45,
  days: [0, 1, 2, 3, 4, 5, 6],
  limit: 2,
};
const now = new Date(2027, 0, 3);
const exam = { title: "Math exam", id: "a", kind: "Assignment", date: "2027-01-11" };
test("space study before exams around classes, overnight duty, existing events and limits", () => {
  const rows = [
    exam,
    {
      date: "2027-01-04",
      until: "2027-01-05",
      time: "15:00",
      end: "18:00",
      kind: "RA duty",
      title: "Duty",
    },
    { id: "c", date: "2027-01-06", time: "16:00", end: "19:00", kind: "Class", title: "Math" },
    { date: "2027-01-08", kind: "Event", title: "Trip" },
  ];
  const { proposals } = suggestStudy(rows, config, now);
  assert.equal(proposals.length, 4);
  assert.equal(proposals.find((x) => x.studyRef === "c/class").time, "19:15");
  assert.ok(
    proposals.every(
      (x) =>
        x.date < exam.date &&
        x.date !== "2027-01-04" &&
        x.date !== "2027-01-08" &&
        (x.date !== "2027-01-05" || x.time >= "18:10")
    )
  );
  assert.deepEqual(suggestStudy([...rows, ...proposals], config, now).proposals, []);
  assert.equal(later("2027-03-14", 1), "2027-03-15");
});
test("no time available, completed work and past deadlines", () => {
  assert.equal(suggestStudy([exam], { ...config, days: [] }, now).missed.length, 3);
  assert.equal(suggestStudy([{ ...exam, done: true }], config, now).proposals.length, 0);
  assert.equal(suggestStudy([exam], config, new Date(2027, 0, 12)).proposals.length, 0);
});

test("limited free days keep study stages in order", () => {
  const { proposals } = suggestStudy([exam], { ...config, days: [1, 2, 3] }, now);
  assert.deepEqual(
    proposals.map((x) => x.studyRef),
    ["a/0", "a/1", "a/2"]
  );
});

test("ignore impossible dates and preserve a repeated assignment in a different course", () => {
  assert.equal(notionDue("February 30, 2027"), null);
  const table = csvTable("Name,Course,Due Date\nQuiz,Math,2027-03-10");
  const different = {
    id: "old",
    kind: "Assignment",
    course: "cs",
    title: "Quiz",
    date: "2027-03-10",
  };
  const result = reviewNotion(
    table,
    defaultMap(table.headers),
    [different],
    [{ id: "math", title: "Math" }]
  );
  assert.equal(result.changes.length, 1);
});
