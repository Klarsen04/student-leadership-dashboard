"use client";

import { useEffect, type RefObject } from "react";

// These four one-shot transitions don't need a scroll timeline or an
// animation library. Keep them out of the critical path on phones.
export function useIntroCalEntrance(root: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const node = root.current;
    if (
      !node?.animate ||
      matchMedia("(max-width: 1023px), (prefers-reduced-motion: reduce)").matches
    )
      return;
    try {
      if (sessionStorage.getItem("intro:calendar")) return;
      sessionStorage.setItem("intro:calendar", "1");
    } catch {
      return;
    }
    const animations: Animation[] = [];
    function enter(selector: string, transform: string, duration: number, delay: number) {
      node?.querySelectorAll(selector).forEach((el, i) => {
        animations.push(
          el.animate(
            [
              { opacity: 0, transform },
              { opacity: 1, transform: "none" },
            ],
            {
              duration,
              delay: delay + 50 * i,
              easing: "cubic-bezier(.22,1,.36,1)",
              fill: "backwards",
            }
          )
        );
      });
    }
    enter(".intro-cal-title", "translateY(-10px)", 500, 0);
    enter(".intro-cal-tabs", "translateY(8px)", 400, 120);
    enter(".intro-cal-grid", "translateY(16px) scale(.985)", 550, 200);
    enter(".intro-cal-col", "translateY(-8px)", 400, 350);
    return () => animations.forEach((a) => a.cancel());
  }, [root]);
}
