import type { Prisma } from "@prisma/client";
import { readPlanner } from "./notionQueue";
import { replanStudy, writeStudyPlanner } from "./replanStudy";
import { studyTargets, validZone, wall } from "./autoStudy";
import { later } from "./study";

type Slot = { id: string; startTime: Date; endTime: Date };

// Called after the mutation, in the same transaction. The live calendar now
// includes the new obstruction (or newly available time).
export async function calendarStudy(
  tx: Prisma.TransactionClient,
  userId: string,
  before: Slot | null,
  after: Slot | null
) {
  if (
    before &&
    after &&
    +before.startTime === +after.startTime &&
    +before.endTime === +after.endTime
  )
    return 0;
  const current = await readPlanner(tx, userId);
  if (!current) return 0;
  const data = current.doc.data;
  const zone = data.studyZone;
  if (!zone || !validZone(zone)) return 0;
  const linked = before && data.items.find((x) => x.id === before.id);
  // A deliberate move of a generated session makes it a manual booking.
  if (linked?.studyRef) {
    if (after) {
      const end = wall(after.endTime, zone);
      Object.assign(linked, wall(after.startTime, zone), {
        until: end.date,
        end: end.time,
        startISO: after.startTime.toISOString(),
        endISO: after.endTime.toISOString(),
        autoStudy: false,
      });
    } else data.items = data.items.filter((x) => x.id !== linked.id);
  }
  const ids = new Set<string>();
  if (after) {
    const blocker = {
      id: after.id,
      kind: "Event",
      startISO: after.startTime.toISOString(),
      endISO: after.endTime.toISOString(),
    };
    const others = data.items.filter((x) => x.id !== after.id);
    for (const id of studyTargets(others, [...others, blocker])) ids.add(id as string);
  }
  // When time opens up, retry unfilled stages without discarding existing ones.
  const retry = new Set<string>();
  if (before && !linked?.studyRef && before.endTime > new Date()) {
    const from = wall(before.startTime, zone).date,
      through = later(wall(before.endTime, zone).date, 7);
    for (const a of data.items) {
      if (
        a.kind === "Assignment" &&
        a.autoStudy &&
        !a.done &&
        !ids.has(a.id) &&
        a.date >= from &&
        a.date <= through
      )
        retry.add(a.id);
    }
  }
  const moved = await replanStudy(tx, userId, current.doc, ids);
  const filled = await replanStudy(tx, userId, current.doc, retry, "", true);
  if (linked?.studyRef || moved.added.length || moved.removed.length || filled.added.length)
    await writeStudyPlanner(tx, userId, current);
  return moved.missed;
}
