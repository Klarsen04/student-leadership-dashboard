import { freeEvent, freeHourDates, isFreeHour } from "./freeHour.js";
import { isAssessment, later } from "./study.js";

// The shuttle is editable. Do not treat a previous term's departures as a
// live timetable. Academic exceptions come from the NY campuses' catalog.
export const nySpring = {
  outbound: "07:30 08:30 09:30 10:30 12:30 13:30 14:30 15:30 16:30 17:30 18:30 20:30 21:30",
  inbound: "08:00 09:00 10:00 11:00 12:00 13:00 14:00 15:00 16:00 17:00 18:00 20:00 21:00 22:00",
  ride: 20,
  prep: 60,
  buffer: 10,
  rounds: 15,
  off: ["2027-02-15", "2027-03-03", ...Array.from({ length: 9 }, (_, i) => later("2027-03-20", i))],
  changes: { "2027-03-02": 3 },
  // Regular meetings are separate from makeup dates and final exams.
  regularEnd: "2027-05-10",
};
export const semesterSettings = {
  key: "semester-travel-v1",
  fallback: { ...nySpring, off: [], regularEnd: "", changes: {} },
};
const dayNames = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const dayIndex = (d) => new Date(d + "T12:00").getDay();
const two = (n) => String(n).padStart(2, "0");
const mins = (t) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
const clock = (n) => two(Math.floor(n / 60)) + ":" + two(n % 60);
const localTime = (s) => {
  const [, hour, min, period] = s.match(/(\d+):(\d\d)\s*(AM|PM)/i);
  return two((+hour % 12) + (period.toUpperCase() === "PM" ? 12 : 0)) + ":" + min;
};
const ymd = (us) => us.replace(/(\d\d)\/(\d\d)\/(\d{4})/, "$3-$1-$2");
const validDate = (d) => typeof d === "string" && /^20\d\d-\d\d-\d\d$/.test(d) && later(d, 0) === d;
const validTime = (t) => typeof t === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(t);
const words = (s) =>
  s
    .trim()
    .split(/[\s,]+/)
    .filter(Boolean);
export function readClasses(text) {
  const rows = text.split(/\r?\n/).map((l) => l.trim().replace(/\s+/g, " "));
  const term = rows.find((l) => /^(Spring|Fall|Summer|Winter) 20\d\d$/i.test(l)) || "";
  const groups = [];
  for (const line of rows) {
    const match = line.match(/^([A-Z]{2,6}\s+\d{3,4}[A-Z]?)\s+(.+)$/);
    if (match) groups.push({ code: match[1], title: match[2], lines: [] });
    else if (groups.length) groups.at(-1).lines.push(line);
  }
  const classes = groups.map(({ code, title, lines }) => {
    const block = lines.join(" ");
    const range = block.match(/(\d\d\/\d\d\/\d{4})\s*-\s*(\d\d\/\d\d\/\d{4})/);
    if (!range) throw Error("Check the meeting dates for " + code + ".");
    const time = block.match(/Times:\s*(\d{1,2}:\d\d\s*[AP]M)\s+to\s+(\d{1,2}:\d\d\s*[AP]M)/i);
    const meeting = block.match(/Days:\s*(.*?)\s*Times:/i)?.[1] || "";
    const days = dayNames.flatMap((s, i) => (meeting.includes(s) ? [i] : []));
    const room = meeting
      .replace(/Sunday|Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|To be Announced/gi, "")
      .trim();
    const timed = time && days.length;
    return {
      code,
      title,
      term,
      room,
      remote: /zoom|online|web-based/i.test(room),
      days: timed ? days : [],
      from: ymd(range[1]),
      to: ymd(range[2]),
      time: timed ? localTime(time[1]) : "",
      end: timed ? localTime(time[2]) : "",
    };
  });
  return validateClasses(classes);
}
export const meetingMode = (row) => row.mode ?? (row.days.length ? "scheduled" : "tba");

export function courseDetail(row) {
  const mode = meetingMode(row);
  const days = row.days.map((d) => dayNames[d]).join(", ");
  if (mode === "self-paced") return "Self-paced online · No live meetings";
  if (mode === "tentative")
    return [
      "Tentative",
      days,
      row.time ? row.time + " to " + row.end : row.morning ? "Morning, time TBA" : "Time TBA",
      row.room,
    ]
      .filter(Boolean)
      .join(" · ");
  if (mode === "tba") return "Meeting time to be announced. " + row.room;
  return row.room;
}

export function validateClasses(rows) {
  if (!Array.isArray(rows) || !rows.length || rows.length > 30)
    throw Error("Choose a text-based View My Classes PDF or a Leadora semester file.");
  for (const x of rows) {
    if (
      !x ||
      ![x.title, x.code, x.term, x.room].every((s) => typeof s === "string" && s.length <= 180) ||
      !x.title.trim() ||
      !x.code.trim() ||
      typeof x.remote !== "boolean" ||
      !validDate(x.from) ||
      !validDate(x.to) ||
      x.from > x.to ||
      x.to > later(x.from, 366) ||
      !Array.isArray(x.days) ||
      !x.days.every((d) => Number.isInteger(d) && d >= 0 && d <= 6) ||
      !["scheduled", "tentative", "self-paced", "tba"].includes(meetingMode(x)) ||
      (meetingMode(x) === "scheduled" && !x.days.length) ||
      (["tba", "self-paced"].includes(meetingMode(x)) && x.days.length > 0) ||
      (x.tentativeReturn != null && x.tentativeReturn !== "" && !validTime(x.tentativeReturn)) ||
      (x.morning !== undefined && typeof x.morning !== "boolean") ||
      ((meetingMode(x) === "scheduled" || (meetingMode(x) === "tentative" && (x.time || x.end))) &&
        (!x.days.length || !validTime(x.time) || !validTime(x.end) || x.time >= x.end))
    )
      throw Error(
        "A course has missing or invalid meeting details. Check the schedule and try again."
      );
  }
  if (
    rows.reduce(
      (sum, x) =>
        sum +
        Math.ceil((Date.parse(x.to) - Date.parse(x.from) + 86400000) / 604800000) * x.days.length,
      0
    ) > 600
  )
    throw Error("Preview one semester at a time.");
  return rows;
}
export function validateOptions(p) {
  return (
    [p.outbound, p.inbound].every(
      (s) => typeof s === "string" && words(s).length > 0 && words(s).every(validTime)
    ) &&
    [p.ride, p.buffer, p.prep, p.rounds].every((n) => Number.isInteger(n) && n > 0 && n <= 180) &&
    p.rounds <= 45 &&
    (!p.regularEnd || validDate(p.regularEnd)) &&
    Array.isArray(p.off) &&
    p.off.every(validDate)
  );
}
export function trips(meetings, p) {
  const campus = meetings.filter((x) => !x.remote).sort((a, b) => a.time.localeCompare(b.time));
  if (!campus.length) return;
  const first = mins(campus[0].time),
    last = Math.max(...campus.map((x) => mins(x.end)));
  const out = words(p.outbound)
    .map(mins)
    .sort((a, b) => b - a)
    .find((n) => n + p.ride + p.buffer <= first && n >= p.prep);
  const back = words(p.inbound)
    .map(mins)
    .sort((a, b) => a - b)
    .find((n) => n >= last + p.buffer && n + p.ride < 1440);
  return {
    wake: out == null ? "" : clock(out - p.prep),
    out: out == null ? "" : clock(out),
    arrive: out == null ? "" : clock(out + p.ride),
    back: back == null ? "" : clock(back),
    home: back == null ? "" : clock(back + p.ride),
  };
}
function commuteEvents(date, j) {
  const result = [];
  const travel = (time, end, title, tag) =>
    result.push({
      date,
      time,
      end,
      title,
      kind: "Event",
      tag,
      detail: "Semester commute · Confirm service before leaving.",
    });
  if (j.out) {
    travel(j.wake, j.out, "Wake up and get ready", "Get ready");
    travel(j.out, j.arrive, "Shuttle to campus", "Shuttle");
  }
  if (j.back) travel(j.back, j.home, "Shuttle home", "Shuttle");
  return result;
}

// Only the free-hour-only commute changes. Preserve manual entries, edited
// rides and trips on dates where another class still needs the shuttle.
export function freeHourCommute(items, all, date, p, release, uid) {
  if (
    p.travel === false ||
    !validateOptions(p) ||
    all.some((x) => x.date === date && x.kind === "Class" && x.tag !== "Online")
  )
    return items;
  const expected = commuteEvents(date, trips([{ time: "12:30", end: "14:00" }], p));
  const managed = (x) =>
    x.date === date &&
    !x.source &&
    x.kind === "Event" &&
    expected.some(
      (y) =>
        y.title === x.title &&
        y.detail === x.detail &&
        y.tag === x.tag &&
        y.time === x.time &&
        y.end === x.end
    );
  if (release) return items.filter((x) => !managed(x));
  const missing = expected.filter(
    (y) =>
      !all.some(
        (x) => x.date === date && (x.title === y.title || (x.time === y.time && x.end === y.end))
      )
  );
  return [...items, ...missing.map((x) => ({ ...x, id: uid() }))];
}

export function termDates(rows) {
  const starts = rows.map((r) => r.from).sort();
  const regular = rows
    .filter((r) => meetingMode(r) === "scheduled")
    .map((r) => r.from)
    .sort()[0];
  return {
    first: starts[0],
    regular: regular || starts[0],
    end: rows
      .map((r) => r.to)
      .sort()
      .at(-1),
  };
}

const norm = (s) => (s || "").toLowerCase().replace(/[^a-z0-9]/g, "");
export function semesterPlan(rows, p, courses, items, uuid) {
  validateClasses(rows);
  if (!validateOptions(p)) throw Error("Review the time and date settings.");
  const added = [],
    created = [],
    linked = [],
    updates = [],
    byDate = new Map(),
    warnings = [];
  const add = (event) => {
    if (
      items
        .concat(added)
        .some(
          (x) =>
            x.date === event.date &&
            x.time === event.time &&
            x.end === event.end &&
            (x.title === event.title ||
              (event.kind === "Class" &&
                x.kind === "Class" &&
                (x.course === event.course ||
                  norm(x.title).includes(norm(event.title.split(" · ")[0])))))
        )
    )
      return;
    added.push({ ...event, id: uuid() });
  };
  for (const [i, x] of rows.entries()) {
    const found = courses
      .concat(created)
      .find(
        (c) =>
          (!c.term || !x.term || c.term === x.term) &&
          (norm(c.code) === norm(x.code) || norm(c.title) === norm(x.title))
      );
    const id = found?.id || uuid();
    linked.push({ ...x, id });
    const detail = courseDetail(x);
    // Keep instructor notes and other user-written descriptions.
    if (
      found &&
      found.detail !== detail &&
      /^(Meeting time to be announced\.|Self-paced online ·|Tentative ·)/.test(found.detail || "")
    ) {
      updates.push({ ...found, detail });
    }
    if (!found)
      created.push({
        id,
        title: x.title,
        code: x.code,
        term: x.term,
        detail,
        color: ["purple", "green", "peach", "blue", "pink"][i % 5],
      });
    if (meetingMode(x) !== "scheduled") continue;
    const series = uuid();
    for (
      let date = x.from;
      date <= x.to && (!p.regularEnd || date <= p.regularEnd);
      date = later(date, 1)
    ) {
      if (p.off.includes(date) || !x.days.includes(p.changes?.[date] ?? dayIndex(date))) continue;
      const meeting = {
        kind: "Class",
        date,
        title: x.code + " · " + x.title,
        time: x.time,
        end: x.end,
        detail: x.room,
        course: id,
        series,
        tag: x.remote ? "Online" : "Campus",
      };
      add(meeting);
      if (!byDate.has(date)) byDate.set(date, []);
      byDate.get(date).push({ ...meeting, remote: x.remote });
    }
  }
  if (p.freeHour?.enabled) {
    const series = uuid();
    for (const date of freeHourDates(p)) {
      if (p.freeHour.skip.includes(date)) continue;
      const event = freeEvent(date, p.freeHour, series);
      add(event);
      if (!byDate.has(date)) byDate.set(date, []);
      byDate.get(date).push(event);
    }
  }
  const journeys = [];
  for (const [date, meetings] of byDate) {
    const j = trips(meetings, p);
    if (!j) continue;
    journeys.push({ ...j, date });
    if (p.travel !== false && (!j.out || !j.back))
      warnings.push(date + " has no matching " + (!j.out ? "outbound" : "return") + " shuttle.");
    if (p.travel === false) continue;
    for (const event of commuteEvents(date, j)) add(event);
  }
  for (const x of added) {
    const clash = items
      .concat(added)
      .find(
        (y) =>
          y !== x &&
          !y.done &&
          !y.autoStudy &&
          y.time &&
          y.date <= x.date &&
          (y.until || y.date) >= x.date &&
          (y.date < x.date || y.time < x.end) &&
          ((y.until || y.date) > x.date || (y.end || y.time) > x.time)
      );
    if (clash) warnings.push(x.date + " · " + x.title + " overlaps " + clash.title);
  }
  return {
    courses: created,
    updates,
    linked,
    items: added,
    journeys: journeys.sort((a, b) => a.date.localeCompare(b.date)),
    warnings,
  };
}
export function longDuty(date, off) {
  return [5, 6].includes(dayIndex(date)) || off.includes(date) || off.includes(later(date, 1));
}
export function dutyEvents(date, long, minutes, uuid) {
  const until = later(date, 1),
    end = long ? "17:00" : "09:00";
  const series = uuid();
  return [
    {
      id: uuid(),
      series,
      kind: "RA duty",
      date,
      time: "17:00",
      until,
      end,
      title: "RA duty",
      tag: "Duty shift",
      detail: "Office hours 8 to 10 PM. Rounds at 10 and 11 PM" + (long ? " and midnight." : "."),
    },
    ...[22, 23, ...(long ? [0] : [])].map((h) => ({
      id: uuid(),
      series,
      kind: "RA duty",
      date: h ? date : until,
      time: clock(h * 60),
      end: clock(h * 60 + minutes),
      title: "RA rounds",
      tag: "Rounds",
    })),
  ];
}
export const isShift = (x) =>
  (x.kind === "RA duty" && (!x.tag || ["RA", "Duty shift"].includes(x.tag))) ||
  (x.kind === "Event" &&
    x.time === "17:00" &&
    x.until === later(x.date, 1) &&
    ["09:00", "17:00"].includes(x.end));

function pretty(time) {
  const hour = Number(time.slice(0, 2));
  return (hour % 12 || 12) + time.slice(2) + (hour < 12 ? " AM" : " PM");
}
const span = (x) => (x.time ? pretty(x.time) + (x.end ? " to " + pretty(x.end) : "") : "All day");

const time = (d) =>
  String(d.getHours()).padStart(2, "0") + ":" + String(d.getMinutes()).padStart(2, "0");
// Reserve elapsed hours across the spring clock change. Leave 15 minutes
// after the final round to get back and settle in.
export function sleepWindow(date, long, rounds, bedtime) {
  const bed = mins(bedtime || "23:30");
  const start = new Date(date + "T00:00");
  const afterRounds = (long ? 1440 : 1380) + rounds + 15;
  // Midnight rounds always have at least a half hour before sleep.
  start.setMinutes(Math.max(bed < 720 ? bed + 1440 : bed, afterRounds, long ? 1470 : 0));
  const wake = new Date(+start + 8 * 3600000);
  return { start, wake, from: time(start), to: time(wake) };
}

// One check for both the ranked preview and the final, possibly overridden shift.
export function checkDuty(date, long, items, now = new Date(), rounds = 15, bedtime = "23:30") {
  const next = later(date, 1),
    begin = date + "T17:00",
    stop = next + (long ? "T17:00" : "T09:00");
  const active = items.filter((x) => !x.done && x.date <= next && (x.until || x.date) >= date);
  const shift = active.find((x) => isShift(x) && x.date === date);
  const result = { date, long, score: long ? 2 : 0, reason: "", notes: [] };
  // Both dates touched by overnight duty are protected, even for untimed quizzes.
  const tests = active.filter((x) => !x.studyRef && x.tag !== "Study" && isAssessment(x));
  if (tests.length) {
    result.assessment = tests
      .map((x) => (x.date === next ? "Next day" : "Same day") + " · " + (x.title || x.tag))
      .join(" · ");
    result.assessment = "Test or quiz · " + result.assessment;
  }
  if (shift)
    return {
      ...result,
      booked: true,
      long:
        shift.until === next && ["09:00", "17:00"].includes(shift.end)
          ? shift.end === "17:00"
          : long,
      reason: "Already scheduled · " + span(shift) + (shift.until > date ? " next day" : ""),
    };
  if (result.assessment) return { ...result, reason: result.assessment };
  if (+new Date(begin) <= +now) return { ...result, reason: "Start time has passed" };
  const sleep = sleepWindow(date, long, rounds, bedtime);
  result.sleep = sleep;
  const atStart = active.filter(
    (x) =>
      x.kind === "Class" &&
      !x.tentative &&
      x.date === date &&
      x.time &&
      x.time < "17:00" &&
      x.end &&
      x.end >= "17:00" &&
      x.end <= "17:30" &&
      (!x.until || x.until === date)
  );
  let morning = false;
  for (const x of active) {
    if (["Task", "Assignment"].includes(x.kind)) {
      if (x.date === next || (x.date === date && (!x.time || x.time >= "17:00"))) result.score += 5;
      continue;
    }
    const a = x.date + "T" + (x.time || "00:00");
    const b = (x.until || x.date) + "T" + (x.end || "23:59");
    if (x.date === next && x.time && x.time < "12:00") morning = true;
    if (atStart.includes(x)) {
      result.notes.push("Class ends at " + pretty(x.end) + ". Arrive by 5:30 PM.");
      result.score += 1;
      continue;
    }
    // Only allow a ride inside the class grace period when it gets the
    // resident back on time and follows the class on this same day.
    if (
      x.tag === "Shuttle" &&
      x.title === "Shuttle home" &&
      x.date === date &&
      (!x.until || x.until === date) &&
      x.time &&
      x.end &&
      x.end > x.time &&
      x.end <= "17:30" &&
      atStart.some((c) => c.end <= x.time)
    ) {
      result.notes.push("Shuttle returns at " + pretty(x.end) + ".");
      continue;
    }
    if (a >= stop || b <= begin) continue;
    if (isShift(x))
      return {
        ...result,
        booked: true,
        reason: "Already scheduled · " + span(x) + " (" + x.date + ")",
      };
    const when = span(x) + (x.date === next ? " next day" : "");
    if (x.tentative) {
      result.notes.push("Possible class · " + x.title + " · " + when);
      result.score += 6;
      continue;
    }
    result.reason ||=
      x.tag === "Shuttle"
        ? "Shuttle conflict · " + when + ". Check your ride."
        : "Overlaps " + x.title + " · " + when;
  }
  if (items.some((x) => !x.done && isShift(x) && [later(date, -1), next].includes(x.date)))
    result.reason ||= "Duty on the previous or next day";
  for (const x of active) {
    const task = ["Task", "Assignment"].includes(x.kind);
    if (task && !x.time) continue;
    const at = new Date(x.date + "T" + (x.time || "00:00"));
    if (at >= sleep.start && at < sleep.wake)
      result.reason ||= task ? "Deadline during sleep" : "Early commitment during sleep";
  }
  if (morning) result.score++;
  return result;
}

export function rankDuties(start, items, off, now = new Date(), rounds = 15, bedtime = "23:30") {
  return Array.from({ length: 7 }, (_, i) => {
    const date = later(start, i);
    return checkDuty(date, longDuty(date, off), items, now, rounds, bedtime);
  }).sort(
    (a, b) =>
      Number(!!a.reason) - Number(!!b.reason) || a.score - b.score || a.date.localeCompare(b.date)
  );
}

// Tentative meetings inform duty choices but never create calendar entries or rides.
export function possibleClasses(start, rows, p) {
  const out = [];
  for (const x of rows.filter((x) => meetingMode(x) === "tentative" && x.time && x.end)) {
    for (let i = 0; i <= 7; i++) {
      const date = later(start, i);
      if (
        date < x.from ||
        date > x.to ||
        (p.regularEnd && date > p.regularEnd) ||
        p.off.includes(date)
      )
        continue;
      if (x.days.includes(p.changes?.[date] ?? dayIndex(date)))
        out.push({ kind: "Class", title: x.code, date, time: x.time, end: x.end, tentative: true });
    }
  }
  return out;
}

// Match only future rows created by this importer. Manual events, past
// meetings and other courses are never removed by a semester update.
export function reviewSemester(rows, p, courses, items, uuid, today) {
  const base = semesterPlan(rows, p, courses, items, uuid);
  const belongs = (x) =>
    base.linked.some((row) => row.id === x.course && x.title === row.code + " · " + row.title);
  const prior = items.filter(
    (x) =>
      x.date >= today &&
      !x.source &&
      x.kind === "Class" &&
      x.series &&
      ["Campus", "Online"].includes(x.tag) &&
      belongs(x)
  );
  if (p.freeHour) prior.push(...items.filter((x) => x.date >= today && isFreeHour(x)));
  const result = { ...base, replace: [], remove: [] };
  if (!prior.length) return result;
  const affected = new Set(
    [...prior, ...base.items.filter((x) => x.kind === "Class" || isFreeHour(x))].map((x) => x.date)
  );
  const otherCampus = new Set(
    items.filter((x) => x.kind === "Class" && x.tag === "Campus" && !belongs(x)).map((x) => x.date)
  );
  const old = new Map(prior.map((x) => [x.id, x]));
  for (const x of items) {
    if (
      x.date >= today &&
      !x.source &&
      x.kind === "Event" &&
      affected.has(x.date) &&
      !otherCampus.has(x.date) &&
      ["Shuttle", "Get ready"].includes(x.tag) &&
      x.detail === "Semester commute · Confirm service before leaving."
    )
      old.set(x.id, x);
  }
  const plan = semesterPlan(
    rows,
    p,
    courses,
    items.filter((x) => !old.has(x.id)),
    uuid
  );
  const fresh = [],
    replace = [];
  for (const x of plan.items) {
    if (x.date < today) continue;
    const found = [...old.values()].find(
      (y) => y.kind === x.kind && y.date === x.date && y.title === x.title && y.course === x.course
    );
    if (!found) {
      fresh.push(x);
      continue;
    }
    old.delete(found.id);
    if (
      found.time !== x.time ||
      found.end !== x.end ||
      found.tag !== x.tag ||
      found.detail !== x.detail
    )
      replace.push({ ...found, ...x, id: found.id, series: found.series });
  }
  return { ...plan, items: fresh, replace, remove: [...old.values()] };
}

export function applySemester(data, plan) {
  const drop = new Set(plan.remove.map((x) => x.id));
  const changed = new Map(plan.replace.map((x) => [x.id, x]));
  const revised = new Map(plan.updates.map((x) => [x.id, x]));
  return {
    courses: [...data.courses.map((c) => revised.get(c.id) || c), ...plan.courses],
    items: [
      ...data.items.filter((x) => !drop.has(x.id)).map((x) => changed.get(x.id) || x),
      ...plan.items,
    ],
  };
}
