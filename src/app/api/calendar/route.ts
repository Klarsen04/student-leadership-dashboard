import { readPlanner } from "@/lib/year/notionQueue";
import { calendarStudy } from "@/lib/year/calendarStudy";
import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { syncGoogleCalendar } from "@/lib/google-calendar";
import { calendarSidebar } from "@/lib/calendarSummary";
import { validDay } from "@/lib/schedule";
import { createEventSchema } from "@/lib/validations";

export async function GET(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { searchParams } = new URL(req.url);
  const start = searchParams.get("start");
  const end = searchParams.get("end");
  const role = searchParams.get("role");

  const where: Record<string, unknown> = { userId: session.user.id };
  if (start && end) {
    where.startTime = { lte: new Date(end) };
    where.endTime = { gte: new Date(start) };
  }
  if (role) where.role = role;

  // The schedule needs neither interactions nor full task documents. On narrow
  // screens the desktop sidebar is absent, so only fetch unscheduled and
  // nearby open tasks. Pad the window to include date-only UTC midnight markers.
  const schedule = searchParams.get("schedule");
  if (start && end && schedule === "agenda") {
    const from = new Date(start);
    const to = new Date(end);
    if (!(from < to)) return NextResponse.json({ error: "Invalid range" }, { status: 400 });
    const rows = await prisma.event.findMany({
      where: { ...where, startTime: { lt: to }, endTime: { gt: from } },
      select: {
        id: true,
        title: true,
        startTime: true,
        endTime: true,
        category: true,
        role: true,
        location: true,
        isLed: true,
      },
      orderBy: { startTime: "asc" },
    });
    return NextResponse.json(rows);
  }
  if (start && end && (schedule === "compact" || schedule === "full")) {
    const from = +new Date(start);
    const to = +new Date(end);
    if (!(from < to)) return NextResponse.json({ error: "Invalid range" }, { status: 400 });
    const [planner, events, rows] = await Promise.all([
      readPlanner(prisma, session.user.id),
      prisma.event.findMany({
        where: { ...where, startTime: { lt: new Date(to) }, endTime: { gt: new Date(from) } },
        select: {
          id: true,
          title: true,
          startTime: true,
          endTime: true,
          category: true,
          role: true,
          location: true,
          description: true,
          isLed: true,
          actualMinutes: true,
        },
        orderBy: { startTime: "asc" },
      }),
      prisma.task.findMany({
        where: {
          userId: session.user.id,
          ...(schedule === "compact"
            ? {
                status: { not: "done" },
                OR: [
                  { dueDate: null },
                  { dueDate: { gte: new Date(from - 86400000), lt: new Date(to + 86400000) } },
                ],
              }
            : {}),
        },
        select: {
          id: true,
          title: true,
          priority: true,
          dueDate: true,
          status: true,
          description: true,
          role: true,
        },
        orderBy: [{ dueDate: "asc" }, { id: "asc" }],
      }),
    ]);
    // Opt in so older clients still receive their original full list.
    const sidebarDay = searchParams.get("sidebarDay");
    const result =
      schedule === "full" && validDay(sidebarDay)
        ? calendarSidebar(rows, from, to, sidebarDay)
        : { tasks: rows };
    const rank: Record<string, number> = { urgent: 0, high: 1, medium: 2, low: 3 };
    result.tasks.sort((a, b) => (rank[a.priority] ?? 9) - (rank[b.priority] ?? 9));
    const meetings = new Map(
      planner?.doc.data.items.filter((x) => x.kind === "Class").map((x) => [x.id, x])
    );
    return NextResponse.json({
      events: events.map((event) => {
        const cls = meetings.get(event.id);
        return cls
          ? {
              ...event,
              plannerCourse: cls.course || cls.series || cls.title,
              location: event.location || event.description || cls.detail || null,
            }
          : event;
      }),
      ...result,
    });
  }

  const events = await prisma.event.findMany({
    where,
    include: { interactions: true },
    orderBy: { startTime: "asc" },
  });

  return NextResponse.json(events);
}

export async function POST(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await req.json();

  if (body.action === "sync") {
    const start = body.start || new Date().toISOString();
    const end = body.end || new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();

    const allSynced = [];

    // Sync Google Calendar
    const googleSynced = await syncGoogleCalendar(session.user.id, start, end);
    allSynced.push(...googleSynced);

    return NextResponse.json({ synced: allSynced.length, events: allSynced });
  }

  const parsed = createEventSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  }

  const { data } = parsed;
  if (!(new Date(data.endTime) > new Date(data.startTime)))
    return NextResponse.json({ error: "End must follow start" }, { status: 400 });
  const userId = session.user.id;
  const { event, missed } = await prisma.$transaction(
    async (tx) => {
      const event = await tx.event.create({
        data: {
          title: data.title,
          description: data.description,
          startTime: new Date(data.startTime),
          endTime: new Date(data.endTime),
          category: data.category,
          role: data.role,
          location: data.location,
          isLed: data.isLed,
          actualMinutes: data.actualMinutes ?? null,
          userId,
        },
      });

      return { event, missed: await calendarStudy(tx, userId, null, event) };
    },
    { timeout: 15000 }
  );
  return NextResponse.json(event, { status: 201, headers: { "X-Study-Missed": String(missed) } });
}

export async function PATCH(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await req.json();
  const { id, ...fields } = body;
  if (!id) return NextResponse.json({ error: "ID required" }, { status: 400 });

  const userId = session.user.id;
  return prisma.$transaction(
    async (tx) => {
      const data: Record<string, unknown> = {};
      let prior = null;
      if (fields.startTime !== undefined || fields.endTime !== undefined) {
        const before = await tx.event.findFirst({ where: { id, userId } });
        prior = before;
        if (!before) return NextResponse.json({ error: "Event unavailable" }, { status: 404 });
        if (
          !(
            new Date(fields.endTime ?? before.endTime) >
            new Date(fields.startTime ?? before.startTime)
          )
        )
          return NextResponse.json({ error: "End must follow start" }, { status: 400 });
      }
      if (fields.description !== undefined) data.description = fields.description || null;
      if (fields.title !== undefined) data.title = fields.title;
      if (fields.startTime !== undefined) data.startTime = new Date(fields.startTime);
      if (fields.endTime !== undefined) data.endTime = new Date(fields.endTime);
      if (fields.location !== undefined) data.location = fields.location || null;
      if (fields.category !== undefined) data.category = fields.category;
      if (fields.role !== undefined) data.role = fields.role;
      if (fields.isLed !== undefined) data.isLed = fields.isLed;
      if (fields.attended !== undefined) data.attended = fields.attended;
      if (fields.actualMinutes !== undefined) data.actualMinutes = fields.actualMinutes;

      const event = await tx.event.update({
        where: { id, userId },
        data,
      });

      const missed = prior ? await calendarStudy(tx, userId, prior, event) : 0;
      return NextResponse.json(event, { headers: { "X-Study-Missed": String(missed) } });
    },
    { timeout: 15000 }
  );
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
  await prisma.$transaction(
    async (tx) => {
      const prior = await tx.event.delete({ where: { id, userId } });
      await calendarStudy(tx, userId, prior, null);
    },
    { timeout: 15000 }
  );
  return NextResponse.json({ success: true });
}
