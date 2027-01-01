"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { addDays, format, isSameDay } from "date-fns";
import { CalendarDays } from "lucide-react";
import { classOccurrences } from "@/components/calendar/engines/classEvents";
import type { EngineEvent } from "@/components/calendar/engines/types";
import { CLASSES, validDay } from "@/lib/schedule";
import { useScheduleRefresh } from "@/lib/useScheduleRefresh";
import { useSyncedSetting } from "@/lib/synced-setting";
import { semesterSettings } from "@/lib/year/semester";
import { blockStatus, boardBlocks, type Block } from "@/lib/boardSchedule";

export function useCalendarCards(day: string) {
  const { value: classes } = useSyncedSetting(CLASSES);
  const { value: settings } = useSyncedSetting(semesterSettings);
  const [result, setResult] = useState<{ day: string; events: EngineEvent[]; failed: boolean }>();
  const [now, setNow] = useState(Date.now);
  const request = useRef<AbortController | null>(null);
  const refresh = useCallback(async () => {
    if (!day) return;
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    const start = new Date(day + "T00:00");
    const range = new URLSearchParams({
      schedule: "agenda",
      start: start.toISOString(),
      end: addDays(start, 1).toISOString(),
    });
    try {
      const response = await fetch("/api/calendar?" + range, {
        signal: controller.signal,
        cache: "no-store",
      });
      if (!response.ok) throw new Error();
      const events = await response.json();
      if (!Array.isArray(events)) throw new Error();
      if (!controller.signal.aborted) setResult({ day, events, failed: false });
    } catch {
      if (!controller.signal.aborted) setResult({ day, events: [], failed: true });
    }
  }, [day]);
  useEffect(() => {
    void refresh();
    return () => request.current?.abort();
  }, [refresh]);
  useScheduleRefresh(refresh);
  const blocks = useMemo(() => {
    if (!day) return [];
    const meetings = classOccurrences(classes, new Date(day + "T00:00"), 1);
    return boardBlocks(
      [...meetings, ...(result?.day === day ? result.events : [])],
      day,
      settings.rounds
    );
  }, [day, classes, result, settings.rounds]);

  useEffect(() => {
    if (!day) return;
    let timer: number;
    function update() {
      clearTimeout(timer);
      const time = Date.now();
      setNow(time);
      let delay = 60000;
      for (const b of blocks) {
        for (const edge of [b.start, (b.start + b.end) / 2, b.end]) {
          if (edge > time) delay = Math.min(delay, Math.ceil(edge - time));
        }
      }
      if (!document.hidden) timer = window.setTimeout(update, delay);
    }
    update();
    document.addEventListener("visibilitychange", update);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", update);
    };
  }, [day, blocks]);
  const cards = blocks.map((b) => ({
    ...b,
    status: blockStatus(b, now),
    active: now >= b.start && now < b.end,
  }));
  const notice =
    result?.day !== day ? (
      <p role="status">Loading calendar…</p>
    ) : result.failed ? (
      <p role="alert">
        Calendar unavailable.{" "}
        <button className="underline" onClick={refresh}>
          Retry
        </button>
      </p>
    ) : cards.length ? (
      <p>Calendar items move to In Progress halfway through and Done at the end.</p>
    ) : null;
  return { cards, notice };
}

export type CalendarCard = Block & { status: string; active: boolean };
const labels: Record<string, string> = { todo: "To Do", in_progress: "In Progress", done: "Done" };

export function CalendarCards({
  cards,
  day,
  showStatus = false,
}: {
  cards: CalendarCard[];
  day: string;
  showStatus?: boolean;
}) {
  return cards.map((card) => {
    const pattern = isSameDay(card.start, card.end) ? "h:mm a" : "EEE h:mm a";
    return (
      <Link
        key={card.id}
        prefetch={false}
        href={"/calendar?view=day&date=" + day + "&event=" + encodeURIComponent(card.sourceId)}
        className="block min-w-0 rounded-xl border border-purple-200 bg-purple-50 p-3 text-sm text-slate-900 hover:bg-purple-100 focus-visible:ring-2 focus-visible:ring-purple-600"
      >
        <span className="flex items-center gap-1 text-xs text-purple-900">
          <CalendarDays size={14} aria-hidden /> Calendar{card.active && " · Now"}
          {showStatus && " · " + labels[card.status]}
        </span>
        <strong className="block my-1 [overflow-wrap:anywhere]">{card.title}</strong>
        <span className="block text-xs">
          {format(card.start, pattern)} – {format(card.end, pattern)}
        </span>
      </Link>
    );
  });
}

export function PlannerSchedule({
  day,
  filter,
  onDay,
}: {
  day: string;
  filter: string;
  onDay: (date: string) => void;
}) {
  const { cards, notice } = useCalendarCards(day);
  const visible = cards.filter(
    (c) => filter === "All" || (filter === "Done" ? c.status === "done" : c.status !== "done")
  );
  return (
    <section className="my-4 space-y-2">
      <div className="row wrap">
        <h3>From Calendar</h3>
        <input
          type="date"
          aria-label="Schedule date"
          value={day}
          onChange={(e) => {
            if (validDay(e.target.value)) onDay(e.target.value);
          }}
        />
      </div>
      <div className="text-sm">{notice}</div>
      <CalendarCards cards={visible} day={day} showStatus />
      {!visible.length && !notice && <p>No timed events for this day.</p>}
      <h3 className="pt-3">My tasks</h3>
    </section>
  );
}
