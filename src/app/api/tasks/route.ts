import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { notionOwner, queueStatus, queueScope, readPlanner } from "@/lib/year/notionQueue";
import { replanStudy, setStudyDeadline, writeStudyPlanner } from "@/lib/year/replanStudy";
import { createTaskSchema, updateTaskSchema } from "@/lib/validations";

export async function GET(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { searchParams } = new URL(req.url);
  const status = searchParams.get("status");
  const role = searchParams.get("role");
  const priority = searchParams.get("priority");
  const page = parseInt(searchParams.get("page") || "1");
  const limit = Math.min(parseInt(searchParams.get("limit") || "50"), 100);

  const where: Record<string, unknown> = { userId: session.user.id };
  if (status) where.status = status;
  if (role) where.role = role;
  if (priority) where.priority = priority;

  const [rawTasks, total] = await Promise.all([
    prisma.task.findMany({
      where,
      orderBy: [{ dueDate: "asc" }, { id: "asc" }],
      skip: (page - 1) * limit,
      take: limit,
    }),
    prisma.task.count({ where }),
  ]);

  const priorityOrder: Record<string, number> = { urgent: 0, high: 1, medium: 2, low: 3 };
  const tasks = rawTasks.sort(
    (a, b) => (priorityOrder[a.priority] ?? 9) - (priorityOrder[b.priority] ?? 9)
  );

  return NextResponse.json({ tasks, total, page, limit });
}

async function ensureColumns() {
  try {
    const cols = await prisma.$queryRawUnsafe<any[]>(`PRAGMA table_info(Task)`);
    const names = cols.map((c: any) => c.name);
    if (!names.includes("recurrence")) {
      await prisma.$executeRawUnsafe(`ALTER TABLE "Task" ADD COLUMN "recurrence" TEXT`);
    }
    if (!names.includes("recurrenceEnd")) {
      await prisma.$executeRawUnsafe(`ALTER TABLE "Task" ADD COLUMN "recurrenceEnd" DATETIME`);
    }
    if (!names.includes("parentTaskId")) {
      await prisma.$executeRawUnsafe(`ALTER TABLE "Task" ADD COLUMN "parentTaskId" TEXT`);
    }
  } catch {}
}

let migrated = false;

export async function POST(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (!migrated) {
    await ensureColumns();
    migrated = true;
  }

  const body = await req.json();
  const parsed = createTaskSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  }

  const { data } = parsed;
  const task = await prisma.task.create({
    data: {
      title: data.title,
      status: data.status,
      description: data.description || null,
      dueDate: data.dueDate ? new Date(data.dueDate) : null,
      priority: data.priority,
      role: data.role,
      hours: data.hours ?? null,
      recurrence: data.recurrence || null,
      recurrenceEnd: data.recurrenceEnd ? new Date(data.recurrenceEnd) : null,
      parentTaskId: data.parentTaskId || null,
      userId: session.user.id,
    },
  });

  return NextResponse.json(task, { status: 201 });
}

export async function PATCH(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await req.json();
  const parsed = updateTaskSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  }

  const { id, ...fields } = parsed.data;
  if (fields.focusMinutes !== undefined) {
    const minutes = fields.focusMinutes;
    const updated = await prisma.task.updateMany({
      where: { userId: session.user.id, id, hours: { lte: 24 - minutes / 60 } },
      data: { hours: { increment: minutes / 60 } },
    });
    if (!updated.count) {
      const first = await prisma.task.updateMany({
        where: { userId: session.user.id, id, hours: null },
        data: { hours: minutes / 60 },
      });
      if (!first.count)
        return NextResponse.json(
          { error: "Task unavailable or time would exceed 24 hours" },
          { status: 409 }
        );
    }
    return NextResponse.json(
      await prisma.task.findFirst({ where: { id, userId: session.user.id } })
    );
  }
  const data: Record<string, unknown> = {};
  if (fields.title !== undefined) data.title = fields.title;
  if (fields.description !== undefined) data.description = fields.description;
  if (fields.dueDate !== undefined) data.dueDate = fields.dueDate ? new Date(fields.dueDate) : null;
  if (fields.priority !== undefined) data.priority = fields.priority;
  if (fields.status !== undefined)
    data.status = fields.status === "missed" ? "todo" : fields.status;
  if (fields.role !== undefined) data.role = fields.role;
  if (fields.hours !== undefined) data.hours = fields.hours;
  if (fields.recurrence !== undefined) data.recurrence = fields.recurrence;
  if (fields.recurrenceEnd !== undefined)
    data.recurrenceEnd = fields.recurrenceEnd ? new Date(fields.recurrenceEnd) : null;
  if (fields.parentTaskId !== undefined) data.parentTaskId = fields.parentTaskId || null;

  const userId = session.user.id;
  const status = fields.status;
  if (status || fields.dueDate !== undefined) {
    const updated = await prisma.$transaction(
      async (tx) => {
        const planner = await readPlanner(tx, userId);
        const item = planner?.doc.data.items.find(
          (x) => x.id === id && x.kind === "Assignment" && (x.notionId || x.autoStudy)
        );
        if (status === "missed" && (!item?.notionId || !notionOwner(userId))) return null;
        const before = item?.autoStudy
          ? await tx.task.findFirst({
              where: { id, userId },
              select: { status: true, dueDate: true },
            })
          : null;
        const task = await tx.task.update({ where: { id, userId }, data });
        if (item && status) await queueStatus(tx, userId, item, status);
        if (
          planner &&
          item &&
          before &&
          ((before.status === "done") !== (task.status === "done") ||
            before.dueDate?.getTime() !== task.dueDate?.getTime())
        ) {
          item.done = task.status === "done";
          if (task.dueDate && planner.doc.data.studyZone)
            setStudyDeadline(item, task.dueDate, planner.doc.data.studyZone);
          await replanStudy(tx, userId, planner.doc, new Set([id]));
          await writeStudyPlanner(tx, userId, planner);
        }
        return task;
      },
      { timeout: 15000 }
    );
    return updated
      ? NextResponse.json(updated)
      : NextResponse.json({ error: "Assignment not linked" }, { status: 400 });
  }
  const task = await prisma.task.update({ where: { id, userId }, data });
  return NextResponse.json(task);
}

export async function DELETE(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { searchParams } = new URL(req.url);
  const id = searchParams.get("id");
  if (!id) return NextResponse.json({ error: "ID required" }, { status: 400 });

  const userId = session.user.id;
  const deleted = await prisma.$transaction(async (tx) => {
    const task = await tx.task.findFirst({ where: { id, userId } });
    if (!task) return false;
    const scope = "task-skip";
    if (task.parentTaskId) {
      const parent = await tx.task.findFirst({ where: { id: task.parentTaskId, userId } });
      const prefix = "repeat-" + task.parentTaskId + "-";
      const legacy =
        parent?.recurrence &&
        parent.title === task.title &&
        task.dueDate?.toISOString().endsWith("T00:00:00.000Z") &&
        task.dueDate.getTime() !== parent.dueDate?.getTime();
      const key = id.startsWith(prefix)
        ? id
        : legacy
          ? prefix + task.dueDate!.toISOString().slice(0, 10)
          : null;
      if (key && parent?.recurrence) {
        const identity = { userId, scope, key };
        await tx.userData.upsert({
          where: { userId_scope_key: identity },
          create: { ...identity, value: parent.id },
          update: { value: parent.id },
        });
      }
    }
    const ids = new Set([id]);
    let level = [id];
    while (level.length) {
      const children = await tx.task.findMany({
        where: { userId, parentTaskId: { in: level } },
        select: { id: true },
      });
      level = children.map((row) => row.id).filter((child) => !ids.has(child));
      level.forEach((child) => ids.add(child));
    }
    await tx.userData.deleteMany({ where: { userId, scope, value: { in: [...ids] } } });
    await tx.userData.deleteMany({ where: { userId, scope: queueScope, key: { in: [...ids] } } });
    await tx.task.deleteMany({ where: { userId, id: { in: [...ids] } } });
    const planner = await readPlanner(tx, userId);
    if (
      planner?.doc.data.items.some((x) => x.kind === "Assignment" && x.autoStudy && ids.has(x.id))
    ) {
      planner.doc.data.items = planner.doc.data.items.filter((x) => !ids.has(x.id));
      await replanStudy(tx, userId, planner.doc, ids);
      await writeStudyPlanner(tx, userId, planner);
    }
    return true;
  });
  return NextResponse.json({ success: deleted }, { status: deleted ? 200 : 404 });
}
