import test from "node:test";
import assert from "node:assert/strict";
import {
  readClasses,
  checkDuty,
  possibleClasses,
  applySemester,
  reviewSemester,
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
    assert.match(rank.find((x) => x.date === "2027-01-" + d).reason, /Overlaps|Shuttle conflict/);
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

test("5 PM start allows only a class through 5:30, with travel checked separately", () => {
  const date = "2027-01-27",
    now = new Date("2027-01-22");
  const course = { date, kind: "Class", title: "Lab", time: "14:00", end: "17:30" };
  const assess = (...items) => checkDuty(date, false, items, now);
  for (const end of ["17:00", "17:20", "17:30"]) {
    const result = assess({ ...course, end });
    assert.equal(result.reason, "");
    assert.match(result.notes[0], /Arrive by 5:30/);
  }
  assert.match(assess({ ...course, end: "17:31" }).reason, /Lab/);
  assert.match(assess({ ...course, kind: "Event" }).reason, /Overlaps/);
  assert.match(
    assess(course, { kind: "Event", tag: "Shuttle", date, time: "18:00", end: "18:20" }).reason,
    /Shuttle/
  );
  const ride = {
    date,
    kind: "Event",
    tag: "Shuttle",
    title: "Shuttle home",
    time: "17:10",
    end: "17:30",
  };
  assert.equal(assess(ride, { ...course, end: "17:00" }).reason, "");
  assert.match(assess(ride).reason, /Shuttle/);
  assert.match(assess(ride, course).reason, /Shuttle/);
  const next = { kind: "Class", date: "2027-01-28", time: "11:00", end: "12:20", title: "Math" };
  assert.equal(assess(next).reason, "");
  assert.match(checkDuty(date, true, [next], now).reason, /Math/);
});
test("existing named shifts take precedence over ordinary conflicts and cannot be booked twice", () => {
  const date = "2027-01-27";
  for (const kind of ["RA duty", "Event"]) {
    const shift = {
      kind,
      tag: "RA",
      title: "Resident",
      date,
      time: "17:00",
      until: "2027-01-28",
      end: "09:00",
    };
    const c = checkDuty(
      date,
      false,
      [{ ...shift, kind: "Class", title: "Math" }, shift],
      new Date("2027-01-21")
    );
    assert.equal(c.booked, true);
    assert.match(c.reason, /Already scheduled/);
    assert.doesNotMatch(c.reason, /Resident/);
  }
});
test("tentative and asynchronous classes stay off both calendars and warn only on known times", () => {
  const tentative = { ...rows[0], days: [3], mode: "tentative", time: "17:30", end: "19:30" };
  const morning = { ...rows[1], mode: "tentative", days: [5], time: "", end: "", morning: true };
  const online = { ...rows[2], remote: true, mode: "self-paced", days: [], time: "", end: "" };
  const result = semesterPlan([tentative, morning, online], nySpring, [], [], uuid);
  assert.equal(result.items.length, 0);
  assert.equal(result.journeys.length, 0);
  assert.match(result.courses[2].detail, /Self-paced/);
  assert.match(result.courses[1].detail, /Morning/);
  const risks = possibleClasses("2027-01-25", result.linked, nySpring);
  assert.equal(risks.length, 1);
  const w = checkDuty("2027-01-27", false, risks, new Date("2027-01-20"));
  assert.match(w.notes[0], /Possible class/);
  const early = {
    kind: "Event",
    title: "Prepare",
    date: "2027-01-28",
    time: "08:30",
    end: "09:30",
  };
  const blocked = checkDuty("2027-01-27", false, [early, ...risks], new Date("2027-01-20"));
  assert.match(blocked.reason, /next day/);
  assert.match(blocked.notes[0], /Possible class/);
  assert.equal(possibleClasses("2027-03-20", result.linked, nySpring).length, 0);
  assert.throws(() =>
    semesterPlan([{ ...tentative, mode: "scheduled", end: "" }], nySpring, [], [], uuid)
  );
});
test("reopening an edited import retains manual events and stable IDs with no duplicate rides", () => {
  const day = "2027-01-01";
  const before = semesterPlan([rows[0]], nySpring, [], [], uuid);
  const manual = {
    id: uuid(),
    kind: "Event",
    title: "Work",
    date: "2027-01-26",
    time: "20:00",
    end: "21:00",
  };
  const data = { items: [...before.items, manual], courses: before.courses };
  const edit = { ...rows[0], time: "10:00", days: [2] };
  const preview = reviewSemester([edit], nySpring, data.courses, data.items, uuid, day);
  assert.ok(preview.replace.length && preview.remove.length);
  const next = applySemester(data, preview);
  assert.equal(next.items.find((x) => x.id === before.items[0].id).time, "10:00");
  assert.ok(next.items.includes(manual));
  const repeat = reviewSemester([edit], nySpring, next.courses, next.items, uuid, day);
  assert.equal(repeat.replace.length + repeat.items.length + repeat.remove.length, 0);
});
