import assert from "node:assert/strict";
import test from "node:test";
import { calendarFile } from "../src/lib/year/planner.ts";
import { isCanvaFlyer, newDates, planTitle, proposalNote, readPlans } from "../src/lib/year/raPlans.js";

const program = {
  type: "Program",
  title: "Community craft table",
  detail: "Bring scrap paper.",
  preview: "YWJj",
  dates: [
    { date: "2027-02-02", label: "Proposal" },
    { date: "2027-02-16", program: true, time: "18:00", end: "19:00", tag: "Duty shift" },
  ],
};
const parse = (changes) =>
  readPlans(JSON.stringify({ format: "leadora-ra-v1", plans: [{ ...program, ...changes }] }))[0];

test("only explicit program rows get times, with no preview or external fields", () => {
  const p = parse({});
  assert.equal(planTitle(p), "RA Program · Community craft table");
  assert.deepEqual(p.items[0], {
    kind: "Task", date: "2027-02-02", title: "Proposal · Community craft table",
  });
  assert.deepEqual(p.items[1], {
    kind: "RA duty", tag: "Program", title: program.title, detail: program.detail,
    date: "2027-02-16", time: "18:00", end: "19:00",
  });
});

test("undated alternatives stay unscheduled", () => {
  const p = parse({ type: "Board", alternate: true, dates: undefined });
  assert.equal(p.alternate, true);
  assert.deepEqual(p.items, []);
});

test("repeated items and matching calendar entries are skipped", () => {
  const [a, b] = parse({}).items;
  assert.deepEqual(newDates([a, b, b], [{ ...a, title: a.title.toUpperCase() }]), [b]);
  assert.deepEqual(newDates([a], [{ ...a, date: "2027-02-03" }]), [a]);
});

test("rejects invalid imports rather than partially loading", () => {
  for (const raw of ["", "{}", "null", "[]"]) assert.throws(() => readPlans(raw));
  for (const row of [
    { type: "Board" },
    { dates: [{ date: "2027-02-29", label: "Bad day" }] },
    { dates: [{ ...program.dates[1], end: "18:00" }] },
    { preview: "https://example.com" },
    { detail: "x".repeat(2001) },
  ]) assert.throws(() => parse(row));
});

test("flyers stay with proposals and program events, never tasks or calendar exports", () => {
  const flyer = "https://www.canva.com/d/sample_1-2";
  const plan = parse({ flyer });
  const note = proposalNote(plan, "note-id", "2027-01-01");
  assert.deepEqual(note, {
    id: "note-id", date: "2027-01-01", title: planTitle(plan), detail: program.detail, flyer,
  });
  assert.equal(plan.items[1].flyer, flyer);
  assert.equal("flyer" in plan.items[0], false);
  assert.ok(plan.items.every((row) => !("preview" in row) && !("image" in row)));
  assert.ok(!calendarFile([{ ...plan.items[1], id: "event-id" }]).includes("canva.com"));
  const alternate = parse({ flyer, dates: [], alternate: true });
  assert.deepEqual(alternate.items, []);
  assert.equal(proposalNote(alternate, "id", "2027-01-02").flyer, flyer);
});

test("accepts only HTTPS Canva design links, rejecting a bad file as a whole", () => {
  for (const flyer of [
    "https://www.canva.com/design/Example/aBc1/edit?utm_source=share",
    "https://canva.com/design/Example/view", "https://canva.link/abcd-123",
  ]) assert.equal(parse({ flyer }).flyer, flyer);
  for (const flyer of [
    "javascript:alert(1)", "https://www.canva.com.evil.test/d/1", "//canva.com/d/okay",
    "https://bad.test@canva.com/d/1", "https://canva.com@bad.test/d/1",
    "https://canva.com:8000/d/1", "https://canva.com/login", "https://canva.link/",
    "http://www.canva.com/d/test", "https://www.canva.com/d/" + "a".repeat(1000),
    "https://canva.com/d/a\nb", {}, null,
  ]) {
    assert.equal(isCanvaFlyer(flyer), false);
    assert.throws(() => readPlans(JSON.stringify({
      format: "leadora-ra-v1", plans: [program, { ...program, flyer }],
    })), /Canva/);
  }
  assert.throws(() => parse({type: "Board", dates: [], flyer: "https://canva.link/example"}));
});
