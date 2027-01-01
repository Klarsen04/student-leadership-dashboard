import { later } from "./study.js";

export const freeHourTag = "Campus free hour";
export function freeHourOptions(previous, roles) {
  if (
    roles !== undefined &&
    (!Array.isArray(roles) ||
      roles.length > 20 ||
      roles.some((r) => typeof r !== "string" || !r.trim() || r.length > 100))
  )
    throw Error("Check the campus event names in the semester file.");
  return {
    enabled: true,
    skip: [],
    labels: {},
    roles: [],
    ...previous,
    ...(roles ? { roles: [...new Set(roles.map((x) => x.trim()))] } : {}),
  };
}

export function freeHourDates(p, today = "2027-01-25") {
  const dates = [];
  const end = p.regularEnd || "2027-05-10";
  // These are campus events on actual Tuesdays and Thursdays, independent
  // of which weekday's lectures a makeup day follows.
  for (let date = "2027-01-25"; date <= end && date <= "2027-12-31"; date = later(date, 1)) {
    if (
      date >= today &&
      [2, 4].includes(new Date(date + "T12:00").getDay()) &&
      !p.off.includes(date)
    )
      dates.push(date);
  }
  return dates;
}
export const isFreeHour = (x) =>
  x.kind === "Event" &&
  !x.source &&
  x.tag === freeHourTag &&
  x.series &&
  x.time === "12:30" &&
  x.end === "14:00" &&
  (!x.until || x.until === x.date);

export function freeEvent(date, config, series) {
  return {
    date,
    series,
    kind: "Event",
    title: config.labels[date] || "Campus event",
    tag: freeHourTag,
    time: "12:30",
    end: "14:00",
    detail: "Campus free hour",
  };
}

// Edit just this managed occurrence, never an overlapping personal event.
export function changeFreeHour(items, config, date, patch, uid) {
  const skip = new Set(config.skip);
  if (patch.skip === true) skip.add(date);
  if (patch.skip === false) skip.delete(date);
  const labels = { ...config.labels };
  if (patch.label !== undefined) labels[date] = patch.label;
  const next = { ...config, skip: [...skip], labels };
  const found = items.find((x) => x.date === date && isFreeHour(x));
  let updated = items;
  if (skip.has(date)) updated = items.filter((x) => x !== found);
  else if (found)
    updated = items.map((x) => (x === found ? { ...x, title: labels[date] || "Campus event" } : x));
  else
    updated = [
      ...items,
      { ...freeEvent(date, next, items.find(isFreeHour)?.series || uid()), id: uid() },
    ];
  return { items: updated, config: next };
}
