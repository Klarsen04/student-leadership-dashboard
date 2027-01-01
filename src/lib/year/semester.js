import { later } from "./study.js";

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
      (x.days.length && (!validTime(x.time) || !validTime(x.end) || x.time >= x.end))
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
const norm = (s) => (s || "").toLowerCase().replace(/[^a-z0-9]/g, "");
export function semesterPlan(rows, p, courses, items, uuid) {
  validateClasses(rows);
  if (!validateOptions(p)) throw Error("Review the time and date settings.");
  const added = [],
    created = [],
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
    if (!found)
      created.push({
        id,
        title: x.title,
        code: x.code,
        term: x.term,
        detail: x.days.length ? x.room : "Meeting time to be announced. " + x.room,
        color: ["purple", "green", "peach", "blue", "pink"][i % 5],
      });
    if (!x.days.length) continue;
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
  const journeys = [];
  for (const [date, meetings] of byDate) {
    const j = trips(meetings, p);
    if (!j) continue;
    journeys.push({ ...j, date });
    if (p.travel !== false && (!j.out || !j.back))
      warnings.push(date + " has no matching " + (!j.out ? "outbound" : "return") + " shuttle.");
    if (p.travel === false) continue;
    const travel = (time, end, title, tag) =>
      add({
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
export function rankDuties(start, items, off, now = new Date()) {
  return Array.from({ length: 7 }, (_, i) => {
    const date = later(start, i),
      next = later(date, 1),
      long = longDuty(date, off);
    const stop = next + (long ? "T17:00" : "T09:00"),
      begin = date + "T17:00";
    let morning = false,
      reason = "",
      score = long ? 2 : 0;
    if (+new Date(begin) <= +now) reason = "Already started";
    const overlaps = items.filter((x) => !x.done && x.date <= next && (x.until || x.date) >= date);
    for (const x of overlaps) {
      const deadline = ["Task", "Assignment"].includes(x.kind);
      if (deadline) {
        if (x.date === next || (x.date === date && (!x.time || x.time >= "17:00"))) score += 5;
        continue;
      }
      const a = x.date + "T" + (x.time || "00:00");
      const b = (x.until || x.date) + "T" + (x.end || "23:59");
      if (a < stop && b > begin) reason ||= "Overlaps " + x.title;
      if (x.kind === "RA duty" && (!x.tag || x.tag === "Duty shift")) score += 7;
      if (x.date === next && x.time && x.time < "12:00") morning = true;
    }
    if (
      items.some(
        (x) =>
          x.kind === "RA duty" &&
          (!x.tag || x.tag === "Duty shift") &&
          (x.date === later(date, -1) || x.date === next)
      )
    )
      reason ||= "Adjacent duty";
    return { date, long, reason, score: score + (morning ? 1 : 0) };
  }).sort(
    (a, b) =>
      Number(!!a.reason) - Number(!!b.reason) || a.score - b.score || a.date.localeCompare(b.date)
  );
}
