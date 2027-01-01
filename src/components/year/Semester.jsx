"use client";
import { useState, useMemo } from "react";
import { BusFront, CalendarPlus, Moon } from "lucide-react";
import { useSyncedSetting } from "@/lib/synced-setting";
import { fmt, hm, uid, add } from "@/lib/year/planner";
import {
  readClasses,
  validateClasses,
  semesterPlan,
  semesterSettings,
  nySpring,
  dutyEvents,
  rankDuties,
  validateOptions,
} from "@/lib/year/semester";

const day = (d) => fmt(d, { weekday: "short", month: "short", day: "numeric" });
const days = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
export default function Semester({ items, data, date, today, busy, go, save, ready }) {
  const { value: saved, setValue, hydrated } = useSyncedSetting(semesterSettings);
  const [rows, setRows] = useState([]);
  const [custom, setCustom] = useState(null);
  const p = custom || saved;
  const [off, setOff] = useState("");
  const [notice, say] = useState("");
  const [reading, read] = useState(false);
  const [pick, select] = useState("");
  const [override, choose] = useState("auto");
  const set = (change) => {
    setCustom({ ...p, ...change });
    say("");
  };
  const plan = useMemo(() => {
    if (!rows.length || !validateOptions(p)) return;
    return semesterPlan(rows, p, data.courses, items, uid);
  }, [rows, p, data.courses, items]);
  const ranked = useMemo(() => rankDuties(date, items, p.off), [date, items, p.off]);
  const choice = ranked.find((x) => x.date === pick);
  const long = override === "auto" ? choice?.long : override === "long";
  const shift = choice ? dutyEvents(pick, long, p.rounds, uid) : [];
  const conflict =
    choice &&
    items.find(
      (x) =>
        !x.done &&
        !["Task", "Assignment"].includes(x.kind) &&
        x.date + "T" + (x.time || "00:00") < shift[0].until + "T" + shift[0].end &&
        (x.until || x.date) + "T" + (x.end || "23:59") > pick + "T17:00"
    );
  async function load(file) {
    if (!file) return;
    read(true);
    say("");
    setRows([]);
    try {
      if (file.size > 15000000) throw Error("Choose a class schedule under 15 MB.");
      let parsed;
      if (/\.json$/i.test(file.name)) {
        const input = JSON.parse(await file.text());
        if (input?.format !== "Leadora semester 1") throw Error("Choose a Leadora semester file.");
        parsed = validateClasses(input.classes);
      } else {
        const { readSyllabus } = await import("@/lib/year/read");
        parsed = readClasses(await readSyllabus(file));
      }
      setRows(parsed);
      if (parsed.some((x) => x.term === "Spring 2027") && !custom && !saved.regularEnd)
        setCustom({
          ...nySpring,
          ...saved,
          off: [...new Set([...nySpring.off, ...saved.off])],
          regularEnd: nySpring.regularEnd,
          changes: nySpring.changes,
        });
    } catch (error) {
      say(error.message || "Unable to read the schedule.");
    } finally {
      read(false);
    }
  }
  async function publish() {
    if (!plan || !ready || busy) return;
    if (
      await save(
        { courses: [...data.courses, ...plan.courses], items: [...data.items, ...plan.items] },
        "Semester added to both calendars"
      )
    ) {
      setValue(p);
      setCustom(null);
      setRows([]);
      say("Schedule saved. Review your week below or choose a date for duty.");
    }
  }
  async function book() {
    if (
      !choice ||
      conflict ||
      busy ||
      !ready ||
      !validateOptions(p) ||
      new Date(pick + "T17:00") <= new Date()
    )
      return;
    if (await save({ items: [...data.items, ...shift] }, "Duty and rounds added")) {
      select("");
      choose("auto");
      go("Calendar", pick, "Week");
    }
  }
  if (!ready || !hydrated) return null;
  return (
    <section className="card">
      <details>
        <summary className="cursor-pointer font-semibold text-[#594276] py-2">
          <BusFront className="inline mr-2" size={18} /> Semester setup, shuttles and wake-up times
        </summary>
        <div className="academicFlow mt-3">
          <p>
            Choose a View My Classes PDF or a Leadora semester file. Check the preview before adding
            classes and rides. The original file stays on this device.
          </p>
          <div className="studyFields">
            <label>
              Class schedule
              <input
                type="file"
                accept=".pdf,.json"
                disabled={reading || busy}
                onChange={(e) => {
                  load(e.target.files?.[0]);
                  e.target.value = "";
                }}
              />
            </label>
            <label>
              Last regular class date
              <input
                type="date"
                value={p.regularEnd}
                onChange={(e) => set({ regularEnd: e.target.value })}
              />
            </label>
          </div>
          <div className="actions">
            <button className="soft" onClick={() => set({ ...nySpring })}>
              Use NYIT spring 2027 dates
            </button>
            <button
              className="textBtn"
              onClick={() => set({ changes: {}, regularEnd: "", off: [] })}
            >
              Clear date exceptions
            </button>
          </div>
          {p.changes?.["2027-03-02"] === 3 && (
            <p>
              March 2 follows Wednesday’s schedule. Regular classes stop May 10 in this preset.
              Check makeup meetings and add finals separately.{" "}
              <a
                className="underline"
                href="https://catalog.nyit.edu/general_information/academic_calendar/"
                target="_blank"
                rel="noreferrer"
              >
                Academic calendar
              </a>
            </p>
          )}
          <details>
            <summary className="cursor-pointer py-2">
              Shuttle times, days off and round length
            </summary>
            <p>
              Check these departures against current service. The starting list uses the supplied
              2025 timetable with 6 PM from campus and 6:30 PM from the residence replacing 7 and
              7:30 PM.
            </p>
            <div className="studyFields">
              {[
                ["outbound", "To campus"],
                ["inbound", "From campus"],
              ].map(([field, name]) => (
                <label key={field}>
                  {name} · 24-hour times
                  <textarea
                    rows={4}
                    value={p[field]}
                    onChange={(e) => set({ [field]: e.target.value })}
                  />
                </label>
              ))}
            </div>
            <div className="studyFields">
              {[
                ["ride", "Bus ride"],
                ["buffer", "Walking buffer"],
                ["prep", "Get ready"],
                ["rounds", "Each round"],
              ].map(([field, name]) => (
                <label key={field}>
                  {name} · minutes
                  <input
                    type="number"
                    min={1}
                    max={field === "rounds" ? 45 : 180}
                    value={p[field] || ""}
                    onChange={(e) => set({ [field]: Number(e.target.value) })}
                  />
                </label>
              ))}
            </div>
            <div className="studyFields mt-3">
              <label>
                Holiday or no-school date
                <input type="date" value={off} onChange={(e) => setOff(e.target.value)} />
              </label>
              <button
                className="soft"
                disabled={!off || p.off.includes(off)}
                onClick={() => {
                  set({ off: [...p.off, off].sort() });
                  setOff("");
                }}
              >
                Add day off
              </button>
            </div>
            <div className="actions mt-3">
              {p.off.map((d) => (
                <button
                  key={d}
                  className="soft"
                  aria-label={"Remove day off " + d}
                  onClick={() => set({ off: p.off.filter((x) => x !== d) })}
                >
                  {day(d)} ×
                </button>
              ))}
            </div>
            <p>
              Days off apply to new imports and duty suggestions. Saved meetings remain editable in
              Calendar.
            </p>
            <button
              className="soft"
              disabled={!validateOptions(p)}
              onClick={() => {
                setValue(p);
                setCustom(null);
                say("Travel and duty settings saved.");
              }}
            >
              Save settings
            </button>
          </details>
          {!validateOptions(p) && (
            <p role="alert">
              Use 24-hour departures, positive minutes and a round length of up to 45 minutes.
            </p>
          )}
          <label className="studyRow">
            <input
              type="checkbox"
              checked={p.travel !== false}
              onChange={(e) => set({ travel: e.target.checked })}
            />
            Include getting ready and round-trip shuttles on campus days
          </label>
          {reading && <p role="status">Reading your schedule…</p>}
          {notice && <p role="status">{notice}</p>}
          {plan && (
            <>
              <h3>Review {rows.length} courses</h3>
              {rows.map((x, i) => (
                <div key={i} className="studyRow">
                  <span className="flex-1">
                    <b>
                      {x.code} · {x.title}
                    </b>
                    <small>
                      {x.days.length
                        ? x.days.map((d) => days[d]).join(" / ") +
                          " · " +
                          hm(x.time) +
                          " to " +
                          hm(x.end)
                        : "Time TBA · course only"}{" "}
                      {x.room}
                    </small>
                    <small>
                      {day(x.from)} to {day(x.to)}
                    </small>
                  </span>
                  {x.days.length > 0 && (
                    <label>
                      <input
                        type="checkbox"
                        checked={x.remote}
                        onChange={(e) =>
                          setRows(
                            rows.map((v, j) => (i === j ? { ...v, remote: e.target.checked } : v))
                          )
                        }
                      />{" "}
                      Online
                    </label>
                  )}
                  <button
                    className="textBtn"
                    onClick={() => setRows(rows.filter((_, j) => j !== i))}
                  >
                    Skip
                  </button>
                </div>
              ))}
              {p.travel !== false && plan.journeys.length > 0 && (
                <details open>
                  <summary className="cursor-pointer">
                    First campus trips · {plan.journeys.length} campus days
                  </summary>
                  {plan.journeys.slice(0, 2).map((x) => (
                    <p key={x.date}>
                      <b>{day(x.date)}</b> ·{" "}
                      {x.out
                        ? "Wake " + hm(x.wake) + ", leave " + hm(x.out) + ", arrive " + hm(x.arrive)
                        : "No outbound ride"}{" "}
                      ·{" "}
                      {x.back ? "Return " + hm(x.back) + ", home " + hm(x.home) : "No return ride"}
                    </p>
                  ))}
                </details>
              )}
              {plan.warnings.length > 0 && (
                <details open>
                  <summary>{plan.warnings.length} conflicts or unavailable rides</summary>
                  {plan.warnings.map((w, i) => (
                    <p key={i}>{w}</p>
                  ))}
                </details>
              )}
              <button
                className="primary"
                disabled={busy || (!plan.items.length && !plan.courses.length)}
                onClick={publish}
              >
                <CalendarPlus size={17} />
                {plan.items.length || plan.courses.length
                  ? "Add " +
                    plan.courses.length +
                    " courses and " +
                    plan.items.length +
                    " calendar entries"
                  : "Already on your calendar"}
              </button>
            </>
          )}
        </div>
      </details>
      <details>
        <summary className="cursor-pointer font-semibold text-[#594276] py-2">
          <Moon className="inline mr-2" size={18} /> Find an RA duty night
        </summary>
        <div className="academicFlow mt-3">
          <p>
            Shorter duties with fewer deadlines and no early commitments come first. Check
            unannounced classes and get duty approval separately.
          </p>
          <div className="studyFields">
            <label>
              Week starting
              <input
                type="date"
                value={date}
                onChange={(e) => {
                  if (e.target.value) {
                    select("");
                    go("Study", e.target.value);
                  }
                }}
              />
            </label>
          </div>
          <div className="actions">
            <button className="soft" onClick={() => go("Study", today)}>
              This week
            </button>
            <button className="soft" onClick={() => go("Study", add(date, 7))}>
              Next week
            </button>
          </div>
          {ranked.map((x, i) => (
            <button
              key={x.date}
              className="studyRow"
              disabled={!!x.reason}
              onClick={() => {
                select(x.date);
                choose("auto");
              }}
            >
              <span>
                <b>
                  {day(x.date)} {i === 0 && !x.reason ? " · Best fit" : ""}
                </b>
                <small>
                  {x.reason ||
                    "5 PM to " +
                      (x.long ? "5 PM" : "9 AM") +
                      " next day" +
                      (x.score > (x.long ? 2 : 0) ? " · Check nearby commitments" : "")}
                </small>
              </span>
            </button>
          ))}
          {choice && !choice.reason && (
            <div className="academicFlow rounded-2xl p-4 bg-[#f6f1fc]">
              <b>
                {day(pick)} · 5 PM to {long ? "5 PM" : "9 AM"} next day
              </b>
              <p>
                Friday, Saturday, days off and nights before days off default to 24 hours. Confirm
                the end time for your roster.
              </p>
              <div className="studyFields">
                <label>
                  Shift length
                  <select value={override} onChange={(e) => choose(e.target.value)}>
                    <option value="auto">Use day rules</option>
                    <option value="school">School night</option>
                    <option value="long">24 hours</option>
                  </select>
                </label>
              </div>
              <p>
                Office hours 8 to 10 PM. Rounds at 10 PM, 11 PM{long ? " and midnight" : ""} ·{" "}
                {p.rounds} minutes each. Protect eight hours after your last round.
              </p>
              {conflict && <p role="alert">Overlaps {conflict.title}</p>}
              <button
                className="primary"
                disabled={!!conflict || busy || !validateOptions(p)}
                onClick={book}
              >
                Add duty and rounds to Calendar
              </button>
            </div>
          )}
        </div>
      </details>
    </section>
  );
}
