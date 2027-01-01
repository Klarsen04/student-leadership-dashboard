import { randomUUID } from "node:crypto";
import type { Prisma } from "@prisma/client";
import { z } from "zod";
import { classOccurrences, findClassForEventId } from "@/components/calendar/engines/classEvents";
import { CLASSES } from "../schedule";
import { studySettings, later } from "./study";
import { planAutomatic, wall, validZone } from "./autoStudy";
import { plannerKey, type Planner, type StoredItem } from "./notionQueue";

const hour = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
const hours = z.object({
  from: hour,
  to: hour,
  duration: z.number().int().min(1).max(180),
  limit: z.number().int().min(1).max(4),
  bedtime: hour.optional(),
  early: z.boolean().optional(),
  shorten: z.boolean().optional(),
  lightReview: z.boolean().optional(),
  days: z.array(z.number().int().min(0).max(6)),
});

export function setStudyDeadline(item: StoredItem, dueDate: Date, zone: string) {
  const { date, time } = wall(dueDate, zone, true);
  item.date = date;
  item.time = time;
  item.startISO = dueDate.toISOString();
  item.endISO = new Date(+dueDate + (time ? 3600000 : 86399000)).toISOString();
}

export async function writeStudyPlanner(
  tx: Prisma.TransactionClient,
  userId: string,
  current: { doc: Planner; updatedAt: Date }
) {
  current.doc.revision = randomUUID();
  const saved = await tx.userData.updateMany({
    where: { ...plannerKey(userId), updatedAt: current.updatedAt },
    data: { value: JSON.stringify(current.doc) },
  });
  if (!saved.count) throw Error("Planner changed");
}

// Run inside the same transaction that saved the assignment. Only events
// explicitly created by automation can be removed. The live events table
// remains authoritative if a block was moved or deleted from Calendar.
export async function replanStudy(
  tx: Prisma.TransactionClient,
  userId: string,
  doc: Planner,
  ids: Set<string>,
  opening = "",
  fillOnly = false
) {
  const data = doc.data;
  const added: StoredItem[] = [];
  const removed: string[] = [];
  let missed = 0;
  const enrolled: string[] = [];
  const result = () => ({ added, removed, missed, enrolled });
  if (opening) {
    const through = later(opening, 7);
    ids = new Set(
      data.items
        .filter((x) => x.kind === "Assignment" && x.date >= opening && x.date <= through)
        .map((x) => x.id)
    );
  }
  if (!ids.size) return result();
  const now = new Date();
  const zone = data.studyZone;
  const owned = data.items.filter(
    (x) => x.kind === "Event" && x.autoStudy && x.studyRef && ids.has(x.studyRef.split("/")[0])
  );
  if (!opening && !fillOnly && owned.length) {
    const live = await tx.event.findMany({
      where: { userId, id: { in: owned.map((x) => x.id) } },
      select: { id: true, startTime: true },
    });
    const keep = new Set(live.filter((e) => e.startTime <= now).map((e) => e.id));
    for (const x of owned) if (!keep.has(x.id)) removed.push(x.id);
    if (removed.length) {
      await tx.event.deleteMany({ where: { userId, id: { in: removed }, startTime: { gt: now } } });
      const gone = new Set(removed);
      data.items = data.items.filter((x) => !gone.has(x.id));
    }
  }
  if (!zone || !validZone(zone)) return result();
  const assignments = data.items.filter(
    (x) => x.kind === "Assignment" && (opening || x.autoStudy) && ids.has(x.id)
  );
  if (!assignments.length) return result();
  const tasks = await tx.task.findMany({
    where: {
      userId,
      id: { in: assignments.map((x) => x.id) },
      status: { not: "done" },
      dueDate: { not: null },
    },
    select: { id: true, title: true, dueDate: true },
  });
  const today = wall(now, zone).date;
  const assignmentById = new Map(assignments.map((a) => [a.id, a]));
  const targets = tasks
    .map((t) => ({
      id: t.id,
      title: t.title,
      kind: "Assignment",
      course: assignmentById.get(t.id)?.course,
      tag: assignmentById.get(t.id)?.tag,
      ...wall(t.dueDate!, zone, true),
    }))
    .filter((x) => x.date >= today);
  if (!targets.length) return result();
  const days = [...new Set(targets.map((x) => x.date))].sort();
  const from = new Date(later(days[0], -8));
  const to = new Date(later(days[days.length - 1], 2));
  const refs = new Map(data.items.filter((x) => x.studyRef).map((x) => [x.id, x.studyRef!]));
  const duties = new Map(data.items.filter((x) => x.kind === "RA duty").map((x) => [x.id, x]));
  const [settings, events, deadlines] = await Promise.all([
    tx.userData.findMany({
      where: {
        userId,
        scope: "setting",
        key: { in: [studySettings.key, CLASSES.key] },
        deletedAt: null,
      },
      select: { key: true, value: true },
    }),
    tx.event.findMany({
      where: {
        userId,
        OR: [
          { startTime: { lt: to }, endTime: { gte: from } },
          { id: { in: [...refs.keys()].filter((id) => ids.has(refs.get(id)!.split("/")[0])) } },
        ],
      },
      select: { id: true, startTime: true, endTime: true, role: true },
    }),
    tx.task.findMany({
      where: { userId, dueDate: { gte: from, lt: to }, status: { not: "done" } },
      select: { id: true, dueDate: true },
    }),
  ]);
  function read(key: string) {
    const row = settings.find((s) => s.key === key);
    return row ? JSON.parse(row.value) : null;
  }
  const parsed = hours.safeParse(read(studySettings.key));
  const config = parsed.success ? parsed.data : studySettings.fallback;
  const classes = CLASSES.revive?.(read(CLASSES.key)) || [];
  const meetings = new Map<
    string,
    { id: string; kind: string; date: string; time: string; end: string }
  >();
  for (const date of days) {
    for (const ev of classOccurrences(classes, new Date(later(date, -7) + "T12:00"), 8)) {
      const cls = findClassForEventId(ev.id, classes);
      if (cls)
        meetings.set(ev.id, {
          id: ev.id,
          kind: "Class",
          date: ev.id.slice(-10),
          time: cls.startTime,
          end: cls.endTime,
        });
    }
  }
  const automatic = new Map(owned.map((x) => [x.id, x]));
  const busy = [
    ...meetings.values(),
    ...events.map((e) => {
      const end = wall(e.endTime, zone);
      return {
        id: e.id,
        kind: duties.has(e.id) || e.role === "RA" ? "RA duty" : "Event",
        tag: duties.get(e.id)?.tag,
        ...wall(e.startTime, zone),
        until: end.date,
        end: end.time,
        studyRef: refs.get(e.id),
        autoStudy: automatic.get(e.id)?.startISO === e.startTime.toISOString() && e.startTime > now,
      };
    }),
    ...deadlines
      .filter((t) => !ids.has(t.id))
      .map((t) => ({ id: t.id, kind: "Task", ...wall(t.dueDate!, zone, true) })),
  ];
  const plan = planAutomatic(targets, busy, config, zone, now, opening);
  missed = plan.missed.length;
  let space = 1500000 - Buffer.byteLength(JSON.stringify(doc));
  for (const block of plan.added) {
    const event: StoredItem = {
      ...block,
      id: randomUUID(),
      kind: "Event",
      detail: block.detail || "",
    };
    const bytes = Buffer.byteLength(JSON.stringify(event)) + 1;
    if (bytes + (opening ? 20 : 0) > space) {
      missed++;
      continue;
    }
    if (opening) {
      const parent = assignmentById.get(block.studyRef.split("/")[0])!;
      if (!parent.autoStudy) {
        parent.autoStudy = true;
        enrolled.push(parent.id);
        space -= 20;
      }
      const previous = owned.find((x) => x.studyRef === block.studyRef);
      if (previous) removed.push(previous.id);
    }
    space -= bytes;
    added.push(event);
  }
  if (opening && removed.length) {
    const deleted = await tx.event.deleteMany({
      where: { userId, id: { in: removed }, startTime: { gt: now } },
    });
    if (deleted.count !== removed.length) throw Error("Study calendar changed");
    data.items = data.items.filter((x) => !removed.includes(x.id));
  }
  if (added.length) {
    await tx.event.createMany({
      data: added.map((x) => ({
        id: x.id,
        userId,
        title: x.title,
        description: x.detail,
        startTime: new Date(x.startISO),
        endTime: new Date(x.endISO),
        role: "Student",
        category: "Personal",
      })),
    });
    data.items.push(...added);
  }
  return result();
}
