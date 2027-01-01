import { useSyncedSetting } from "@/lib/synced-setting";
import { semesterSettings, meetingMode } from "@/lib/year/semester";
import { courseMeetings } from "@/lib/year/courseMeetings";
import { hm, fmt } from "@/lib/year/planner";

const days = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export default function CourseTimes({ id, items, today, go }) {
  const { value } = useSyncedSetting(semesterSettings);
  const { rows, next } = courseMeetings(id, value.meetings || [], items, today);
  if (!rows.length) return null;
  return (
    <div className="grid gap-1">
      {rows.map((row, i) => {
        const mode = meetingMode(row);
        if (mode === "self-paced") return <p key={i}>Self-paced online · No live class</p>;
        if (mode === "tba") return <p key={i}>Class time to be announced</p>;
        return (
          <p key={i}>
            {mode === "tentative" && <strong>Tentative · </strong>}
            {row.days.map((d) => days[d]).join(", ")}{" "}
            {row.time
              ? hm(row.time) + (row.end ? " to " + hm(row.end) : "")
              : row.morning
                ? "morning, time TBA"
                : "time TBA"}
            {row.remote && " · Online"}
            {row.tentativeReturn && (
              <small className="block">Tentative return shuttle · {hm(row.tentativeReturn)}</small>
            )}
          </p>
        );
      })}
      {next && (
        <button className="textBtn text-left" onClick={() => go("Calendar", next.date, "Week")}>
          Next class · {fmt(next.date, { weekday: "short", month: "short", day: "numeric" })} at{" "}
          {hm(next.time)}
        </button>
      )}
    </div>
  );
}
