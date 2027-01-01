import assert from "node:assert/strict";
import test from "node:test";
import { newDates, planTitle, readPlans } from "../src/lib/year/raPlans.js";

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
