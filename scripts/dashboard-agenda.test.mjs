import test from "node:test";
import assert from "node:assert/strict";
import { dayAgenda } from "../src/lib/dashboard-agenda.ts";
const event = (id, startTime, endTime) => ({ id, startTime, endTime });
const shift = event("duty", "2027-01-29T17:00", "2027-01-30T17:00");
const round = event("round", "2027-01-29T23:00", "2027-01-29T23:15");
const last = event("midnight", "2027-01-30T00:00", "2027-01-30T00:15");
test("rounds are visible during a long duty and midnight belongs to tomorrow", () => {
  const now = new Date("2027-01-29T23:05");
  const rows = [last, shift, round];
  const today = dayAgenda(rows, now, now);
  assert.equal(today.active, round);
  assert.equal(today.next, undefined);
  const tomorrow = dayAgenda(rows, new Date("2027-01-30T12:00"), now);
  assert.equal(tomorrow.next, last);
  assert.deepEqual(tomorrow.rows, [shift, last]);
});
test("the next departure skips all day entries and finished appointments", () => {
  const now = new Date("2027-01-25T10:11");
  const shuttle = event("bus", "2027-01-25T10:30", "2027-01-25T10:50");
  const earlier = event("morning", "2027-01-25T10:00", "2027-01-25T10:11");
  const block = { ...event("whole", "2027-01-25T00:00", "2027-01-25T23:59"), allDay: true };
  const day = dayAgenda([shuttle, block, earlier], now, now);
  assert.equal(day.next, shuttle);
  assert.equal(day.active, undefined);
  assert.equal(day.rows.length, 3);
});
test("events ending exactly at midnight stay on the previous day across DST", () => {
  for (const date of ["2027-03-14", "2027-11-07"]) {
    const day = new Date(date + "T12:00");
    const rows = [
      event("old", new Date(+day - 86400000).toISOString(), date + "T00:00"),
      event("late", date + "T23:30", date + "T23:45"),
    ];
    assert.deepEqual(dayAgenda(rows, day, day).rows, [rows[1]]);
  }
});
