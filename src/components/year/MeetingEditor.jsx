import { hm } from "@/lib/year/planner";
import { meetingMode } from "@/lib/year/semester";

const days = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const types = {
  scheduled: "Confirmed meeting",
  tentative: "Tentative meeting",
  tba: "Time to be announced",
  "self-paced": "Self-paced online",
};

export default function MeetingEditor({ row: x, update, skip, inbound }) {
  const mode = meetingMode(x);
  const rides = inbound.split(/[\s,]+/).filter((t) => t > x.time && t < x.end);
  const timed = mode === "scheduled" || mode === "tentative";
  const bad =
    timed &&
    (mode === "scheduled" || x.time || x.end) &&
    (!x.days.length || !x.time || !x.end || x.time >= x.end);
  const change = (m) => {
    const untimed = ["self-paced", "tba"].includes(m);
    update({
      mode: m,
      tentativeReturn: "",
      remote: m === "self-paced" || (mode !== "self-paced" && x.remote),
      ...(untimed ? { time: "", end: "", days: [], morning: false } : {}),
    });
  };
  return (
    <details className="semesterMeeting">
      <summary>
        <b>
          {x.code} · {x.title}
        </b>
        <small>
          {types[mode]}
          {timed && " · " + x.days.map((d) => days[d]).join(", ")}
          {timed &&
            (x.time && x.end
              ? " · " + hm(x.time) + " to " + hm(x.end)
              : x.morning
                ? " · Morning, time TBA"
                : " · Set time")}
          {timed && (x.remote ? " · Online" : " · Campus")}
          {x.tentativeReturn && " · Tentative shuttle " + hm(x.tentativeReturn)}
        </small>
        <span>Edit</span>
      </summary>
      <div className="semesterBody">
        <div className="studyFields">
          <label>
            Meeting type
            <select value={mode} onChange={(e) => change(e.target.value)}>
              {Object.entries(types).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </label>
          {timed && (
            <label>
              Location
              <select
                value={x.remote ? "online" : "campus"}
                onChange={(e) =>
                  update({ remote: e.target.value === "online", tentativeReturn: "" })
                }
              >
                <option value="campus">On campus</option>
                <option value="online">Live online</option>
              </select>
            </label>
          )}
        </div>
        {timed && (
          <>
            <div className="actions" role="group" aria-label={"Days for " + x.code}>
              {days.map((d, i) => (
                <button
                  key={d}
                  className="soft"
                  aria-pressed={x.days.includes(i)}
                  onClick={() =>
                    update({
                      days: x.days.includes(i)
                        ? x.days.filter((v) => v !== i)
                        : [...x.days, i].sort(),
                    })
                  }
                >
                  {d}
                </button>
              ))}
            </div>
            <div className="studyFields">
              {[
                ["time", "Starts"],
                ["end", "Ends"],
              ].map(([key, title]) => (
                <label key={key}>
                  {title}
                  <input
                    type="time"
                    value={x[key] || ""}
                    onChange={(e) => update({ [key]: e.target.value, tentativeReturn: "" })}
                  />
                </label>
              ))}
            </div>
            {mode === "scheduled" && !x.remote && (rides.length > 0 || x.tentativeReturn) && (
              <label>
                Tentative shuttle if released early
                <select
                  value={x.tentativeReturn || ""}
                  onChange={(e) => update({ tentativeReturn: e.target.value })}
                >
                  <option value="">No early ride</option>
                  {x.tentativeReturn && !rides.includes(x.tentativeReturn) && (
                    <option value={x.tentativeReturn}>Unavailable · {hm(x.tentativeReturn)}</option>
                  )}
                  {rides.map((t) => (
                    <option key={t} value={t}>
                      {hm(t)}
                    </option>
                  ))}
                </select>
                <small>
                  Only used to flag possible duty nights. Calendar keeps the official class time and
                  regular ride.
                </small>
              </label>
            )}
            {mode === "tentative" && (
              <>
                {!x.time && !x.end && (
                  <label className="studyRow">
                    <input
                      type="checkbox"
                      checked={!!x.morning}
                      onChange={(e) => update({ morning: e.target.checked })}
                    />
                    Likely in the morning
                  </label>
                )}
                <p>
                  Only a confirmed meeting adds classes and rides to Calendar. A tentative time
                  warns you when choosing duty.
                </p>
              </>
            )}
            {bad && <p role="alert">Choose at least one day and an end time after the start.</p>}
            <div className="studyFields">
              <label>
                Room or link
                <input
                  maxLength={180}
                  value={x.room}
                  onChange={(e) => update({ room: e.target.value })}
                />
              </label>
            </div>
          </>
        )}
        {mode === "self-paced" && (
          <p>No live meetings or shuttle trips. Add deadlines separately.</p>
        )}
        <div className="studyFields">
          {[
            ["from", "First date"],
            ["to", "Last date"],
          ].map(([key, title]) => (
            <label key={key}>
              {title}
              <input
                type="date"
                value={x[key]}
                onChange={(e) => update({ [key]: e.target.value })}
              />
            </label>
          ))}
        </div>
        <button className="textBtn" onClick={skip}>
          Skip this course
        </button>
      </div>
    </details>
  );
}
