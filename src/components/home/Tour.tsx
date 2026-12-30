"use client";

import { useEffect, useRef, useState, type ComponentType } from "react";
import { ChevronDown, X } from "lucide-react";

// Keep the scroll timelines, animation runtimes and cassette art out of
// initial navigation. All feature links also work without the optional tour.
export function Tour() {
  const [Scenes, setScenes] = useState<ComponentType | null>(null);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const container = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const media = window.matchMedia(
      "(min-width: 800px) and (min-height: 600px) and (prefers-reduced-motion: no-preference)"
    );
    const closeWhenSmall = () => {
      if (!media.matches) setOpen(false);
    };
    media.addEventListener("change", closeWhenSmall);
    return () => media.removeEventListener("change", closeWhenSmall);
  }, []);
  function close() {
    setOpen(false);
    button.current?.focus({ preventScroll: true });
    container.current?.scrollIntoView({ block: "center" });
  }
  async function toggle() {
    if (open) return close();
    setFailed(false);
    setOpen(true);
    if (Scenes) return;
    setLoading(true);
    try {
      const mod = await import("./TourScenes");
      setScenes(() => mod.TourScenes);
    } catch {
      setFailed(true);
      setOpen(false);
    } finally {
      setLoading(false);
    }
  }
  return (
    <div className="home-tour text-center mt-8" ref={container}>
      <button
        type="button"
        ref={button}
        onClick={toggle}
        disabled={loading}
        aria-expanded={!!(open && Scenes)}
        aria-controls="tour-scenes"
        className="inline-flex items-center gap-2 rounded-full px-5 min-h-11 bg-white border border-black/20 font-semibold hover:bg-[#fff1d3]"
      >
        {loading ? "Loading tour…" : open ? "Close tour" : "Explore the animated tour"}
        <ChevronDown className="size-4" aria-hidden="true" />
      </button>
      {failed && (
        <p role="alert">The tour couldn’t load. Try again or use the feature links above.</p>
      )}
      <div id="tour-scenes">
        {open && Scenes && (
          <>
            <div className="sticky z-40 top-4 h-0 flex justify-end pr-6">
              <button
                type="button"
                onClick={close}
                className="flex items-center gap-1 bg-white shadow-md rounded-full px-4 h-11"
              >
                <X className="size-4" aria-hidden="true" /> Exit tour
              </button>
            </div>
            <Scenes />
          </>
        )}
      </div>
    </div>
  );
}
