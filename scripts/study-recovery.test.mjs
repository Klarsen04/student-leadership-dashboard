import test from "node:test";
import assert from "node:assert/strict";
import { studySettings, suggestStudy } from "../src/lib/year/study.js";
import { planAutomatic, studyTargets } from "../src/lib/year/autoStudy.js";
const opts = { ...studySettings.fallback, start: "2026-12-31", today: "2026-12-31" };
const paper = { kind: "Assignment", title: "Initial report", date: opts.start, id: "report" };
const quiz = { ...paper, title: "Statistics exam", id: "exam" };
const shift = {
  kind: "RA duty",
  date: opts.start,
  time: "17:00",
  until: "2027-01-01",
  end: "09:00",
};
const plan = (items, config = {}) =>
  suggestStudy(items, { ...opts, ...config }, new Date("2026-12-31T16:30"));
test("a testing chore and a booked finish do not manufacture four missed sessions", () => {
  const rows = [
    { id: "task", kind: "Task", date: opts.start, title: "Test all elements of this site" },
    paper,
    {
      kind: "Event",
      studyRef: "report/1",
      date: opts.start,
      time: "17:00",
      end: "17:25",
      title: "Finish · Initial report",
    },
  ];
  assert.deepEqual(plan(rows), { missed: [], proposals: [], issues: [] });
});
test("light preview combines stages and respects the exact deadline with a ten minute gap", () => {
  const p = plan([{ ...paper, time: "17:35" }], { shorten: true, compact: true });
  assert.equal(p.missed.length, 0);
  assert.equal(p.proposals[0].end, "17:25");
  assert.match(p.proposals[0].title, /Focus/);
  assert.equal(plan([{ ...paper, time: "17:34" }], { shorten: true }).proposals.length, 0);
});
test("office hours allow at most one short assessment, no assignment or conflicting round", () => {
  const light = { lightReview: true, to: "22:00" };
  assert.equal(plan([shift, quiz]).proposals.length, 0);
  const p = plan([shift, paper, quiz, { ...quiz, id: "exam2" }], light);
  assert.deepEqual(
    p.proposals.map((x) => [x.studyRef, x.time, x.end]),
    [["exam/2", "20:10", "20:35"]]
  );
  assert.equal(
    plan([shift, quiz, { kind: "Event", date: opts.start, time: "20:00", end: "22:00" }], light)
      .proposals.length,
    0
  );
  const auto = planAutomatic(
    [quiz],
    [shift],
    { ...opts, ...light },
    "America/New_York",
    new Date("2026-12-31T20:00Z")
  );
  assert.equal(auto.added[0].end, "20:35");
});
test("bedtime, the morning after midnight rounds and the daily cap are protected", () => {
  const next = { ...paper, date: "2027-01-01" };
  const morning = { from: "05:00", to: "10:00", today: next.date };
  assert.equal(plan([next], morning).proposals[0].time, "07:30");
  assert.equal(plan([next], { ...morning, bedtime: "00:30" }).proposals[0].time, "08:30");
  assert.equal(plan([next, { ...shift, end: "17:00" }], morning).proposals.length, 0);
  assert.equal(plan([paper], { from: "23:00", to: "23:59" }).proposals.length, 0);
  assert.equal(plan([paper, quiz], { limit: 1 }).proposals.length, 1);
});
test("a newly conflicting class reconsiders only affected automatic work", () => {
  const block = {
    kind: "Event",
    autoStudy: true,
    id: "s",
    studyRef: "report/1",
    startISO: "2098-01-02T18:00:00Z",
    endISO: "2098-01-02T18:45:00Z",
  };
  const lecture = { kind: "Class", id: "c", startISO: block.startISO, endISO: block.endISO };
  assert.deepEqual([...studyTargets([block], [block, lecture])], ["report"]);
  assert.equal(studyTargets([block], [{ ...block, autoStudy: false }, lecture]).size, 0);
});
