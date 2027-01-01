"use client";
import { useState, useMemo, useEffect } from "react";
import { BookOpen, CalendarPlus, FileUp, GraduationCap } from "lucide-react";
import { fmt, hm, uid, add } from "@/lib/year/planner";
import { studyConflicts, suggestStudy, studySettings } from "@/lib/year/study";
import { useSyncedSetting } from "@/lib/synced-setting";

const stamp = (x) => [x.studyRef, x.date, x.time, x.end].join("|");
const day = (d) => fmt(d, { weekday: "short", month: "short", day: "numeric" });
export default function Study({ items, data, date, today, busy, save, go, edit, ready }) {
  const { value: prefs, setValue, hydrated } = useSyncedSetting(studySettings);
  const p = useMemo(() => ({ ...studySettings.fallback, ...prefs }), [prefs]);
  const [rescue, preview] = useState(false);
  const [now, tick] = useState(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => tick(new Date()), 60000);
    return () => clearInterval(timer);
  }, []);
  const [skip, skipSet] = useState([]);
  const set = (change) => {
    skipSet([]);
    setValue({ ...p, ...change });
  };
  const config = useMemo(
    () => ({
      ...p,
      start: date,
      today,
      ...(rescue ? { shorten: true, early: true, compact: true, sameDay: true } : {}),
    }),
    [p, date, today, rescue]
  );
  const result = useMemo(() => suggestStudy(items, config, now), [config, items, now]);
  const selected = result.proposals.filter((x) => !skip.includes(stamp(x)));
  const saved = items
    .filter((x) => x.studyRef && x.date >= date && x.date <= add(date, 6))
    .sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
  const conflicts = studyConflicts(saved, items, now, p.lightReview);
  const [h, m] = p.from.split(":").map(Number),
    [endH, endM] = p.to.split(":").map(Number);
  const invalid =
    !p.days.length ||
    !p.from ||
    !p.to ||
    (endH - h) * 60 + endM - m < (config.shorten ? Math.min(25, p.duration) : p.duration);
  async function publish() {
    const check = suggestStudy(items, config).proposals;
    if (!selected.every((x) => check.some((y) => stamp(x) === stamp(y)))) {
      tick(new Date());
      skipSet([]);
      return;
    }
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
          Notion imports automatically book up to two sessions per assignment or three per test
          using the hours below. Future automatic sessions move with the deadline and clear when you
          finish. You can schedule extra work and class reviews by hand.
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
        <details className="studyLimits">
          <summary>Sleep, short sessions and RA duty</summary>
          <label>
            Bedtime
            <input
              type="time"
              value={p.bedtime}
              onChange={(e) => e.target.value && set({ bedtime: e.target.value })}
            />
          </label>
          <p>
            Eight hours reserved from {hm(p.bedtime)}. After late rounds, morning study starts no
            earlier than 7:30 AM, or 8:30 AM after midnight rounds.
          </p>
          {[
            ["early", "Look up to seven days ahead for a free day"],
            ["shorten", "Try 25 minutes when a full session won’t fit"],
            ["lightReview", "Allow one short test review during RA office hours"],
          ].map(([key, text]) => (
            <label className="studyRow" key={key}>
              <input
                type="checkbox"
                checked={!!p[key]}
                onChange={(e) => set({ [key]: e.target.checked })}
              />
              <span>{text}</span>
            </label>
          ))}
          <p>
            Office reviews are interruptible, at most 25 minutes between 8:10 and 9:50 PM, within
            your free hours. The rest of an overnight duty stays blocked.
          </p>
        </details>
        <p>
          Sessions leave a 10-minute buffer around commitments and deadlines. These settings apply
          to suggestions and new automatic bookings.
        </p>
      </section>
      <section className="card">
        <h3>
          {day(date)} – {day(add(date, 6))}
        </h3>
        <div className="actions">
          <button
            className="soft"
            aria-pressed={rescue}
            onClick={() => {
              preview(!rescue);
              skipSet([]);
            }}
          >
            {rescue ? "Restore regular plan" : "Preview a lighter week"}
          </button>
          {date > today && (
            <button
              className="soft"
              onClick={() => go("Study", add(date, -7) < today ? today : add(date, -7))}
            >
              Look earlier
            </button>
          )}
        </div>
        {rescue && (
          <p role="status">
            Preview only. Try 25-minute gaps and combine stages into a single focused session when
            needed. Due-day work must finish before the deadline. Sleep, duty and daily limits stay
            protected.
          </p>
        )}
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
            {result.issues.length > 0 && (
              <section aria-label="Work needing attention">
                <h3>Needs a decision</h3>
                {result.issues.map(({ item, count, booked }) => {
                  const late =
                    item.date < today ||
                    (item.date === today &&
                      item.time &&
                      new Date(item.date + "T" + item.time) <= now);
                  const offered = result.proposals.filter((x) =>
                    x.studyRef.startsWith(item.id + "/")
                  ).length;
                  return (
                    <div className="studyRow" key={item.id}>
                      <span>
                        <b>{item.title}</b>
                        <small>
                          {day(item.date)} {hm(item.time)} · {booked} booked · {offered} suggested
                        </small>
                        <small>
                          {late
                            ? "The deadline has passed. Check the deadline or mark finished work done."
                            : count +
                              " more " +
                              (count === 1 ? "session needs" : "sessions need") +
                              " room. " +
                              (rescue
                                ? "Try a wider window or review the deadline."
                                : "Preview a lighter week or widen the hours above.")}
                        </small>
                        <button className="textBtn" onClick={() => edit(item.kind, item)}>
                          Review {item.kind.toLowerCase()}
                        </button>
                      </span>
                    </div>
                  );
                })}
              </section>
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
            {conflicts.length > 0 && (
              <div role="status">
                <p>
                  Some sessions overlap your calendar or need a 10-minute gap. Replanning moves
                  future automatic sessions for the affected assignments. If no time fits, those
                  sessions will be left unscheduled.
                </p>
                <button
                  className="primary"
                  disabled={busy}
                  onClick={() =>
                    save(
                      {},
                      "Study schedule checked",
                      false,
                      null,
                      "",
                      conflicts.map((x) => x.id)
                    )
                  }
                >
                  Resolve study conflicts
                </button>
              </div>
            )}
            {saved.map((x) => (
              <button className="studyRow" key={x.id} onClick={() => edit("Event", x)}>
                {day(x.date)} · {hm(x.time)} to {hm(x.end)} · {x.title}
                {x.autoStudy && (
                  <small>{conflicts.includes(x) ? "Automatic · Conflict" : "Automatic"}</small>
                )}
              </button>
            ))}
          </>
        )}
      </section>
    </div>
  );
}
