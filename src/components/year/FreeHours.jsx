import { useState } from "react";
import { freeHourCommute } from "@/lib/year/semester";
import { Clock } from "lucide-react";
import { fmt, hm, uid } from "@/lib/year/planner";
import { freeHourDates, isFreeHour, changeFreeHour } from "@/lib/year/freeHour";

export default function FreeHours({ all, saved, setValue, items, today, busy, save, editing }) {
  const [notice, say] = useState("");
  const [pending, setPending] = useState(false);
  const config = saved.freeHour;
  if (!config?.enabled) return null;
  const dates = freeHourDates(saved, today);
  const months = [...new Set(dates.map((d) => d.slice(0, 7)))];
  const held = new Set(items.filter(isFreeHour).map((x) => x.date));
  const locked = busy || pending || editing;
  async function change(date, patch) {
    if (locked) return;
    setPending(true);
    try {
      const next = changeFreeHour(items, config, date, patch, uid);
      if (patch.skip !== undefined)
        next.items = freeHourCommute(next.items, all, date, saved, patch.skip, uid);
      if (
        await save({ items: next.items }, "Free hour updated", false, null, patch.skip ? date : "")
      ) {
        setValue({ ...saved, freeHour: next.config });
        say(
          fmt(date, { month: "short", day: "numeric" }) +
            (next.config.skip.includes(date) ? " · Time released" : " · Campus event reserved")
        );
      } else say("Could not update this date. Please try again.");
    } finally {
      setPending(false);
    }
  }
  return (
    <details className="card">
      <summary>
        <Clock size={19} /> Campus free hour
      </summary>
      <div className="semesterBody">
        <p>
          Check No event to use 12:30–2 PM for assignments due within seven days. This adds study
          time outside your usual hours on enabled days. Selected assignments follow automatic
          scheduling. On days without campus classes, matching automatic rides and preparation also
          follow this switch. Uncheck to restore the event and reschedule automatic work.
        </p>
        {editing && <p>Finish your schedule or travel edits before changing an event.</p>}
        {notice && <p role="status">{notice}</p>}
        {!months.length && <p>No remaining free hours this term.</p>}
        {months.map((month) => {
          const days = dates.filter((d) => d.startsWith(month));
          return (
            <details key={month} className="semesterList">
              <summary>
                {fmt(days[0], { month: "long" })} · {days.filter((d) => held.has(d)).length}{" "}
                reserved
              </summary>
              <div className="semesterBody">
                {days.map((date) => {
                  const label = fmt(date, { weekday: "short", month: "short", day: "numeric" });
                  const free = !held.has(date);
                  return (
                    <div key={date} className="semesterList">
                      <b>{label}</b>
                      <label className="studyRow" style={{ minHeight: 44 }}>
                        <input
                          type="checkbox"
                          checked={free}
                          disabled={locked}
                          aria-label={"No event on " + label}
                          onChange={(e) => change(date, { skip: e.target.checked })}
                        />
                        No event
                      </label>
                      {free &&
                        items
                          .filter(
                            (x) =>
                              x.autoStudy &&
                              x.studyRef &&
                              x.date === date &&
                              x.time >= "12:30" &&
                              x.end <= "14:00"
                          )
                          .map((x) => (
                            <small key={x.id}>
                              {hm(x.time)} – {hm(x.end)} · {x.title}
                            </small>
                          ))}
                      {!free && !!config.roles.length && (
                        <div className="studyFields">
                          <label>
                            Event or role
                            <select
                              aria-label={"Event or role on " + label}
                              disabled={locked}
                              value={config.labels[date] || ""}
                              onChange={(e) => change(date, { label: e.target.value })}
                            >
                              <option value="">Campus event</option>
                              {config.roles.map((role) => (
                                <option key={role}>{role}</option>
                              ))}
                            </select>
                          </label>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </details>
          );
        })}
      </div>
    </details>
  );
}
