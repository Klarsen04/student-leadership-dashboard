import { checkDuty, isShift, longDuty, possibleClasses, trips } from "./semester.js";
import { isAssessment, later } from "./study.js";

export const dutySettings = {
  key: "ra-duty-plan-v1",
  fallback: { start: "2027-01-25", end: "", weekday: 5, weekend: 2 },
};
export function validTargets(q) {
  return (
    [q.start, q.end].every((x) => /^2027-\d\d-\d\d$/.test(x) && later(x, 0) === x) &&
    q.start <= q.end &&
    [q.weekday, q.weekend].every((x) => Number.isInteger(x) && x >= 0 && x <= 15)
  );
}

export const shiftType = (long) => (long ? "Weekend" : "Weekday");

const mins = (t) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
const time = (d) =>
  String(d.getHours()).padStart(2, "0") + ":" + String(d.getMinutes()).padStart(2, "0");
const work = (x) => x.kind === "Task" || x.kind === "Assignment";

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

// Respect existing travel events. Also check current shuttle preferences
// when a timetable changed or a saved class has no generated trip.
function campusTrips(items, p) {
  if (p.travel === false) return [];
  const groups = new Map();
  for (const x of items) {
    if (x.kind !== "Class" || x.tag !== "Campus" || !x.time || !x.end || x.done) continue;
    if (!groups.has(x.date)) groups.set(x.date, []);
    groups.get(x.date).push(x);
  }
  const out = [];
  for (const [date, meetings] of groups) {
    const j = trips(meetings, p);
    const add = (title, time, end, tag) =>
      out.push({ date, kind: "Event", title, time, end, tag, projected: true });
    if (j.out) {
      add("Get ready", j.wake, j.out, "Get ready");
      add("Shuttle to campus", j.out, j.arrive, "Shuttle");
    } else add("No outbound shuttle", "00:00", meetings.map((x) => x.time).sort()[0], "Shuttle");
    if (j.back) add("Shuttle home", j.back, j.home, "Shuttle");
    else
      add(
        "No return shuttle",
        meetings
          .map((x) => x.end)
          .sort()
          .at(-1),
        "23:59",
        "Shuttle"
      );
  }
  return out;
}

function evaluate(date, items, p, bedtime, now) {
  const next = later(date, 1);
  const long = longDuty(date, p.off);
  const result = checkDuty(date, long, items, now);
  const shift = items.find((x) => x.date === date && isShift(x) && !x.done);
  if (shift)
    return {
      ...result,
      booked: true,
      long:
        shift.end === "17:00" && shift.until === next ? true : shift.end === "09:00" ? false : long,
    };
  if (result.reason) return { ...result, booked: false };
  const sleep = sleepWindow(date, long, p.rounds, bedtime);
  let pressure = 0;
  for (const x of items) {
    if (x.done || x.date > next || (x.until || x.date) < date) continue;
    const at = new Date(x.date + "T" + (x.time || "00:00"));
    if (
      x.tentative &&
      at < new Date(next + "T" + (long ? "17:00" : "09:00")) &&
      (x.date === next || x.end > "17:00")
    )
      return { ...result, reason: "Tentative class" };
    if (work(x)) {
      if (x.time && at >= sleep.start && at < sleep.wake)
        return { ...result, reason: "Deadline during sleep" };
      pressure += isAssessment(x) ? 14 : x.priority === "High" || x.priority === "Urgent" ? 7 : 3;
    } else if (at >= sleep.start && at < sleep.wake)
      return { ...result, reason: "Early commitment during sleep" };
  }
  return { ...result, sleep, pressure, score: result.score + pressure };
}

// Keep the best path per monthly count and distance from the previous
// duty. Carry spacing across month boundaries while resetting quotas.
function choose(months, q) {
  let states = [{ weekday: 0, weekend: 0, gap: 5, cost: 0, count: 0, tail: null }];
  for (const month of months) {
    for (const [i, day] of month.days.entries()) {
      const pool = new Map();
      function keep(x) {
        const key = [x.weekday, x.weekend, x.gap].join("/");
        const prev = pool.get(key);
        if (!prev || x.count > prev.count || (x.count === prev.count && x.cost < prev.cost))
          pool.set(key, x);
      }
      for (const prev of states) {
        const s = i === 0 ? { ...prev, weekday: 0, weekend: 0 } : prev;
        keep({ ...s, gap: day.booked ? 0 : Math.min(5, s.gap + 1) });
        const type = day.long ? "weekend" : "weekday";
        if (day.reason || !s.gap || s[type] + month.booked[type] >= q[type]) continue;
        keep({
          ...s,
          [type]: s[type] + 1,
          gap: 0,
          count: s.count + 1,
          cost: s.cost + day.score + [0, 10, 4, 2, 1, 0][s.gap],
          tail: { day, prev: s.tail },
        });
      }
      states = [...pool.values()];
    }
  }
  const best = states.sort((a, b) => b.count - a.count || a.cost - b.cost)[0];
  for (let t = best.tail; t; t = t.prev) t.day.suggested = true;
}

// Simulate just the early return. Keep the real class, ride and any
// unrelated calendar conflicts intact. These options never fill quotas.
function conditionalRide(date, items, meetings, p, bedtime, now) {
  if (p.travel === false) return;
  for (const row of meetings) {
    const departure = row.tentativeReturn;
    if (
      !departure ||
      row.remote ||
      !p.inbound.split(/[\s,]+/).includes(departure) ||
      departure <= row.time ||
      departure >= row.end ||
      mins(departure) + p.ride > 1050
    )
      continue;
    const course = items.find(
      (x) =>
        x.kind === "Class" &&
        !x.done &&
        x.date === date &&
        x.tag === "Campus" &&
        x.course === row.id &&
        x.time === row.time &&
        x.end === row.end
    );
    if (!course) continue;
    if (
      items.some(
        (x) =>
          x !== course &&
          !x.done &&
          x.date === date &&
          x.kind === "Class" &&
          x.tag === "Campus" &&
          x.end > departure
      )
    )
      continue;
    const arrival = mins(departure) + p.ride;
    const home =
      String(Math.floor(arrival / 60)).padStart(2, "0") +
      ":" +
      String(arrival % 60).padStart(2, "0");
    const trial = items.filter(
      (x) =>
        !(
          x.date === date &&
          x.kind === "Event" &&
          x.tag === "Shuttle" &&
          x.title === "Shuttle home" &&
          (x.projected || x.detail === "Semester commute · Confirm service before leaving.")
        )
    );
    // Model travel as time away from the residence until arrival.
    const candidate = evaluate(
      date,
      trial.map((x) => (x === course ? { ...x, end: home } : x)),
      p,
      bedtime,
      now
    );
    if (!candidate.reason) return { departure, home, code: row.code };
  }
}

export function dutyPlan(items, meetings, p, q, bedtime, now = new Date()) {
  if (!validTargets(q)) return [];
  const all = [...items, ...campusTrips(items, p)];
  const months = [];
  let possible = [];
  for (let date = q.start, i = 0; date <= q.end; date = later(date, 1), i++) {
    if (i % 7 === 0) possible = possibleClasses(date, meetings, p);
    const key = date.slice(0, 7);
    if (months.at(-1)?.key !== key)
      months.push({ key, days: [], booked: { weekday: 0, weekend: 0 } });
    const month = months.at(-1);
    const events = all.concat(possible);
    const day = evaluate(date, events, p, bedtime, now);
    if (day.reason.startsWith("Shuttle conflict"))
      day.conditional = conditionalRide(date, events, meetings, p, bedtime, now);
    if (day.booked) month.booked[day.long ? "weekend" : "weekday"]++;
    month.days.push(day);
  }
  choose(months, q);
  return months;
}
