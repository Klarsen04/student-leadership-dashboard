"use client";
import { useState, useMemo } from "react";
import { BookOpen, CalendarPlus, FileUp, GraduationCap } from "lucide-react";
import { fmt, hm, uid, add } from "@/lib/year/planner";
import { suggestStudy } from "@/lib/year/study";
import { useSyncedSetting } from "@/lib/synced-setting";

const settings = {
  key: "study-hours-v1",
  fallback: { from: "17:00", to: "21:00", days: [0, 1, 2, 3, 4, 5, 6], duration: 45, limit: 2 },
};
const stamp = (x) => [x.studyRef, x.date, x.time, x.end].join("|");
const day = (d) => fmt(d, { weekday: "short", month: "short", day: "numeric" });
export default function Study({ items, data, date, today, busy, save, go, edit, ready }) {
  const { value: p, setValue, hydrated } = useSyncedSetting(settings);
  const [skip, skipSet] = useState([]);
  const set = (change) => {
    skipSet([]);
    setValue({ ...p, ...change });
  };
  const result = useMemo(() => suggestStudy(items, { ...p, start: date }), [p, items, date]);
  const selected = result.proposals.filter((x) => !skip.includes(stamp(x)));
  const saved = items
    .filter((x) => x.studyRef && x.date >= date && x.date <= add(date, 6))
    .sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
  const [h, m] = p.from.split(":").map(Number),
    [endH, endM] = p.to.split(":").map(Number);
  const invalid = !p.days.length || !p.from || !p.to || (endH - h) * 60 + endM - m < p.duration;
  async function publish() {
    const check = suggestStudy(items, { ...p, start: date }).proposals;
    if (!selected.every((x) => check.some((y) => stamp(x) === stamp(y)))) return set({});
    if (
      await save(
        { items: [...data.items, ...selected.map((x) => ({ ...x, id: uid() }))] },
        "Study blocks added to both calendars"
      )
    )
      go("Calendar", date, "Week");
  }
  if (!hydrated || !ready) return <p>Loading your classes and available hours…</p>;
  return (
    <div className="academicFlow">
      <section className="card">
        <h3>
          <BookOpen size={19} /> Your study week
        </h3>
        <p>
          Choose when you’re free. Leadora suggests up to three sessions before a test, two before
          an assignment is due and one review after each class. Only checked sessions go on your
          calendars when you choose Schedule.
        </p>
        <div className="actions">
          <button className="soft" onClick={() => edit("Syllabus")}>
            <FileUp size={16} />
            Upload syllabus
          </button>
          <button className="soft" onClick={() => edit("Assignment")}>
            Add assignment
          </button>
          <button className="soft" onClick={() => edit("Class")}>
            <GraduationCap size={16} />
            Add class time
          </button>
          <button className="soft" onClick={() => edit("Assignment", { title: "Test · " })}>
            Add test
          </button>
          <button className="soft" onClick={() => go("Notion")}>
            Import from Notion
          </button>
        </div>
        <div className="studyFields">
          <label>
            Week starting
            <input
              type="date"
              value={date}
              onChange={(e) => {
                if (e.target.value) {
                  skipSet([]);
                  go("Study", e.target.value);
                }
              }}
            />
          </label>
          {["from", "to"].map((name) => (
            <label key={name}>
              {name === "from" ? "Free from" : "Until"}
              <input
                type="time"
                value={p[name]}
                onChange={(e) => {
                  if (e.target.value) set({ [name]: e.target.value });
                }}
              />
            </label>
          ))}
          <label>
            Session
            <select value={p.duration} onChange={(e) => set({ duration: Number(e.target.value) })}>
              {[25, 30, 45, 60, 90].map((n) => (
                <option key={n} value={n}>
                  {n} min
                </option>
              ))}
            </select>
          </label>
          <label>
            Daily limit
            <select value={p.limit} onChange={(e) => set({ limit: Number(e.target.value) })}>
              {[1, 2, 3, 4].map((n) => (
                <option key={n}>{n}</option>
              ))}
            </select>
          </label>
        </div>
        <div className="actions">
          {date !== today && (
            <button
              className="soft"
              onClick={() => {
                skipSet([]);
                go("Study", today);
              }}
            >
              Start today
            </button>
          )}
          {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((name, i) => (
            <button
              className="soft"
              key={name}
              aria-pressed={p.days.includes(i)}
              onClick={() =>
                set({ days: p.days.includes(i) ? p.days.filter((d) => d !== i) : [...p.days, i] })
              }
            >
              {name}
            </button>
          ))}
        </div>
        <p>
          Leadora leaves a 10-minute gap around calendar events, RA shifts and timed deadlines. It
          reserves one hour for tests with no end time. Suggestions refresh as your calendar
          changes.
        </p>
      </section>
      <section className="card">
        <h3>
          {day(date)} – {day(add(date, 6))}
        </h3>
        {invalid ? (
          <p role="alert">Choose a day and a time window long enough for a study session.</p>
        ) : (
          <>
            {result.proposals.map((x) => (
              <label className="studyRow" key={stamp(x)}>
                <input
                  type="checkbox"
                  checked={!skip.includes(stamp(x))}
                  onChange={() =>
                    skipSet(
                      skip.includes(stamp(x))
                        ? skip.filter((id) => id !== stamp(x))
                        : [...skip, stamp(x)]
                    )
                  }
                />
                <span>
                  <b>{x.title}</b>
                  <small>
                    {day(x.date)} · {hm(x.time)} – {hm(x.end)}
                  </small>
                  <small>{x.detail.split(" · ")[0]}</small>
                </span>
              </label>
            ))}
            {!result.proposals.length && !result.missed.length && (
              <p role="status">
                {add(date, 6) < today
                  ? "This week has passed. Choose Start today or pick a future week."
                  : saved.length
                    ? "No additional sessions to schedule this week. Your saved sessions are below."
                    : "No study sessions fall in this week. Add a class time or an upcoming deadline, or choose the week before a test. For a syllabus, save the deadlines you want to use first."}
              </p>
            )}
            {result.missed.length > 0 && (
              <p role="status">
                Couldn’t fit {result.missed.length}{" "}
                {result.missed.length === 1 ? "session" : "sessions"} for{" "}
                {[...new Set(result.missed)].slice(0, 4).join(", ")}. Try an earlier week, more
                available days or shorter sessions.
              </p>
            )}
            {result.proposals.length > 0 && (
              <button className="primary" disabled={!selected.length || busy} onClick={publish}>
                <CalendarPlus size={16} />
                {selected.length
                  ? "Schedule " +
                    selected.length +
                    (selected.length === 1 ? " session" : " sessions")
                  : "Select sessions to schedule"}
              </button>
            )}
          </>
        )}
        {saved.length > 0 && (
          <>
            <h3>Already scheduled</h3>
            {saved.map((x) => (
              <button className="studyRow" key={x.id} onClick={() => edit("Event", x)}>
                {day(x.date)} · {hm(x.time)} · {x.title}
              </button>
            ))}
          </>
        )}
      </section>
    </div>
  );
}
