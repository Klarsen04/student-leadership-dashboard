import { useMemo, useState } from "react";
import { CalendarDays } from "lucide-react";
import { useSyncedSetting } from "@/lib/synced-setting";
import { studySettings } from "@/lib/year/study";
import { dutyPlan, dutySettings, shiftType, validTargets } from "@/lib/year/dutyPlan";
import { validateOptions, dutyEvents } from "@/lib/year/semester";
import { fmt, hm, uid } from "@/lib/year/planner";

const stamp = (d) => fmt(d, { weekday: "short", month: "short", day: "numeric" });
const types = ["weekday", "weekend"];
function Month({ month, targets, book, busy, go }) {
  const selected = month.days.filter((x) => x.suggested);
  const options = month.days.filter((d) => d.conditional);
  const saved = month.days.filter((x) => x.booked);
  const totals = types.map(
    (t, i) => month.booked[t] + selected.filter((x) => Number(x.long) === i).length
  );
  const missing = types.reduce((n, t, i) => n + Math.max(0, targets[t] - totals[i]), 0);
  const first = month.days[0].date;
  return (
    <details className="semesterList">
      <summary>
        <b>{fmt(first, { month: "long" })}</b> · {totals[0]}/{targets.weekday} weekday · {totals[1]}
        /{targets.weekend} weekend
        <small>
          {saved.length} booked · {selected.length} suggested
          {missing > 0 ? " · " + missing + " short" : ""}
        </small>
      </summary>
      <div className="semesterBody">
        {missing > 0 && (
          <p>
            Only dates that fit are suggested. Check the date range, adjacent duties and unavailable
            nights below.
          </p>
        )}
        {month.days
          .filter((d) => d.booked || d.suggested)
          .map((d) =>
            d.booked ? (
              <button
                key={d.date}
                className="shift savedShift"
                onClick={() => go("Calendar", d.date, "Week")}
              >
                <b>
                  {stamp(d.date)} · {shiftType(d.long)}
                </b>
                <span>View calendar</span>
                <small>Already scheduled</small>
                {d.assessment && <small>Check for a swap · {d.assessment}</small>}
              </button>
            ) : (
              <details key={d.date} className="semesterMeeting">
                <summary>
                  <b>
                    {stamp(d.date)} · {shiftType(d.long)}
                  </b>
                  <span>Review</span>
                  <small>5 PM to {d.long ? "5 PM" : "9 AM"} next day</small>
                  <small>
                    Sleep · {hm(d.sleep.from)} to {hm(d.sleep.to)}
                  </small>
                </summary>
                <div className="semesterBody">
                  <p>
                    {d.pressure
                      ? "Open work is due this day or the next. Check deadlines first."
                      : "No open deadlines on either day."}
                  </p>
                  {[...new Set(d.notes)].map((n) => (
                    <p key={n}>{n}</p>
                  ))}
                  <p>
                    Office hours 8 to 10 PM · Rounds at 10 PM, 11 PM{d.long ? " and midnight" : ""}.
                  </p>
                  <button className="primary" disabled={busy} onClick={() => book(d.date)}>
                    Add duty and rounds · {stamp(d.date)}
                  </button>
                </div>
              </details>
            )
          )}
        {month.days.some((d) => d.assessment && !d.booked) && (
          <div className="tripList">
            <h3>Kept clear for tests and quizzes</h3>
            {month.days
              .filter((d) => d.assessment && !d.booked)
              .map((d) => (
                <div key={d.date}>
                  <b>
                    {stamp(d.date)} · {shiftType(d.long)}
                  </b>
                  <small>{d.assessment}</small>
                </div>
              ))}
          </div>
        )}
        {!!options.length && (
          <div className="semesterBody">
            <h3>Only if released early</h3>
            <p>
              These dates don’t count toward your targets. Confirm that you can catch the bus before
              committing.
            </p>
            {options.map((d) => (
              <button
                key={d.date}
                className="shift blockedShift"
                onClick={() => go("Calendar", d.date, "Week")}
              >
                <b>
                  {stamp(d.date)} · {shiftType(d.long)}
                </b>
                <span>View calendar</span>
                <small>
                  {d.conditional.code} · Tentative {hm(d.conditional.departure)} shuttle · Home by{" "}
                  {hm(d.conditional.home)}
                </small>
                <small>{d.reason}</small>
              </button>
            ))}
          </div>
        )}
        <details>
          <summary>Other nights and conflicts</summary>
          <div className="tripList">
            {month.days
              .filter((d) => !d.booked && !d.suggested && !d.conditional && !d.assessment)
              .map((d) => (
                <div key={d.date}>
                  <b>
                    {stamp(d.date)} · {shiftType(d.long)}
                  </b>
                  <small>
                    {d.reason || "Available alternative · Review in Find an RA duty night"}
                  </small>
                </div>
              ))}
          </div>
        </details>
      </div>
    </details>
  );
}

export default function DutyPlan({ items, meetings, p, data, save, go, busy, preview }) {
  const { value: settings, setValue, hydrated } = useSyncedSetting(dutySettings);
  const { value: study, hydrated: hoursReady } = useSyncedSetting(studySettings);
  const [draft, edit] = useState(null);
  const [open, toggle] = useState(false);
  const [message, say] = useState("");
  const end =
    meetings
      .map((x) => x.to)
      .filter((day) => day >= settings.start && day <= "2027-12-31")
      .sort()
      .at(-1) ||
    p.regularEnd ||
    "2027-05-10";
  const q = useMemo(
    () => draft || { ...settings, end: settings.end || end },
    [draft, settings, end]
  );
  const valid = validTargets(q) && validateOptions(p);
  const months = useMemo(
    () =>
      open && valid && hydrated && hoursReady ? dutyPlan(items, meetings, p, q, study.bedtime) : [],
    [open, items, meetings, p, q, valid, hydrated, hoursReady, study.bedtime]
  );
  const change = (patch) => {
    edit({ ...q, ...patch });
    say("");
  };
  async function book(date) {
    if (busy || preview || draft || !valid) return;
    const day = dutyPlan(items, meetings, p, q, study.bedtime)
      .flatMap((m) => m.days)
      .find((x) => x.date === date && x.suggested);
    if (!day) {
      say("This date is no longer available. Reopen the plan for updated choices.");
      return;
    }
    if (
      await save(
        { items: [...data.items, ...dutyEvents(day.date, day.long, p.rounds, uid)] },
        "Duty and rounds added"
      )
    )
      go("Calendar", date, "Week");
  }
  return (
    <details className="card" onToggle={(e) => toggle(e.currentTarget.open)}>
      <summary>
        <CalendarDays size={19} /> Semester duty plan
      </summary>
      {open && hydrated && hoursReady && (
        <div className="semesterBody">
          <p>
            Review one month at a time. The plan updates as your saved calendar changes. Only shifts
            you add are booked.
          </p>
          <div className="studyFields">
            {["start", "end"].map((key, i) => (
              <label key={key}>
                {i ? "Last duty date" : "First duty date"}
                <input
                  type="date"
                  min="2027-01-01"
                  max="2027-12-31"
                  value={q[key]}
                  onChange={(e) => change({ [key]: e.target.value })}
                />
              </label>
            ))}
            {types.map((key, i) => (
              <label key={key}>
                {i ? "Weekend" : "Weekday"} shifts per month
                <input
                  type="number"
                  min="0"
                  max="15"
                  value={q[key]}
                  onChange={(e) =>
                    change({ [key]: e.target.value === "" ? "" : Number(e.target.value) })
                  }
                />
              </label>
            ))}
          </div>
          <p>
            Friday, Saturday and holiday shifts count as weekends. Full targets apply to partial
            months too. Adjust these estimates to match your duty rules.
          </p>
          {draft && (
            <div className="actions">
              <button
                className="primary"
                disabled={!valid}
                onClick={() => {
                  setValue(q);
                  edit(null);
                  say("Duty targets saved.");
                }}
              >
                Save duty targets
              </button>
              <button className="soft" onClick={() => edit(null)}>
                Cancel
              </button>
            </div>
          )}
          {!valid && (
            <p role="alert">
              Choose a valid 2027 range and whole numbers from 0 to 15. Check the travel settings
              above.
            </p>
          )}
          {message && <p role="status">{message}</p>}
          {preview && (
            <p>Save your class or travel changes first. Suggestions use the saved schedule.</p>
          )}
          {!meetings.length && !items.some((x) => x.kind === "Class") && (
            <p>No classes saved yet. Add your schedule before relying on these dates.</p>
          )}
          <details>
            <summary>How dates and sleep are calculated</summary>
            <p>
              We avoid consecutive nights, known tentative times and conflicts, then favor lighter
              deadlines and more space between shifts. Check classes without exact times separately.
            </p>
            <p>
              Weekend sleep starts at 12:30 AM after midnight rounds. A later Study bedtime or
              longer round can push sleep later. The plan reserves eight hours, including on clock
              changes. Overnight calls could interrupt that time.
            </p>
          </details>
          {p.regularEnd && q.end > p.regularEnd && (
            <p>
              After {stamp(p.regularEnd)}, check exam and makeup times before booking. Regular
              classes end on that date.
            </p>
          )}
          {months.map((month) => (
            <Month
              key={month.key}
              month={month}
              targets={q}
              book={book}
              go={go}
              busy={busy || preview || !!draft}
            />
          ))}
        </div>
      )}
    </details>
  );
}
