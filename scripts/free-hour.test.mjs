import assert from "node:assert/strict";
import { randomUUID as uid } from "node:crypto";
import test from "node:test";
import {
  freeHourOptions,
  freeHourDates,
  isFreeHour,
  changeFreeHour,
} from "../src/lib/year/freeHour.js";
import { reviewSemester, nySpring, applySemester } from "../src/lib/year/semester.js";
import { studySettings, suggestStudy } from "../src/lib/year/study.js";
const roles = ["Student group", "Campus volunteer"];
const p = {
  ...nySpring,
  regularEnd: "2027-02-04",
  off: ["2027-02-02"],
  freeHour: freeHourOptions(null, roles),
};
const start = "2027-01-25";
const rows = [
  {
    code: "DEMO 110",
    title: "Lab",
    term: "Spring 2027",
    room: "",
    remote: false,
    from: start,
    to: "2027-02-15",
    time: "15:00",
    end: "16:00",
    days: [2, 4],
  },
];
const preview = (data, prefs = p) =>
  reviewSemester(rows, prefs, data.courses, data.items, uid, start);
const manual = {
  id: uid(),
  date: "2027-01-26",
  time: "12:30",
  end: "14:00",
  kind: "Event",
  title: "Appointment",
};
const data = { courses: [], items: [manual] };
const first = preview(data);
const saved = applySemester(data, first);
test("campus events reserve Tuesday and Thursday, skip days off and plan travel before the event", () => {
  assert.deepEqual(freeHourDates(p), ["2027-01-26", "2027-01-28", "2027-02-04"]);
  assert.deepEqual(
    saved.items.filter(isFreeHour).map((x) => x.date),
    freeHourDates(p)
  );
  assert.ok(first.journeys.every((j) => j.arrive <= "12:30"));
  assert.ok(first.warnings.some((w) => w.includes("Appointment")));
  assert.throws(() => freeHourOptions(null, [1]));
  const again = preview(saved);
  assert.equal(again.items.length + again.replace.length + again.remove.length, 0);
});
test("release, reimport and restore just one day with the assigned role and preserve manual events", () => {
  const date = manual.date;
  const labeled = changeFreeHour(saved.items, p.freeHour, date, { label: roles[0] }, uid);
  assert.equal(labeled.items.find((x) => isFreeHour(x) && x.date === date).title, roles[0]);
  const free = changeFreeHour(labeled.items, labeled.config, date, { skip: true }, uid);
  assert.equal(free.items.filter(isFreeHour).length, 2);
  assert.ok(free.items.includes(manual));
  const config = freeHourOptions(free.config, roles);
  const next = { ...saved, items: free.items };
  const repeated = applySemester(next, preview(next, { ...p, freeHour: config }));
  assert.equal(repeated.items.filter(isFreeHour).length, 2);
  const restored = changeFreeHour(repeated.items, config, date, { skip: false }, uid);
  assert.equal(restored.items.filter(isFreeHour).length, 3);
  assert.equal(restored.items.find((x) => isFreeHour(x) && x.date === date).title, roles[0]);
  assert.equal(restored.config.skip.length, 0);
  const remove = preview(saved, { ...p, freeHour: { ...p.freeHour, enabled: false } });
  assert.ok(remove.remove.filter(isFreeHour).length === 3 && !remove.remove.includes(manual));
});
test("study suggestions cannot use reserved time", () => {
  const work = { kind: "Assignment", title: "Essay", id: "paper", date: "2027-01-29" };
  const config = {
    ...studySettings.fallback,
    start,
    from: "12:30",
    to: "14:00",
    days: [4],
    early: false,
  };
  const suggest = (extra) =>
    suggestStudy([work, ...extra], config, new Date(start + "T09:00")).proposals;
  assert.ok(suggest([]).length > 0);
  assert.equal(suggest(saved.items.filter(isFreeHour)).length, 0);
});
