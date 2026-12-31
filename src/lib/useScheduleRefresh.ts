"use client";
import { useEffect, useRef } from "react";

// A visible device will pick up remote writes without needing to reload.
// Hidden tabs sleep. In-page edits (e.g. the bell) also invalidate the board.
export function scheduleChanged(fromNotion = false) {
  if (!fromNotion) window.dispatchEvent(new Event("leadora:check-notion"));
  window.dispatchEvent(new Event("leadora:schedule"));
  if (typeof BroadcastChannel !== "undefined") {
    const channel = new BroadcastChannel("leadora:schedule");
    channel.postMessage("refresh");
    channel.close();
  }
}
export function useScheduleRefresh(refresh: () => void) {
  const current = useRef(refresh);
  current.current = refresh;
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const run = () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        if (!document.hidden && navigator.onLine !== false) current.current();
      }, 120);
    };
    const channel =
      typeof BroadcastChannel !== "undefined" ? new BroadcastChannel("leadora:schedule") : null;
    channel?.addEventListener("message", run);
    const interval = setInterval(run, 30000);
    const events = ["focus", "online", "pageshow", "leadora:schedule"];
    events.forEach((name) => window.addEventListener(name, run));
    document.addEventListener("visibilitychange", run);
    return () => {
      channel?.close();
      clearInterval(interval);
      clearTimeout(timer);
      events.forEach((name) => window.removeEventListener(name, run));
      document.removeEventListener("visibilitychange", run);
    };
  }, []);
}
