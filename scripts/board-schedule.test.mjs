import test from "node:test";
import assert from "node:assert/strict";
import { boardBlocks, blockStatus } from "../src/lib/boardSchedule.ts";
import { classOccurrences } from "../src/components/calendar/engines/classEvents.ts";

const day = "2027-05-07";
const next = "2027-05-08";
const row = (id, title, start, end, role = "RA") => ({
  id,
  title,
  startTime: day + "T" + start,
  endTime: end.includes("T") ? end : day + "T" + end,
  role,
  category: "Personal",
});
const shift = row("s", "Duty shift", "17:00", next + "T17:00");
test("short duty includes office hours and two rounds, with no midnight round", () => {
  const short = { ...shift, endTime: next + "T09:00" };
  const cards = boardBlocks([short], day, 20);
  assert.deepEqual(
    cards.map((c) => c.title),
    ["Duty shift", "RA office hours", "RA rounds", "RA rounds"]
  );
  assert.deepEqual(
    cards.map((c) => new Date(c.start).getHours()),
    [17, 20, 22, 23]
  );
  assert.equal(cards[1].end - cards[1].start, 7200000);
  assert.equal(cards[2].end - cards[2].start, 1200000);
  assert.deepEqual(
    boardBlocks([short], next, 20).map((c) => c.id),
    ["s"]
  );
});
test("saved rounds override defaults and midnight belongs to the following day", () => {
  const round = row("r", "RA rounds", "22:00", "22:30");
  const office = row("o", "Office hours", "20:00", "22:00");
  const cards = boardBlocks([shift, shift, round, office], day, 15);
  assert.deepEqual(
    cards.map((c) => c.id),
    ["s", "o", "r", "s/23"]
  );
  const after = boardBlocks([shift], next, 15);
  assert.deepEqual(
    after.map((c) => c.id),
    ["s", "s/24"]
  );
  assert.equal(new Date(after[1].start).getHours(), 0);
  const saved = { ...round, startTime: next + "T00:00", endTime: next + "T00:15" };
  assert.deepEqual(
    boardBlocks([shift, saved], next, 15).map((c) => c.id),
    ["s", "r"]
  );
});
test("classes, shuttles and ordinary events change status exactly at midpoint and end", () => {
  const meeting = classOccurrences(
    [
      {
        id: "course",
        days: ["Fri"],
        startTime: "09:00",
        endTime: "10:00",
        title: "Lab",
        startDate: day,
        endDate: day,
      },
    ],
    new Date(day + "T00:00"),
    1
  );
  const shuttle = row("bus", "Shuttle", "08:30", "08:50", "Student");
  const events = [...meeting, shuttle, row("prep", "Get ready", "07:30", "08:30", "")];
  const cards = boardBlocks(events, day, 15);
  assert.deepEqual(
    cards.map((c) => c.title),
    ["Get ready", "Shuttle", "Lab"]
  );
  for (const c of cards) {
    const middle = (c.start + c.end) / 2;
    assert.equal(blockStatus(c, c.start), "todo");
    assert.equal(blockStatus(c, middle - 1), "todo");
    assert.equal(blockStatus(c, middle), "in_progress");
    assert.equal(blockStatus(c, c.end - 1), "in_progress");
    assert.equal(blockStatus(c, c.end), "done");
  }
  assert.deepEqual(boardBlocks(events, next, 15), []);
});
test("date-only and invalid events do not count, other evening meetings get no RA extras", () => {
  const all = row("all", "Holiday", "00:00", "23:59:59", "");
  const evening = row("e", "Lecture", "17:00", "22:00", "Student");
  assert.deepEqual(
    boardBlocks(
      [all, evening, { ...shift, allDay: true }, { ...shift, startTime: "bad" }],
      day,
      15
    ).map((c) => c.id),
    ["e"]
  );
});
test("use actual elapsed time across a clock change and keep midnight local", () => {
  const overnight = { ...shift, startTime: "2027-03-13T17:00", endTime: "2027-03-14T17:00" };
  const [card, round] = boardBlocks([overnight], "2027-03-14", 15);
  assert.equal(new Date(round.start).getHours(), 0);
  assert.equal(blockStatus(card, card.start + (card.end - card.start) / 2), "in_progress");
  if (process.env.TZ === "America/New_York") assert.equal(card.end - card.start, 23 * 3600000);
});
