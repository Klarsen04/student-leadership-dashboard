import test from "node:test";
import assert from "node:assert/strict";
import {
  readClasses,
  nySpring,
  semesterPlan,
  rankDuties,
  dutyEvents,
  trips,
  longDuty,
} from "../src/lib/year/semester.js";
const uuid = () => crypto.randomUUID();
const rows = readClasses(`Spring 2027
 ABC 101 Intro
01/25/2027 - 05/22/2027 Days: Tuesday Thursday Room A
Times: 11:00AM to 12:20PM
 ABC 203 Lab
01/25/2027 - 05/22/2027 Days: Tuesday Other room
Times: 5:45PM to 8:25PM
 ABC 221 Workshop
01/25/2027 - 05/22/2027 Days: Thursday Room B
Times: 2:20PM to 5:20PM
 SPA 501 Online
01/25/2027 - 05/22/2027 Days: Monday Zoom
Times: 5:30PM to 8:10PM
 ART 100 Independent study
Lecture - 01/25/2027 - 05/22/2027 Schedule: To be Announced`);
const plan = semesterPlan(rows, nySpring, [], [], uuid);
test("parse a split class listing, preserving Zoom and TBA without inventing trips", () => {
  assert.equal(plan.courses.length, 5);
  assert.equal(plan.items.filter((x) => x.title.includes("ART 100")).length, 0);
  assert.ok(plan.items.filter((x) => x.date === "2027-01-25").every((x) => x.tag === "Online"));
  assert.equal(plan.journeys.length, 27);
  assert.deepEqual(plan.journeys[0], {
    date: "2027-01-26",
    wake: "09:30",
    out: "10:30",
    arrive: "10:50",
    back: "21:00",
    home: "21:20",
  });
  assert.equal(plan.journeys[1].back, "18:00");
  assert.equal(plan.journeys[1].home, "18:20");
  assert.equal(trips([{ time: "19:00", end: "23:30" }], nySpring).out, "18:30");
  assert.equal(trips([{ time: "19:00", end: "23:30" }], nySpring).back, "");
  assert.deepEqual(plan.warnings, []);
  assert.throws(() => readClasses("Unrelated PDF"));
});
test("no holiday rides or classes, respect exceptions, no duplicates on repeat upload", () => {
  assert.ok(
    plan.items.every(
      (x) => !nySpring.off.includes(x.date) && x.date !== "2027-03-02" && x.date <= "2027-05-10"
    )
  );
  const repeated = semesterPlan(rows, nySpring, plan.courses, plan.items, uuid);
  assert.equal(repeated.items.length, 0);
  assert.equal(repeated.courses.length, 0);
});
test("avoid class and adjacent shifts, flag high workload and recommend free school nights first", () => {
  const rank = rankDuties("2027-01-25", plan.items, [], new Date("2027-01-20"));
  for (const d of [25, 26, 28])
    assert.match(rank.find((x) => x.date === "2027-01-" + d).reason, /Overlaps/);
  assert.equal(rank[0].date, "2027-01-31");
  assert.equal(rank[1].date, "2027-01-27");
  const booked = rankDuties(
    "2027-01-25",
    dutyEvents("2027-01-29", true, 15, uuid),
    [],
    new Date("2027-01-20")
  );
  assert.ok(booked.find((x) => x.date === "2027-01-30").reason);
});
test("overnight rounds cross the date boundary on weekends and days off", () => {
  assert.ok(longDuty("2027-02-14", nySpring.off));
  assert.ok(longDuty("2027-02-15", nySpring.off));
  assert.ok(longDuty("2027-01-29", []));
  assert.ok(longDuty("2027-01-30", []));
  const long = dutyEvents("2027-01-29", true, 15, uuid);
  assert.equal(long[0].until, "2027-01-30");
  assert.equal(long[0].end, "17:00");
  assert.deepEqual(
    long.slice(1).map((x) => x.time),
    ["22:00", "23:00", "00:00"]
  );
  assert.equal(long[3].date, "2027-01-30");
  const normal = dutyEvents("2027-01-27", false, 15, uuid);
  assert.equal(normal[0].end, "09:00");
  assert.equal(normal.length, 3);
});
