"use client";
import { useSemester } from "@/lib/useSemester";
import FreeHours from "./FreeHours";
import { freeHourOptions } from "@/lib/year/freeHour";
import { useMemo, useState } from "react";
import { BusFront, CalendarDays, Moon } from "lucide-react";
import { useSyncedSetting } from "@/lib/synced-setting";
import { fmt, hm, uid, add } from "@/lib/year/planner";
import {
  termDates,
  readClasses,
  validateClasses,
  reviewSemester,
  applySemester,
  semesterSettings,
  nySpring,
  dutyEvents,
  rankDuties,
  checkDuty,
  validateOptions,
  possibleClasses,
} from "@/lib/year/semester";
import { studySettings } from "@/lib/year/study";
import { dutySettings, shiftType, sleepWindow } from "@/lib/year/dutyPlan";
import DutyPlan from "./DutyPlan";
import MeetingEditor from "./MeetingEditor";
import "./semester.css";

const day = (d) => fmt(d, { weekday: "short", month: "short", day: "numeric" });
function Departures({ name, value, change }) {
  const [at, setAt] = useState("");
  const times = [...new Set(value.split(/[\s,]+/).filter(Boolean))].sort();
  return (
    <div className="semesterBody">
      <b>{name}</b>
      <div className="actions">
        {times.map((t) => (
          <button
            key={t}
            className="soft"
            aria-label={"Remove " + name + " " + hm(t)}
            onClick={() => change(times.filter((x) => x !== t).join(" "))}
          >
            {hm(t)} ×
          </button>
        ))}
      </div>
      <div className="studyFields">
        <label>
          Add a departure
          <input
            aria-label={name + " departure"}
            type="time"
            value={at}
            onChange={(e) => setAt(e.target.value)}
          />
        </label>
        <button
          className="soft"
          disabled={!at || times.includes(at)}
          onClick={() => {
            change([...times, at].sort().join(" "));
            setAt("");
          }}
        >
          Add time
        </button>
      </div>
    </div>
  );
}

export default function Semester({ items, data, date, today, busy, go, save, ready }) {
  const { value: saved, setValue, hydrated } = useSyncedSetting(semesterSettings);
  const { value: study } = useSyncedSetting(studySettings);
  const { value: dutyRange } = useSyncedSetting(dutySettings);
  const [rows, setRows] = useState([]);
  const { config, updateSemester, semesterReady, defaultSemester } = useSemester();
  const [startChoice, setStartChoice] = useState("");
  const [exams, setExams] = useState(null);
  const dates = termDates(rows);
  const startChoiceValue = startChoice || (semesterReady && defaultSemester ? "regular" : "keep");
  const start = dates[startChoiceValue];

  const [custom, setCustom] = useState(null);
  const p = custom || saved;
  const exam =
    exams ??
    (config.examStart > (p.regularEnd || dates.regular) && config.examStart <= dates.end
      ? config.examStart
      : "");
  const invalidExam = start && exam && (exam < start || exam > dates.end);
  const [off, setOff] = useState("");
  const [notice, say] = useState("");
  const [reading, read] = useState(false);
  const [pick, select] = useState("");
  const [override, choose] = useState("auto");
  const [accept, confirm] = useState(false);
  const set = (patch) => {
    setCustom({ ...p, ...patch });
    say("");
    confirm(false);
  };
  const editRows = (next) => {
    if (!next.length) {
      setStartChoice("");
      setExams(null);
    }
    setRows(next);
    confirm(false);
    say("");
  };
  const { plan, error } = useMemo(() => {
    if (!rows.length || !validateOptions(p)) return {};
    try {
      return { plan: reviewSemester(rows, p, data.courses, items, uid, today) };
    } catch (e) {
      return { error: e.message };
    }
  }, [rows, p, data.courses, items, today]);
  const existing = useMemo(
    () => (saved.meetings || []).filter((x) => data.courses.some((c) => c.id === x.id)),
    [saved.meetings, data.courses]
  );
  const changed =
    !!plan &&
    plan.courses.length +
      plan.items.length +
      plan.updates.length +
      plan.replace.length +
      plan.remove.length >
      0;
  const replacing = plan && (plan.replace.length > 0 || plan.remove.length > 0);
  const dutyItems = [...items, ...possibleClasses(date, existing, p)];
  const ranked = rankDuties(date, dutyItems, p.off, new Date(), p.rounds, study.bedtime).map((x) =>
    !x.booked && x.date < dutyRange.start ? { ...x, reason: "Before the first duty date" } : x
  );
  const choice = ranked.find((x) => x.date === pick);
  const long = override === "auto" ? choice?.long : override === "long";
  const check = choice && checkDuty(pick, long, dutyItems, new Date(), p.rounds, study.bedtime);
  function sleepLabel(date, isLong) {
    const sleep = sleepWindow(date, isLong, p.rounds, study.bedtime);
    return "Sleep · " + hm(sleep.from) + " to " + hm(sleep.to);
  }
  const available = ranked.filter((x) => !x.reason);
  const booked = ranked.filter((x) => x.booked);
  const blocked = ranked.filter((x) => x.reason && !x.booked);
  async function load(file) {
    if (!file) return;
    read(true);
    say("");
    editRows([]);
    try {
      if (file.size > 15000000) throw Error("Choose a class schedule under 15 MB.");
      let parsed, roles;
      if (/\.json$/i.test(file.name)) {
        const input = JSON.parse(await file.text());
        if (input?.format !== "Leadora semester 1") throw Error("Choose a Leadora semester file.");
        parsed = validateClasses(input.classes);
        roles = input.freeHourRoles;
      } else {
        const { readSyllabus } = await import("@/lib/year/read");
        parsed = readClasses(await readSyllabus(file));
      }
      if (parsed.some((x) => x.term === "Spring 2027")) {
        const defaults =
          !custom && !saved.regularEnd
            ? {
                off: [...new Set([...nySpring.off, ...saved.off])],
                regularEnd: nySpring.regularEnd,
                changes: nySpring.changes,
              }
            : {};
        setCustom({ ...p, ...defaults, freeHour: freeHourOptions(p.freeHour, roles) });
      }
      setRows(parsed);
    } catch (error) {
      say(error.message || "Unable to read the schedule.");
    } finally {
      read(false);
    }
  }
  async function publish() {
    if (!plan || !ready || !semesterReady || invalidExam || busy || (!accept && replacing)) return;
    if (changed && !(await save(applySemester(data, plan), "Semester saved"))) return;
    setValue({
      ...p,
      meetings: [
        ...existing.filter((x) => !plan.linked.some((y) => x.id === y.id)),
        ...plan.linked,
      ],
    });
    if (start)
      updateSemester({
        name: rows[0].term || config.name,
        startDate: start,
        endDate: dates.end,
        examStart: exam,
      });
    else if (defaultSemester) updateSemester(config);
    setCustom(null);
    editRows([]);
    say("Schedule saved. You can reopen your courses here to make changes.");
  }
  async function book() {
    if (
      !choice ||
      choice.reason ||
      busy ||
      !ready ||
      !validateOptions(p) ||
      checkDuty(pick, long, dutyItems, new Date(), p.rounds, study.bedtime).reason
    )
      return;
    if (
      await save(
        { items: [...data.items, ...dutyEvents(pick, long, p.rounds, uid)] },
        "Duty and rounds added"
      )
    ) {
      select("");
      choose("auto");
      go("Calendar", pick, "Week");
    }
  }
  if (!ready || !hydrated) return null;
  return (
    <div className="semester">
      <details className="card">
        <summary>
          <CalendarDays size={19} /> Semester setup
        </summary>
        <div className="semesterBody">
          <h3>1. Choose your classes</h3>
          <p>Upload your class PDF or Leadora JSON. Review meetings before saving.</p>
          {existing.length > 0 && (
            <button
              className="soft"
              onClick={() => {
                if (!p.freeHour && existing.some((x) => x.term === "Spring 2027"))
                  set({ freeHour: freeHourOptions() });
                editRows(existing);
              }}
            >
              Edit saved schedule
            </button>
          )}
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
          </div>
          {reading && <p role="status">Reading your schedule…</p>}
          {notice && <p role="status">{notice}</p>}
          {!!rows.length && (
            <>
              <h3>2. Review {rows.length} courses</h3>
              <p>
                Open a course to edit its days, times and location. Only confirmed meetings go on
                Calendar.
              </p>
              {rows.map((x, i) => (
                <MeetingEditor
                  key={x.code + i}
                  row={x}
                  inbound={p.inbound}
                  update={(patch) =>
                    editRows(rows.map((v, j) => (i === j ? { ...v, ...patch } : v)))
                  }
                  skip={() => editRows(rows.filter((_, j) => j !== i))}
                />
              ))}
              {error && <p role="alert">{error}</p>}
              <h3>3. Check dates and travel</h3>
              <div className="studyFields">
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
                <button
                  className="soft"
                  onClick={() =>
                    set({
                      off: nySpring.off,
                      changes: nySpring.changes,
                      regularEnd: nySpring.regularEnd,
                    })
                  }
                >
                  NYIT spring 2027 dates
                </button>
                <button
                  className="textBtn"
                  onClick={() => set({ changes: {}, regularEnd: "", off: [] })}
                >
                  Clear exceptions
                </button>
              </div>
              {p.changes?.["2027-03-02"] === 3 && (
                <p>
                  March 2 follows Wednesday’s schedule. Add makeup meetings and finals separately.{" "}
                  <a
                    className="underline"
                    href="https://catalog.nyit.edu/general_information/academic_calendar/"
                    target="_blank"
                    rel="noreferrer"
                  >
                    NYIT calendar
                  </a>
                </p>
              )}
              <label className="studyRow">
                <input
                  type="checkbox"
                  checked={p.travel !== false}
                  onChange={(e) => set({ travel: e.target.checked })}
                />
                Include wake-up times and round-trip shuttles
              </label>
              {p.freeHour && (
                <label className="studyRow">
                  <input
                    type="checkbox"
                    checked={p.freeHour.enabled}
                    onChange={(e) =>
                      set({ freeHour: { ...p.freeHour, enabled: e.target.checked } })
                    }
                  />
                  Reserve campus free hour · Tuesdays and Thursdays, 12:30 to 2 PM. Mark individual
                  dates as No event after saving.
                </label>
              )}
              {plan && (
                <div className="studyFields">
                  <label>
                    Dashboard countdown
                    <select
                      value={startChoiceValue}
                      onChange={(e) => setStartChoice(e.target.value)}
                    >
                      <option value="regular">Regular classes · {dates.regular}</option>
                      {dates.first !== dates.regular && (
                        <option value="first">First course · {dates.first}</option>
                      )}
                      <option value="keep">Keep current dates · {config.startDate}</option>
                    </select>
                  </label>
                  {start && (
                    <label>
                      First exam date (optional)
                      <input
                        type="date"
                        min={start}
                        max={dates.end}
                        value={exam}
                        onChange={(e) => setExams(e.target.value)}
                      />
                    </label>
                  )}
                </div>
              )}
              {start && (
                <p>
                  Term ends {dates.end}. Add individual exam times to Calendar before choosing duty
                  nights after regular classes end.
                </p>
              )}
              {invalidExam && <p role="alert">Choose an exam date within the term.</p>}
              <p>Use Travel and days off below to adjust the timetable.</p>
              {plan && (
                <>
                  {p.travel !== false && plan.journeys.length > 0 && (
                    <details className="semesterList" open>
                      <summary>{plan.journeys.length} campus days</summary>
                      <div className="tripList">
                        {plan.journeys.map((j) => (
                          <div key={j.date}>
                            <b>{day(j.date)}</b>
                            <small>
                              {j.out
                                ? "Wake " +
                                  hm(j.wake) +
                                  " · Leave " +
                                  hm(j.out) +
                                  " · Arrive " +
                                  hm(j.arrive)
                                : "No outbound ride"}
                            </small>
                            <small>
                              {j.back
                                ? "Return " + hm(j.back) + " · Home " + hm(j.home)
                                : "No return ride"}
                            </small>
                          </div>
                        ))}
                      </div>
                    </details>
                  )}
                  {plan.warnings.length > 0 && (
                    <details className="semesterList">
                      <summary>{plan.warnings.length} travel or meeting conflicts</summary>
                      <div className="tripList">
                        {plan.warnings.map((w, i) => (
                          <p key={i}>{w}</p>
                        ))}
                      </div>
                    </details>
                  )}
                  <b>
                    {plan.courses.length} new courses · {plan.items.length} new calendar entries ·{" "}
                    {plan.updates.length} course updates
                  </b>
                  {replacing && (
                    <>
                      <details className="semesterList">
                        <summary>
                          Review {plan.replace.length} changes and {plan.remove.length} removals
                        </summary>
                        <div className="tripList">
                          {[...plan.replace, ...plan.remove].map((x) => (
                            <p key={x.id}>
                              {plan.remove.includes(x) ? "Remove" : "Update"} · {day(x.date)} ·{" "}
                              {x.title} · {hm(x.time)} to {hm(x.end)}
                            </p>
                          ))}
                        </div>
                      </details>
                      <label className="studyRow">
                        <input
                          type="checkbox"
                          checked={accept}
                          onChange={(e) => confirm(e.target.checked)}
                        />
                        Apply the listed changes to imported meetings, rides and campus events
                      </label>
                    </>
                  )}
                  <div className="actions">
                    <button
                      className="primary"
                      disabled={busy || !semesterReady || invalidExam || (replacing && !accept)}
                      onClick={publish}
                    >
                      {changed ? "Save semester" : "Save schedule settings"}
                    </button>
                    <button
                      className="soft"
                      onClick={() => {
                        editRows([]);
                        setCustom(null);
                      }}
                    >
                      Cancel preview
                    </button>
                  </div>
                </>
              )}
            </>
          )}
        </div>
      </details>
      <FreeHours
        all={items}
        {...{ saved, setValue, today, busy, save }}
        items={data.items}
        editing={!!rows.length || !!custom}
      />
      <details className="card">
        <summary>
          <BusFront size={19} /> Travel and days off
        </summary>
        <div className="semesterBody">
          <p>
            Based on your 2025 shuttle timetable with the 6 PM and 6:30 PM changes. Confirm service
            before leaving. Tap a time to remove it.
          </p>
          <div className="semesterColumns">
            <Departures
              name="To campus"
              value={p.outbound}
              change={(outbound) => set({ outbound })}
            />
            <Departures
              name="From campus"
              value={p.inbound}
              change={(inbound) => set({ inbound })}
            />
          </div>
          <h3>Allow time in minutes</h3>
          <div className="studyFields">
            {[
              ["ride", "Bus ride"],
              ["buffer", "Walking buffer"],
              ["prep", "Get ready"],
              ["rounds", "Each round"],
            ].map(([k, name]) => (
              <label key={k}>
                {name}
                <input
                  type="number"
                  min={1}
                  max={k === "rounds" ? 45 : 180}
                  value={p[k] || ""}
                  onChange={(e) => set({ [k]: Number(e.target.value) })}
                />
              </label>
            ))}
          </div>
          <div className="studyFields">
            <label>
              Holiday or day off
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
          <div className="actions">
            {p.off.map((d) => (
              <button
                key={d}
                className="soft"
                aria-label={"Remove day off " + d}
                onClick={() => set({ off: p.off.filter((v) => v !== d) })}
              >
                {day(d)} ×
              </button>
            ))}
          </div>
          <p>
            Save these preferences for future duty suggestions and imports. Reopen your schedule to
            update existing trips.
          </p>
          <button
            className="primary"
            disabled={!custom || !!rows.length || !validateOptions(p)}
            onClick={() => {
              setValue(p);
              setCustom(null);
              say("Preferences saved.");
            }}
          >
            Save preferences
          </button>
        </div>
      </details>
      {!validateOptions(p) && (
        <p role="alert">
          Enter a departure each way, positive minutes up to 180, and a round length up to 45
          minutes.
        </p>
      )}
      <DutyPlan
        {...{ items, data, save, go, busy }}
        meetings={existing}
        p={saved}
        preview={!!rows.length || !!custom}
      />
      <details className="card">
        <summary>
          <Moon size={19} /> Find an RA duty night
        </summary>
        <div className="semesterBody">
          <p>
            Duty starts at 5 PM. If class runs late, arrive by 5:30 PM. A later ride still needs a
            different travel plan. We keep test and quiz dates and the night before clear.
          </p>
          {rows.length > 0 && (
            <p role="status">
              Suggestions use your saved schedule. Save the preview above to include changes.
            </p>
          )}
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
            <div className="actions">
              {date < dutyRange.start && (
                <button className="soft" onClick={() => go("Study", dutyRange.start)}>
                  First duty week · {day(dutyRange.start)}
                </button>
              )}
              <button className="soft" onClick={() => go("Study", today)}>
                This week
              </button>
              <button className="soft" onClick={() => go("Study", add(date, 7))}>
                Next week
              </button>
            </div>
          </div>
          {!!booked.length && (
            <div className="semesterBody">
              <h3>Already scheduled</h3>
              {booked.map((x) => (
                <button
                  key={x.date}
                  className="shift savedShift"
                  onClick={() => go("Calendar", x.date, "Week")}
                >
                  <b>
                    {day(x.date)} · {shiftType(x.long)}
                  </b>
                  <small>{x.reason}</small>
                  {x.assessment && <small>Check for a swap · {x.assessment}</small>}
                  <span>View calendar</span>
                </button>
              ))}
            </div>
          )}
          <h3>Available nights</h3>
          {!available.length && (
            <p>No open nights in this week. Check your calendar or choose another week.</p>
          )}
          {available.map((x, i) => {
            const isLong = x.date === pick ? long : x.long;
            return (
              <div key={x.date}>
                <button
                  className="shift"
                  aria-expanded={choice?.date === x.date}
                  onClick={() => {
                    select(pick === x.date ? "" : x.date);
                    choose("auto");
                  }}
                >
                  <b>
                    {day(x.date)} {i === 0 && !x.notes.length && " · Best fit"}
                  </b>
                  <span>{shiftType(isLong)}</span>
                  <small>5 PM to {isLong ? "5 PM" : "9 AM"} next day</small>
                  <small>{sleepLabel(x.date, isLong)}</small>
                  {x.notes.map((n, k) => (
                    <small key={k}>{n}</small>
                  ))}
                  {x.score > (x.long ? 2 : 0) && !x.notes.length && (
                    <small>Check nearby deadlines or early plans.</small>
                  )}
                </button>
                {pick === x.date && (
                  <div className="semesterBody dutyChoice">
                    <div className="studyFields">
                      <label>
                        Shift length
                        <select value={override} onChange={(e) => choose(e.target.value)}>
                          <option value="auto">Use day rules</option>
                          <option value="school">Weekday · 16 hours</option>
                          <option value="long">Weekend · 24 hours</option>
                        </select>
                      </label>
                    </div>
                    <p>
                      Ends {day(add(pick, 1))} at {long ? "5 PM" : "9 AM"}. Office hours 8 to 10 PM.
                      Rounds at 10 PM, 11 PM{long ? " and midnight" : ""} · {p.rounds} minutes each.
                    </p>
                    {check.reason && <p role="alert">{check.reason}</p>}
                    <button
                      className="primary"
                      disabled={busy || !!check.reason || !validateOptions(p)}
                      onClick={book}
                    >
                      Add duty and rounds to Calendar
                    </button>
                  </div>
                )}
              </div>
            );
          })}
          {!!blocked.length && (
            <>
              <h3>Unavailable</h3>
              {blocked.map((x) => (
                <button
                  className="shift blockedShift"
                  key={x.date}
                  onClick={() => go("Calendar", x.date, "Week")}
                >
                  <b>
                    {day(x.date)} · {shiftType(x.long)}
                  </b>
                  <small>{x.reason}</small>
                  {x.notes.map((n, k) => (
                    <small key={k}>{n}</small>
                  ))}
                  <span>View calendar</span>
                </button>
              ))}
            </>
          )}
        </div>
      </details>
    </div>
  );
}
