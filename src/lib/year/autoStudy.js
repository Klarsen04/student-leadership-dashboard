import dayjs from "dayjs";
import utc from "dayjs/plugin/utc.js";
import timezone from "dayjs/plugin/timezone.js";
import { later, suggestStudy } from "./study.js";
dayjs.extend(utc);
dayjs.extend(timezone);

export function validZone(zone) {
  if (typeof zone !== "string" || !zone || zone.length > 100) return false;
  try {
    new Intl.DateTimeFormat("en", { timeZone: zone });
    return true;
  } catch {
    return false;
  }
}

export function wall(instant, zone, task = false) {
  const iso = instant.toISOString();
  if (task && iso.endsWith("T00:00:00.000Z")) return { date: iso.slice(0, 10), time: "" };
  const local = dayjs(instant).tz(zone);
  return { date: local.format("YYYY-MM-DD"), time: local.format("HH:mm") };
}

// Keep local edits when Notion hasn't changed. Conflicting changes remain in
// the import preview, where the user can explicitly accept the new deadline.
export function remoteDeadline(value, span, baseline, local) {
  const raw = (value || (span?.includes(" → ") ? span : "") || "").split(" → ").pop();
  if (!raw || !local || baseline === "manual") return;
  const dateOnly = /^20\d\d-\d\d-\d\d$/.test(raw);
  if (!dateOnly && !/^20\d\d-\d\d-\d\dT\d\d:\d\d.*(?:Z|[+-]\d\d:\d\d)$/.test(raw)) return;
  const instant = new Date(raw);
  if (!Number.isFinite(+instant)) return;
  if (dateOnly && instant.toISOString().slice(0, 10) !== raw) return;
  if (!dateOnly) {
    instant.setUTCSeconds(0, 0);
    if (instant.toISOString().endsWith("T00:00:00.000Z")) instant.setUTCMilliseconds(1);
  }
  const next = instant.toISOString();
  if (next === baseline || (local !== next && local !== baseline)) return;
  return next;
}

export function studyTargets(before, after, now = Date.now()) {
  const old = new Map(before.map((x) => [x.id, x]));
  const selected = new Set();
  const changedBusy = after.filter((x) => {
    const was = old.get(x.id);
    return (
      ["Class", "RA duty", "Event"].includes(x.kind) &&
      (!x.studyRef || !x.autoStudy) &&
      x.startISO &&
      x.endISO &&
      (x.startISO !== was?.startISO || x.endISO !== was?.endISO)
    );
  });
  // A new class, shuttle ride or duty can land over an existing auto booking.
  // Reconsider only affected assignments. Manual and started blocks survive.
  if (changedBusy.length) {
    for (const block of after) {
      if (
        block.kind !== "Event" ||
        !block.studyRef ||
        !block.autoStudy ||
        Date.parse(block.startISO) <= now
      )
        continue;
      if (
        changedBusy.some(
          (x) =>
            Date.parse(block.startISO) < Date.parse(x.endISO) + 600000 &&
            Date.parse(block.endISO) > Date.parse(x.startISO) - 600000
        )
      )
        selected.add(block.studyRef.split("/")[0]);
    }
  }
  for (const item of after) {
    const previous = old.get(item.id);
    old.delete(item.id);
    if (item.kind !== "Assignment" || !item.autoStudy) continue;
    if (
      !previous?.autoStudy ||
      previous.startISO !== item.startISO ||
      !!previous.done !== !!item.done
    )
      selected.add(item.id);
  }
  for (const item of old.values())
    if (item.kind === "Assignment" && item.autoStudy) selected.add(item.id);
  return selected;
}

// Dates in the suggestion engine are wall-clock strings. Convert at the
// boundary only, with the offset for the session day, including DST changes.
export function planAutomatic(targets, busy, settings, zone, now = new Date(), opening = "") {
  const calendar = [...busy, ...targets];
  const added = [];
  const missed = [];
  const today = wall(now, zone).date;
  const stamps = new Map();
  function at(date, time) {
    const key = date + "T" + time;
    if (!stamps.has(key)) stamps.set(key, dayjs.tz(key, zone));
    return stamps.get(key);
  }
  function validSlot(date, from, until, size) {
    if (date < today) return false;
    const start = at(date, from);
    const end = at(date, until);
    return (
      +start > +now &&
      start.format("HH:mm") === from &&
      end.format("HH:mm") === until &&
      end.diff(start, "minute") === size
    );
  }
  const ordered = [...targets].sort(
    (a, b) =>
      a.date.localeCompare(b.date) ||
      (a.time || "24:00").localeCompare(b.time || "24:00") ||
      a.id.localeCompare(b.id)
  );
  for (const item of ordered) {
    if (item.done || item.date < today) continue;
    // A released campus hour is an explicit additional study window. Only
    // move the next automatic stage, and leave every other booking in place.
    let moving;
    if (opening) {
      if (opening < today || item.date < opening || item.date > later(opening, 7)) continue;
      const upcoming = calendar
        .filter((x) => x.studyRef?.startsWith(item.id + "/") && x.date >= opening)
        .sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
      moving = upcoming[0];
      if (moving && (!moving.autoStudy || (moving.date === opening && moving.time < "14:00")))
        continue;
    }
    const sameDay = item.date === (opening || today);
    const start = opening || later(item.date, sameDay ? -6 : -7);
    const deadline = sameDay && item.time ? at(item.date, item.time) : null;
    if (deadline && +deadline <= +now) continue;
    const result = suggestStudy(
      moving ? calendar.filter((x) => x !== moving) : calendar,
      {
        ...settings,
        ...(opening
          ? {
              onlyDate: opening,
              from: "12:30",
              to: "14:00",
              moveStage: moving ? Number(moving.studyRef.split("/").pop()) : undefined,
            }
          : {}),
        start,
        targetId: item.id,
        sameDay,
        wakeAfter: (date, time) => {
          const wake = dayjs(+at(date, time) + 8 * 3600000).tz(zone);
          return wake.hour() * 60 + wake.minute();
        },
        validSlot: (date, from, until, size) =>
          validSlot(date, from, until, size) &&
          (!deadline || +at(date, until) <= +deadline - 600000),
      },
      now
    );
    for (const block of result.proposals) {
      const next = {
        ...block,
        autoStudy: true,
        startISO: at(block.date, block.time).toISOString(),
        endISO: at(block.date, block.end).toISOString(),
      };
      if (moving) calendar.splice(calendar.indexOf(moving), 1);
      added.push(next);
      calendar.push(next);
    }
    if (!opening) missed.push(...result.missed);
  }
  return { added, missed };
}
