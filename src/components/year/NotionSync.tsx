"use client";

import { useEffect } from "react";
import { toast } from "sonner";
import { scheduleChanged } from "@/lib/useScheduleRefresh";

// One coordinator for the signed-in owner, including Tasks and Calendar.
export function NotionSync() {
  useEffect(() => {
    let alive = true,
      running = false,
      again = false,
      localEdit = false,
      lastWarning = "",
      blockedUntil = 0;
    let timer: ReturnType<typeof setTimeout>;
    function schedule(delay: number) {
      clearTimeout(timer);
      timer = setTimeout(check, Math.max(delay, blockedUntil - Date.now()));
    }
    function announce(message: string, updates: unknown[] = [], datesChanged = false) {
      if (message && lastWarning !== message)
        toast.warning(message, { id: "notion-status", duration: 9000 });
      if (!message && lastWarning) toast.dismiss("notion-status");
      lastWarning = message;
      window.dispatchEvent(
        new CustomEvent("leadora:notion-result", { detail: { message, updates, datesChanged } })
      );
      if (updates.length || datesChanged) scheduleChanged(true);
    }
    async function check() {
      if (!alive || (document.hidden && !localEdit) || !navigator.onLine) return;
      if (running) {
        again = true;
        return;
      }
      running = true;
      localEdit = false;
      try {
        const response = await fetch("/api/notion/sync", {
          method: "POST",
          headers: {
            "X-Leadora": "status-sync",
            "X-Study-Zone": Intl.DateTimeFormat().resolvedOptions().timeZone,
          },
          cache: "no-store",
          keepalive: true,
        });
        const result = await response.json();
        if (!alive) return;
        if (result.retryAfter) blockedUntil = Date.now() + result.retryAfter * 1000;
        if (!response.ok && !result.error) return;
        if (result.updates || result.error)
          announce(result.error || result.warning || "", result.updates, result.datesChanged);
      } catch {
        if (alive) announce("Notion sync is delayed. Saved changes will retry automatically.");
      } finally {
        running = false;
        if (alive) schedule(again ? 200 : blockedUntil > Date.now() ? 0 : 25000);
        again = false;
      }
    }
    const wake = () => schedule(200);
    // Start a keepalive request even if the user immediately switches to
    // Notion. Hidden tabs still skip periodic reads.
    const changed = () => {
      localEdit = true;
      clearTimeout(timer);
      if (Date.now() < blockedUntil) schedule(0);
      else void check();
    };
    schedule(350);
    window.addEventListener("leadora:check-notion", changed);
    window.addEventListener("focus", wake);
    window.addEventListener("online", wake);
    document.addEventListener("visibilitychange", wake);
    return () => {
      alive = false;
      clearTimeout(timer);
      window.removeEventListener("leadora:check-notion", changed);
      window.removeEventListener("focus", wake);
      window.removeEventListener("online", wake);
      document.removeEventListener("visibilitychange", wake);
    };
  }, []);
  return null;
}
