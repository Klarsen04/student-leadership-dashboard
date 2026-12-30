import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { userDayKey, userDayKeyAgo, userPeriod } from "@/lib/userTime";

export async function GET(req: NextRequest) {
  const session = await getServerSession(authOptions);
  const userId = session?.user?.id;
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const params = req.nextUrl.searchParams;
  const period = params.get("period");
  const tz = Number(params.get("tz") || 0);
  if (!Number.isInteger(tz) || Math.abs(tz) > 840)
    return NextResponse.json({ error: "Invalid time zone offset" }, { status: 400 });

  const now = new Date();
  const { start, end } = userPeriod(now, tz, period === "month" ? "monthly" : "weekly");
  // The overview combines this week's totals with the rolling chart. Keep the
  // dashboard's week-only response and the monthly totals available separately.
  const chart = period === "overview" || period === "month";
  const midnight = +userPeriod(now, tz, "daily").start;
  const day = 86400000;
  const since = new Date(midnight - 59 * day);
  const chartStart = new Date(midnight - 29 * day);
  const inPeriod = (date: Date) => date >= start && date <= end;
  const days = new Map<
    string,
    { date: string; tasksCompleted: number; events: number; reflections: number }
  >();
  if (chart) {
    for (let i = 29; i >= 0; i--) {
      const date = userDayKeyAgo(now, tz, i);
      days.set(date, { date, tasksCompleted: 0, events: 0, reflections: 0 });
    }
  }

  function streak(keys: Set<string>) {
    let count = 0;
    for (let i = 0; i < 60; i++) {
      if (keys.has(userDayKeyAgo(now, tz, i))) count++;
      else if (i > 0) break;
    }
    return count;
  }

  try {
    const [events, tasks, reflections] = await Promise.all([
      prisma.event.findMany({
        where: {
          userId,
          startTime: { lte: end },
          endTime: { gte: chart && chartStart < start ? chartStart : start },
        },
        select: { category: true, startTime: true, endTime: true, actualMinutes: true },
      }),
      prisma.task.findMany({
        where: {
          userId,
          updatedAt: { gte: since, lte: end },
          OR: [{ status: "done" }, { updatedAt: { gte: start } }],
        },
        select: { updatedAt: true, status: true, hours: true },
      }),
      prisma.reflection.findMany({
        where: { userId, date: { gte: since, lte: end } },
        orderBy: { date: "asc" },
        select: { date: true, type: true, energy: true, mood: true },
      }),
    ]);

    const eventsByCalendar: Record<string, number> = Object.create(null);
    const hoursByCalendar: Record<string, number> = Object.create(null);
    let totalEvents = 0,
      tasksCompleted = 0,
      tasksPending = 0,
      taskHours = 0;
    const doneDays = new Set<string>(),
      reflectionDays = new Set<string>();
    for (const event of events) {
      const entry = chart && days.get(userDayKey(event.startTime, tz));
      if (entry) entry.events++;
      if (event.endTime <= start) continue;
      totalEvents++;
      const cal = event.category || "Personal";
      eventsByCalendar[cal] = (eventsByCalendar[cal] || 0) + 1;
      const mins = event.actualMinutes ?? Math.floor((+event.endTime - +event.startTime) / 60000);
      if (mins > 0 && mins <= 720)
        hoursByCalendar[cal] = (hoursByCalendar[cal] || 0) + Math.round(mins / 6) / 10;
    }
    for (const task of tasks) {
      const done = task.status === "done";
      if (done) {
        const key = userDayKey(task.updatedAt, tz);
        doneDays.add(key);
        const entry = days.get(key);
        if (entry) entry.tasksCompleted++;
      }
      if (!inPeriod(task.updatedAt)) continue;
      if (done) tasksCompleted++;
      else tasksPending++;
      taskHours += task.hours || 0;
    }
    if (taskHours > 0) hoursByCalendar.Tasks = Math.round(taskHours * 10) / 10;
    const wellness = [];
    let reflectionCount = 0;
    for (const row of reflections) {
      const key = userDayKey(row.date, tz);
      reflectionDays.add(key);
      const entry = days.get(key);
      if (entry) entry.reflections++;
      if (!inPeriod(row.date)) continue;
      reflectionCount++;
      if (row.energy || row.mood) wellness.push(row);
    }
    return NextResponse.json({
      eventsByCalendar,
      hoursByCalendar,
      totalEvents,
      tasksCompleted,
      tasksPending,
      taskStreak: streak(doneDays),
      reflectionStreak: streak(reflectionDays),
      reflectionCount,
      wellness,
      daily: [...days.values()],
    });
  } catch (error) {
    console.error("Analytics query error", error);
    return NextResponse.json({ error: "Could not load analytics" }, { status: 503 });
  }
}
