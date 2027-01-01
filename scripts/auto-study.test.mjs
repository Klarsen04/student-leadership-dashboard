import test from "node:test";
import assert from "node:assert/strict";
import { studySettings } from "../src/lib/year/study.js";
import { planAutomatic, remoteDeadline, studyTargets, wall } from "../src/lib/year/autoStudy.js";
import { defaultMap, reviewNotion, syncFields } from "../src/lib/year/notion.js";
import { fetchNotionTable } from "../src/lib/year/notionSource.ts";

const zone = "America/New_York";
const prefs = studySettings.fallback;
const now = new Date("2026-12-31T20:00:00Z");
const paper = {
  id: "a",
  autoStudy: true,
  kind: "Assignment",
  title: "Paper",
  date: "2027-01-10",
  startISO: "2027-01-10T00:00:00.000Z",
};
const exam = { ...paper, id: "b", title: "Biology quiz" };
const run = (targets, busy = [], config = prefs) => planAutomatic(targets, busy, config, zone, now);

test("live and CSV imports enroll only accepted assignments, scheduling once across years", () => {
  for (const pageId of ["page", undefined]) {
    const table = {
      headers: ["Name", "Due", "Status"],
      rows: [{ pageId, cells: ["Quiz", "2027-01-07", "Doing"] }],
    };
    const map = defaultMap(table.headers);
    const { entry } = reviewNotion(table, map, [], []).changes[0];
    assert.equal(entry.autoStudy, true);
    assert.equal(entry.notionDue, pageId ? "2027-01-07T00:00:00.000Z" : undefined);
    const target = { ...entry, id: "1" };
    assert.deepEqual([...studyTargets([], [target])], ["1"]);
    const { added } = run([target]);
    assert.deepEqual(
      added.map((x) => x.date),
      ["2027-01-01", "2027-01-04", "2027-01-06"]
    );
    assert.ok(added.every((x) => x.autoStudy && x.studyRef.startsWith("1/")));
    assert.equal(run([target], added).added.length, 0);
    assert.equal(reviewNotion(table, map, [target], []).changes.length, 0);
  }
});

test("date, completion, reopening and removal trigger replanning without touching manual assignments", () => {
  const done = { ...paper, done: true };
  for (const [a, b] of [
    [[paper], [done]],
    [[done], [paper]],
    [[paper], []],
    [[paper], [{ ...paper, startISO: "2027-01-17T00:00:00.000Z" }]],
  ]) {
    assert.deepEqual([...studyTargets(a, b)], ["a"]);
  }
  assert.equal(studyTargets([paper], [{ ...paper, title: "New name" }]).size, 0);
  assert.equal(studyTargets([], [{ ...paper, autoStudy: undefined }]).size, 0);
  assert.equal(run([done]).added.length, 0);
  const moved = run([{ ...paper, date: "2027-02-02" }]);
  assert.deepEqual(
    moved.added.map((x) => x.date),
    ["2027-01-31", "2027-02-01"]
  );
});

test("respects class, overnight duty, saved sessions, minutes, daily cap and no free days", () => {
  const blocks = [
    { kind: "Class", date: "2027-01-08", time: "17:00", end: "18:00" },
    { kind: "RA duty", date: "2027-01-08", time: "20:00", until: "2027-01-09", end: "19:00" },
  ];
  const plan = run([paper], blocks, { ...prefs, duration: 30 });
  assert.deepEqual(
    plan.added.map((x) => [x.time, x.end]),
    [
      ["18:15", "18:45"],
      ["19:15", "19:45"],
    ]
  );
  const manual = { ...plan.added[0], autoStudy: false };
  const remaining = run([paper], [manual, ...blocks]);
  assert.deepEqual(
    remaining.added.map((x) => x.studyRef),
    ["a/1"]
  );
  const full = run([paper, exam], blocks, { ...prefs, limit: 1 });
  assert.equal(new Set(full.added.map((x) => x.date)).size, full.added.length);
  assert.equal(run([paper], [], { ...prefs, days: [] }).missed.length, 2);
});

test("time zones, date-only work, same-day cutoffs and daylight saving are honored", () => {
  const today = { ...paper, date: "2026-12-31", time: "18:00" };
  assert.equal(run([today]).added.length, 1);
  assert.equal(run([{ ...today, time: "17:50" }]).added.length, 0);
  assert.equal(run([{ ...today, time: "13:30" }]).added.length, 0);
  const spring = run([{ ...paper, date: "2027-03-15" }]);
  assert.deepEqual(
    spring.added.map((x) => x.startISO),
    ["2027-03-13T22:00:00.000Z", "2027-03-14T21:00:00.000Z"]
  );
  assert.deepEqual(wall(new Date(paper.startISO), zone, true), { date: "2027-01-10", time: "" });
  assert.deepEqual(wall(new Date("2027-01-07T04:59:00Z"), zone, true), {
    date: "2027-01-06",
    time: "23:59",
  });
});

test("remote deadlines never overwrite a competing local edit or an unknown older mapping", () => {
  const old = paper.startISO;
  const next = "2027-02-01T00:00:00.000Z";
  assert.equal(remoteDeadline("2027-02-01", "", old, old), next);
  assert.equal(remoteDeadline("2027-02-01", "", old, "2027-01-20T00:00:00.000Z"), undefined);
  assert.equal(remoteDeadline("2027-02-01", "", undefined, old), undefined);
  assert.equal(remoteDeadline("2027-02-01", "", undefined, next), next);
  assert.equal(remoteDeadline("2027-02-01", "", "manual", old), undefined);
  assert.equal(remoteDeadline("2027-02-01", "", next, next), undefined);
  assert.equal(remoteDeadline("", "2027-01-01 → 2027-02-01", old, old), next);
  assert.equal(remoteDeadline("", "2027-02-01", old, old), undefined);
  assert.equal(
    remoteDeadline("2027-01-31T19:00:00-05:00", "", old, old),
    "2027-02-01T00:00:00.001Z"
  );
});

test("automatic checks query status and date fields together, never notes or new assignments", async () => {
  const table = await fetchNotionTable(
    "source",
    "fake",
    async (url, opts) => {
      if (opts.method === "GET")
        return Response.json({
          properties: {
            Name: { type: "title" },
            Notes: { type: "rich_text" },
            "Date Span": { type: "date" },
            Due: { type: "date" },
            Status: { type: "status" },
          },
        });
      assert.deepEqual(new URL(url).searchParams.getAll("filter_properties"), [
        "Status",
        "Due",
        "Date Span",
      ]);
      return Response.json({
        results: [
          {
            id: "page",
            properties: {
              Status: { type: "status", status: { name: "Done" } },
              Due: { type: "date", date: { start: "2027-01-11" } },
            },
          },
        ],
      });
    },
    syncFields
  );
  assert.deepEqual(table.rows[0].cells, ["Done", "2027-01-11", ""]);
});

test("semester imports remain stable on repeat saves and preserve earlier study stages", () => {
  const semester = Array.from({ length: 107 }, (_, index) => ({
    ...paper,
    id: "paper-" + index,
    date: new Date(Date.UTC(2027, 0, 10 + index)).toISOString().slice(0, 10),
  }));
  const { added, missed } = run(semester);
  assert.equal(added.length, semester.length * 2);
  assert.deepEqual(missed, []);
  assert.equal(new Set(added.map((block) => block.studyRef)).size, added.length);
  assert.equal(new Set(added.map((block) => block.startISO)).size, added.length);
  assert.equal(run(semester, added).added.length, 0);

  const moved = { ...semester[0], date: "2027-02-12" };
  const past = added.filter((block) => block.studyRef === moved.id + "/0");
  const replanned = planAutomatic([moved], past, prefs, zone, new Date("2027-01-09T05:00:00Z"));
  assert.deepEqual(
    replanned.added.map((block) => block.studyRef),
    [moved.id + "/1"]
  );
});

const opening = "2027-01-05";
const release = (targets, busy = [], config = prefs, at = now) =>
  planAutomatic(targets, busy, config, zone, at, opening).added;
test("a released hour moves just the next automatic stage and restoring the hold reflows it", () => {
  const original = run([paper]).added;
  const blocks = release([paper], original);
  assert.deepEqual(
    blocks.map((x) => [x.date, x.time, x.end, x.studyRef]),
    [[opening, "12:30", "13:15", "a/0"]]
  );
  const events = [...blocks, original[1]];
  assert.deepEqual(release([paper], events), []);
  const hold = {
    id: "hold",
    date: opening,
    kind: "Event",
    time: "12:30",
    end: "14:00",
    startISO: "2027-01-05T17:30:00.000Z",
    endISO: "2027-01-05T19:00:00.000Z",
  };
  const before = [paper, ...events.map((x, i) => ({ ...x, id: "e" + i }))];
  assert.deepEqual([...studyTargets(before, [...before, hold], +now)], ["a"]);
  assert.deepEqual(run([paper], [hold]).added, original);
  assert.equal(run([paper], [hold], { ...prefs, days: [] }).added.length, 0);
  assert.deepEqual(release([paper], [{ ...original[0], autoStudy: false }]), []);
});
test("release respects the daily limit, deadline buffer, calendar and seven-day lookahead", () => {
  const near = { ...paper, id: "c", date: opening, time: "13:25" };
  const far = { ...paper, id: "d", date: "2027-01-13" };
  assert.deepEqual(release([far, { ...paper, done: true }]), []);
  assert.equal(release([paper, near], [], { ...prefs, limit: 1 })[0].studyRef, "c/1");
  assert.deepEqual(release([{ ...near, time: "13:24" }]), []);
  assert.equal(release([paper, { ...near, time: "" }], [], { ...prefs, duration: 25 }).length, 2);
  assert.deepEqual(release([paper], [], { ...prefs, days: [] }), []);
  assert.deepEqual(
    release([paper], [{ date: opening, kind: "Class", time: "12:00", end: "13:30" }]),
    []
  );
  assert.deepEqual(release([paper], [], prefs, new Date("2027-01-05T18:45Z")), []);
});

test("a week-away exam keeps its practice and review dates when recall moves to free hour", () => {
  const quiz = { ...exam, date: "2027-01-12" };
  const original = run([quiz]).added;
  assert.equal(original.length, 3);
  const moved = release([quiz], original);
  assert.deepEqual(
    moved.map((x) => [x.date, x.studyRef]),
    [[opening, "b/0"]]
  );
  assert.deepEqual(release([quiz], [...moved, ...original.slice(1)]), []);
  const started = new Date(moved[0].startISO);
  const hold = {
    id: "hold",
    kind: "Event",
    startISO: moved[0].startISO,
    endISO: moved[0].endISO,
  };
  const before = [quiz, ...moved.map((x) => ({ ...x, id: "session" }))];
  assert.equal(studyTargets(before, [...before, hold], +started).size, 0);
});
