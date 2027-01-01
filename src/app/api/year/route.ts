import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { z } from "zod";
import { randomUUID } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import { queueScope, queueStatus } from "@/lib/year/notionQueue";
import { isFreeHour } from "@/lib/year/freeHour";
import { isCanvaFlyer } from "@/lib/year/raPlans";
import { replanStudy } from "@/lib/year/replanStudy";
import { studyTargets, validZone } from "@/lib/year/autoStudy";
import { taskStatusForSave } from "@/lib/year/notion";
import { Prisma } from "@prisma/client";

const id = z.uuid();
const date = z.iso.date();
const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
const str = z.string().max(500);
const title = str.trim().min(1);
const detail = z.string().max(2000).optional();
const flyer = z.string().refine(isCanvaFlyer, "Use a Canva design link.").optional();
const entry = z.object({
  id,
  title,
  kind: z.enum(["Task", "Assignment", "Event", "RA duty", "Class"]),
  date,
  time: time.or(z.literal("")).optional(),
  end: time.or(z.literal("")).optional(),
  until: date.or(z.literal("")).optional(),
  detail,
  course: str.optional(),
  priority: z.enum(["High", "Medium", "Low", "Urgent"]).optional(),
  tag: str.optional(),
  done: z.boolean().optional(),
  series: id.optional(),
  file: str.optional(),
  link: z.string().max(1000).optional(),
  flyer,
  notionId: id.optional(),
  notionDone: z.boolean().optional(),
  notionStatus: z.enum(["todo", "in_progress", "missed", "done"]).optional(),
  notionCourse: str.optional(),
  studyRef: z.string().max(500).optional(),
  autoStudy: z.boolean().optional(),
  notionDue: z.union([z.iso.datetime(), z.literal("manual")]).optional(),
  startISO: z.iso.datetime(),
  endISO: z.iso.datetime(),
});
const documentSchema = z.object({
  name: z.string().max(180),
  studyZone: z.string().max(100).refine(validZone).optional(),
  weekStart: z.number().int().min(0).max(1),
  courses: z.array(
    z.object({
      id,
      title,
      code: str,
      term: str,
      color: z.enum(["purple", "peach", "blue", "pink", "green"]),
      detail,
      teacher: str.optional(),
    })
  ),
  goals: z.array(
    z.object({
      id,
      title,
      target: z.number().positive(),
      unit: str,
      date: date.or(z.literal("")),
      travel: z.boolean(),
      detail,
      entries: z.array(z.object({ id, value: z.number(), note: str, date })),
    })
  ),
  habits: z.array(z.object({ id, title, dates: z.array(date) })),
  notes: z.array(z.object({ id, title, detail, date, flyer })),
  files: z.array(z.object({ id, title, course: str, size: z.number(), date })),
  items: z.array(entry),
});
type DocumentData = z.infer<typeof documentSchema>;
const schema = z.object({
  data: documentSchema,
  revision: z.union([z.literal(0), id]),
  versions: z.record(z.string(), z.number()),
});
const scope = "year2027",
  key = "v1";
const where = (userId: string) => ({ userId, scope, key });
const task = (x: z.infer<typeof entry>) => ["Task", "Assignment"].includes(x.kind);
const json = (data: unknown, status = 200) =>
  Response.json(data, { status, headers: { "Cache-Control": "private, no-store" } });
const problem = (error: string, status = 400) => json({ error }, status);
async function owner() {
  return (await getServerSession(authOptions))?.user?.id;
}
const parse = (s?: string) =>
  s ? (JSON.parse(s) as { revision: string; data: DocumentData }) : null;
async function records(db: Prisma.TransactionClient, userId: string, items: DocumentData["items"]) {
  const ids = items.map((x) => x.id);
  const tasks = await db.task.findMany({
    where: { userId, id: { in: ids } },
    select: {
      id: true,
      title: true,
      description: true,
      dueDate: true,
      status: true,
      priority: true,
      updatedAt: true,
    },
  });
  const events = await db.event.findMany({
    where: { userId, id: { in: ids } },
    select: {
      id: true,
      title: true,
      description: true,
      startTime: true,
      endTime: true,
      updatedAt: true,
    },
  });
  return new Map([...tasks, ...events].map((x) => [x.id, x] as const));
}
export async function GET(request: Request) {
  const session = await getServerSession(authOptions);
  const userId = session?.user?.id;
  if (!userId) return problem("Sign in first.", 401);
  const row = await prisma.userData.findUnique({ where: { userId_scope_key: where(userId) } });
  const doc = parse(row?.value);
  // Cover the six adjacent days of a week and the seven-day exam lookahead.
  // Include an extra day on each end for the user's local time zone.
  const requested = Number(new URL(request.url).searchParams.get("year"));
  const year =
    Number.isInteger(requested) && requested >= 1900 && requested <= 9998 ? requested : 2027;
  const start = new Date(Date.UTC(year, 0, -6));
  const end = new Date(Date.UTC(year + 1, 0, 15));
  const ids = doc?.data.items.map((x) => x.id) || [];
  const [tasks, events] = await Promise.all([
    prisma.task.findMany({
      where: { userId, OR: [{ id: { in: ids } }, { dueDate: { gte: start, lt: end } }] },
      select: {
        id: true,
        title: true,
        description: true,
        dueDate: true,
        status: true,
        priority: true,
        updatedAt: true,
      },
    }),
    prisma.event.findMany({
      where: {
        userId,
        OR: [{ id: { in: ids } }, { startTime: { lt: end }, endTime: { gte: start } }],
      },
      select: {
        id: true,
        title: true,
        description: true,
        startTime: true,
        endTime: true,
        role: true,
        category: true,
        location: true,
        updatedAt: true,
      },
    }),
  ]);
  const owned = new Set(ids);
  const links = new Map(
    [...tasks, ...events].filter((r) => owned.has(r.id)).map((r) => [r.id, r] as const)
  );
  return json({
    ...(doc || { revision: 0, data: { name: session?.user?.name || "" } }),
    schedule: {
      tasks: tasks.filter((t) => !owned.has(t.id)),
      events: events.filter((e) => !owned.has(e.id)),
    },
    links: Object.fromEntries(links),
    versions: Object.fromEntries([...links].map(([k, r]) => [k, r.updatedAt.getTime()])),
  });
}
class Conflict extends Error {}
export async function POST(request: Request) {
  const userId = await owner();
  if (!userId || request.headers.get("X-Planner") !== "2027")
    return problem("Sign in again to save.", 403);
  if (Number(request.headers.get("content-length")) > 4300000)
    return problem("This upload is too large.", 413);
  const form = await request.formData().catch(() => null);
  const raw = String(form?.get("payload") ?? "");
  const file = form?.get("file");
  if (raw.length > 1800000)
    return problem("Planner is full. Archive older entries before adding more.", 413);
  let body;
  try {
    body = schema.safeParse(JSON.parse(raw));
  } catch {
    return problem("Invalid planner request.");
  }
  if (!body.success)
    return problem(
      "Check " + body.error.issues[0].path.slice(1).join(" ") + ". " + body.error.issues[0].message
    );
  const { data, revision, versions } = body.data;
  if (new Set(data.items.map((x) => x.id)).size !== data.items.length)
    return problem("Duplicate plan.");
  const doc = { data, revision: randomUUID() };
  const value = JSON.stringify(doc);
  if (Buffer.byteLength(value) > 1500000)
    return problem("Planner is full. Shorten your notes or archive older entries.", 413);
  const row = await prisma.userData.findUnique({ where: { userId_scope_key: where(userId) } });
  const prev = parse(row?.value);
  const conflict = () =>
    problem("Your calendar changed. The latest version is loaded. Please try again.", 409);
  if ((prev?.revision || 0) !== revision) return conflict();
  const added = data.files.filter((x) => !prev?.data.files.some((y) => x.id === y.id));
  const chunks: { key: string; value: string; userId: string; scope: string }[] = [];
  if (added.length) {
    if (
      added.length !== 1 ||
      !file ||
      typeof file === "string" ||
      file.name !== added[0].title ||
      !file.size ||
      file.size > 3 * 1024 * 1024 ||
      !/[.](pdf|docx|txt|csv|png|jpe?g)$/i.test(file.name)
    )
      return problem("Choose a supported syllabus up to 3 MB.");
    const bytes = Buffer.from(await file.arrayBuffer());
    for (let at = 0; at < bytes.length; at += 384000)
      chunks.push({
        userId,
        scope: "yearFile",
        key: added[0].id + "." + String(at).padStart(8, "0"),
        value: bytes.subarray(at, at + 384000).toString("base64"),
      });
  }
  const old = new Map((prev?.data.items || []).map((x) => [x.id, x]));
  const next = new Map(data.items.map((x) => [x.id, x]));
  // A server-created session and a browser save can order identical fields differently.
  const changed = data.items.filter((x) => !isDeepStrictEqual(old.get(x.id), x));
  const removed = [...old.values()].filter((x) => !next.has(x.id));
  const targets = studyTargets([...old.values()], data.items);
  // Resolve existing conflicts only when requested in Study. Accept only
  // future automatic blocks linked to an assignment in the saved planner.
  for (const blockId of form?.getAll("repairStudy") || []) {
    if (typeof blockId !== "string") continue;
    const block = old.get(blockId);
    if (!block?.autoStudy || !block.studyRef || Date.parse(block.startISO) <= Date.now()) continue;
    const parent = block.studyRef.split("/")[0];
    const assignment = next.get(parent);
    if (assignment?.kind === "Assignment" && assignment.autoStudy) targets.add(parent);
  }
  const opening = removed.find((x) => isFreeHour(x) && x.date === form?.get("releaseDate"))?.date;
  if (opening && (targets.size || data.items.some((x) => isFreeHour(x) && x.date === opening)))
    return conflict();
  const removedFiles = prev?.data.files.filter((f) => !data.files.some((y) => y.id === f.id)) || [];
  if (changed.some((x) => old.has(x.id) && old.get(x.id)?.kind !== x.kind))
    return problem("Plan type cannot be changed.");
  if (changed.some((x) => !task(x) && x.endISO <= x.startISO))
    return problem("Choose an end time after the start.");
  try {
    const latest = await prisma.$transaction(
      async (tx) => {
        if (row) {
          const out = await tx.userData.updateMany({
            where: { ...where(userId), updatedAt: row.updatedAt },
            data: { value },
          });
          if (out.count !== 1) throw new Conflict();
        } else await tx.userData.create({ data: { ...where(userId), value } });
        const live = await records(tx, userId, [...old.values()]);
        for (const x of [...changed, ...removed]) {
          if (!old.has(x.id)) continue;
          const linked = live.get(x.id);
          if (!linked && !next.has(x.id)) continue;
          if (!linked || linked.updatedAt.getTime() !== versions[x.id]) throw new Conflict();
        }
        if (chunks.length) await tx.userData.createMany({ data: chunks });
        for (const doc of removedFiles)
          await tx.userData.deleteMany({
            where: { userId, scope: "yearFile", key: { startsWith: doc.id + "." } },
          });
        const taskIds = removed
          .filter(task)
          .filter((x) => {
            const r = live.get(x.id);
            return r && "dueDate" in r && r.dueDate !== null;
          })
          .map((x) => x.id);
        const eventIds = removed.filter((x) => !task(x)).map((x) => x.id);
        if (taskIds.length) {
          await tx.task.updateMany({
            where: { userId, parentTaskId: { in: taskIds } },
            data: { parentTaskId: null },
          });
          await tx.task.deleteMany({ where: { userId, id: { in: taskIds } } });
        }
        if (eventIds.length) await tx.event.deleteMany({ where: { userId, id: { in: eventIds } } });
        const unlinked = [...removed, ...changed].filter(
          (x) => old.get(x.id)?.notionId && next.get(x.id)?.notionId !== old.get(x.id)?.notionId
        );
        if (unlinked.length)
          await tx.userData.deleteMany({
            where: { userId, scope: queueScope, key: { in: unlinked.map((x) => x.id) } },
          });
        const newTasks: Prisma.TaskCreateManyInput[] = [],
          newEvents: Prisma.EventCreateManyInput[] = [];
        for (const x of changed) {
          const base = { title: x.title, description: x.detail || null };
          if (task(x)) {
            const before = live.get(x.id);
            const fields = {
              ...base,
              priority: x.priority?.toLowerCase() || "medium",
              dueDate: new Date(x.startISO),
              status: taskStatusForSave(
                x,
                old.get(x.id),
                before && "status" in before ? before.status : undefined
              ),
            };
            const previous = old.get(x.id);
            // A planner checkbox is a local edit. An import or a new link is not.
            if (
              x.notionId &&
              previous?.notionId === x.notionId &&
              previous.notionStatus === x.notionStatus &&
              before &&
              "status" in before &&
              fields.status !== before.status
            ) {
              await queueStatus(tx, userId, x, fields.status);
            }
            if (old.has(x.id)) await tx.task.update({ where: { id: x.id, userId }, data: fields });
            else
              newTasks.push({
                ...fields,
                userId,
                id: x.id,
                role: x.kind === "Assignment" ? "Student" : "Personal",
              });
          } else {
            const fields = {
              ...base,
              startTime: new Date(x.startISO),
              endTime: new Date(x.endISO),
            };
            if (old.has(x.id)) await tx.event.update({ where: { id: x.id, userId }, data: fields });
            else
              newEvents.push({
                ...fields,
                userId,
                id: x.id,
                category: "Personal",
                role: x.kind === "RA duty" ? "RA" : x.kind === "Class" ? "Student" : "",
              });
          }
        }
        if (newTasks.length) await tx.task.createMany({ data: newTasks });
        if (newEvents.length) await tx.event.createMany({ data: newEvents });
        const study = await replanStudy(tx, userId, doc, targets, opening);
        if (study.added.length || study.removed.length)
          await tx.userData.update({
            where: { userId_scope_key: where(userId) },
            data: { value: JSON.stringify(doc) },
          });
        const touched = await records(tx, userId, [
          ...changed,
          ...study.added.map((x) => entry.parse(x)),
        ]);
        return {
          study,
          stamps: Object.fromEntries([...touched].map(([k, x]) => [k, x.updatedAt.getTime()])),
        };
      },
      { timeout: 15000 }
    );
    return json({
      revision: doc.revision,
      study: latest.study,
      versions: { ...versions, ...latest.stamps },
    });
  } catch (e) {
    if (e instanceof Conflict || (e as { code?: string }).code === "P2002") return conflict();
    console.error("Year planner write failed", (e as { code?: string }).code);
    return problem("Could not save. Please try again.", 500);
  }
}
