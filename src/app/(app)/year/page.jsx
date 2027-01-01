"use client";
import "./year.css";
import dynamic from "next/dynamic";
const PlannerSchedule = dynamic(() =>
  import("@/components/tasks/CalendarCards").then((m) => m.PlannerSchedule)
);
const CourseTimes = dynamic(() => import("@/components/year/CourseTimes"));
const RAPlans = dynamic(() => import("@/components/year/RAPlans"));
const Semester = dynamic(() => import("@/components/year/Semester"));
const Study = dynamic(() => import("@/components/year/Study"));
const NotionImport = dynamic(() => import("@/components/year/NotionImport"));
import { agendaRows } from "@/lib/year/agenda";
import { isCanvaFlyer } from "@/lib/year/raPlans";
import { serializeItem, mergeLinks } from "@/lib/year/links";
import Image from "next/image";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { CLASSES, scheduleItems, plannerDate, isOverdue, taskInstant } from "@/lib/schedule";
import { classOccurrences } from "@/components/calendar/engines/classEvents";
import { useSyncedSetting } from "@/lib/synced-setting";
import { useScheduleRefresh, scheduleChanged } from "@/lib/useScheduleRefresh";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { draftKey, draftSource, snapshot, readDraft, expireDrafts } from "@/lib/year/drafts";
import {
  CalendarDays,
  ListChecks,
  BookOpen,
  ClipboardList,
  Files,
  Building2,
  Target,
  Plane,
  StickyNote,
  Settings,
  Search,
  Plus,
  ChevronLeft,
  ChevronRight,
  X,
  Check,
  Trash2,
  CalendarPlus,
  Upload,
  FileUp,
  FileText,
  NotebookPen,
  Pencil,
  Download,
  GraduationCap,
  Repeat2,
  ExternalLink,
  Leaf,
  CalendarRange,
} from "lucide-react";
import {
  empty,
  uid,
  tones,
  day,
  add,
  month,
  weeks,
  fmt,
  longDay,
  monthName,
  cells,
  current,
  hm,
  ordered,
  onDay,
  money,
  sum,
  series,
  kinds,
  calendarFile,
} from "@/lib/year/planner";
import { findDates } from "@/lib/year/dates";
import { readSyllabus } from "@/lib/year/read";

const shortcuts = [
  ["Assignment", "Add assignment", ClipboardList, "purple"],
  ["Event", "Add event", CalendarPlus, "peach"],
  ["RA duty", "Add RA duty", Building2, "green"],
  ["Syllabus", "Upload syllabus", FileUp, "blue"],
];
const types = {
  Task: ListChecks,
  Event: CalendarDays,
  Assignment: ClipboardList,
  Class: GraduationCap,
  "RA duty": Building2,
  Course: BookOpen,
  Syllabus: FileUp,
  Goal: Target,
  Habit: Leaf,
  Trip: Plane,
  Note: StickyNote,
};
const screenType = {
  Tasks: "Task",
  Calendar: "Event",
  Assignments: "Assignment",
  Study: "Assignment",
  Notion: "Assignment",
  Courses: "Course",
  Syllabi: "Syllabus",
  "RA duties": "RA duty",
  "Goals & habits": "Goal",
  "Travel savings": "Trip",
  Notes: "Note",
};
const colors = ["purple", "green", "peach", "blue", "pink"];
const dow = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const fileUrl = (id) => "/api/year/files?id=" + encodeURIComponent(id);
const place = (list, x) =>
  list.find((y) => y.id === x.id) ? list.map((y) => (x.id === y.id ? x : y)) : [x, ...list];
const without = (list, x) => list.filter((y) => y.id !== x.id);
const postHeaders = { "X-Planner": "2027" };
const displayCourse = (c) => c?.code || c?.title || "";
const period = (a, b) => fmt(a) + " – " + fmt(b) + ", " + b.slice(0, 4);
const readable = (s) => fmt(s, { month: "short", day: "numeric", year: "numeric" });
const dateShort = (s) => fmt(s, { weekday: "short", month: "short", day: "numeric" });
const ic = (Icon, size = 20) => <Icon size={size} strokeWidth={1.8} aria-hidden="true" />;
const glyph = (Icon, tone = "purple") => <span className={"glyph " + tone}>{ic(Icon, 21)}</span>;
const checkLink = (s) => /^https?:\/\//i.test(s || "");
function saveFile(filename, content, mime) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([content], { type: mime }));
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
function IButton({ icon: Icon, label, onClick, className = "", ...rest }) {
  return (
    <button
      type="button"
      className={"icon " + className}
      title={label}
      aria-label={label}
      onClick={onClick}
      {...rest}
    >
      {ic(Icon, 19)}
    </button>
  );
}
function Chevrons({ move, unit, children }) {
  return (
    <div className="arrows">
      <IButton icon={ChevronLeft} label={"Previous " + unit} onClick={() => move(-1)} />
      {children}
      <IButton icon={ChevronRight} label={"Next " + unit} onClick={() => move(1)} />
    </div>
  );
}
function Empty({ icon: Icon, title, text, action, onClick }) {
  return (
    <div className="empty">
      {Icon && glyph(Icon)}
      <h3>{title}</h3>
      {text && <p>{text}</p>}
      {action && (
        <button className="soft" onClick={onClick}>
          {ic(Plus, 17)}
          {action}
        </button>
      )}
    </div>
  );
}
function Dialog({ title, children, close, wide, busy }) {
  const ref = useRef(null);
  useEffect(() => {
    let d = ref.current;
    d.showModal();
    document.body.style.overflow = "hidden";
    return () => {
      d.close();
      document.body.style.overflow = "";
    };
  }, []);
  return (
    <dialog
      ref={ref}
      className={wide ? "wide" : ""}
      aria-label={title}
      onClick={(e) => {
        if (e.target === ref.current && !busy) close();
      }}
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) close();
      }}
    >
      <div className="dialogContent">
        <div className="row dialogTitle">
          <h2>{title}</h2>
          <IButton label="Close" icon={X} disabled={busy} onClick={close} />
        </div>
        {children}
      </div>
    </dialog>
  );
}
function Field({ label, children, ...props }) {
  return (
    <label className="field">
      <span>{label}</span>
      {children || <input {...props} />}
    </label>
  );
}
function Tabs({ opts, value, onChange }) {
  return (
    <div className="tabs">
      {opts.map((v) => (
        <button
          key={v}
          className={value === v ? "active" : ""}
          aria-pressed={value === v}
          onClick={() => onChange(v)}
          type="button"
        >
          {v}
        </button>
      ))}
    </div>
  );
}
function courseOptions(courses) {
  return courses.map((c) => (
    <option key={c.id} value={c.id}>
      {c.code ? c.code + " · " : ""}
      {c.title}
      {c.term ? " (" + c.term + ")" : ""}
    </option>
  ));
}
function HabitYear({ habits, year, pick }) {
  const [choice, choose] = useState("");
  const rows = habits.filter((h) => h.id === choice);
  const totals = new Map();
  for (const h of rows.length ? rows : habits)
    for (const d of h.dates) if (d.startsWith(year + "-")) totals.set(d, (totals.get(d) || 0) + 1);
  const first = year + "-01-01";
  const days = Array.from({ length: 366 }, (_, i) => add(first, i)).filter((d) =>
    d.startsWith(year + "-")
  );
  return (
    <details className="habitYear">
      <summary>
        {year} at a glance · {totals.size} active days
      </summary>
      <select
        aria-label="Habit to show"
        value={rows.length ? choice : ""}
        onChange={(e) => choose(e.target.value)}
      >
        <option value="">All habits</option>
        {habits.map((h) => (
          <option key={h.id} value={h.id}>
            {h.title}
          </option>
        ))}
      </select>
      <p>Deeper lavender shows more check-ins. Choose a month to jump to its first week.</p>
      <div className="habitMonths">
        {Array.from({ length: 12 }, (_, i) => {
          const start = month(first, i);
          const dates = days.filter((d) => d.slice(0, 7) === start.slice(0, 7));
          return (
            <button key={start} onClick={() => pick(start)}>
              <span>
                {fmt(start, { month: "short" })} · {dates.filter((d) => totals.has(d)).length} days
              </span>
              <span className="habitDots">
                {dates.map((d) => (
                  <i
                    key={d}
                    title={longDay(d) + " · " + (totals.get(d) || 0)}
                    style={{
                      background: totals.has(d)
                        ? "rgba(102,64,156," +
                          (0.3 + (0.7 * totals.get(d)) / (rows.length || habits.length)) +
                          ")"
                        : "#eeeaf4",
                    }}
                  />
                ))}
              </span>
            </button>
          );
        })}
      </div>
    </details>
  );
}

function MiniMonth({ value, choose, weekStart, items, today, display, prev, year = false }) {
  const list = cells(display, weekStart);
  const label = year ? fmt(display, { month: "long" }) : monthName(display);
  return (
    <div className={"mini " + (year ? "yearMini" : "card")}>
      <div className="row">
        <button className="bare heading" onClick={() => choose(display, true)}>
          {label}
        </button>
        {!year && <Chevrons unit="month" move={prev} />}
      </div>
      <div className="miniGrid">
        {list.slice(0, 7).map((d) => (
          <span key={d}>{fmt(d, { weekday: "short" }).slice(0, 2)}</span>
        ))}
        {list.map((d) => {
          const outside = d.slice(0, 7) !== display.slice(0, 7),
            active = d === value,
            has = items.some((x) => onDay(x, d) && !x.done);
          return (
            <button
              key={d}
              className={[
                outside ? "outside" : "",
                active ? "selected" : "",
                has ? "has" : "",
                today === d ? "now" : "",
              ].join(" ")}
              aria-pressed={active}
              aria-label={longDay(d)}
              onClick={() => choose(d, false)}
            >
              {day(d).getDate()}
            </button>
          );
        })}
      </div>
    </div>
  );
}
function DayStrip({ dates, selected, set, items, today }) {
  return (
    <div className="strip">
      {dates.map((d) => (
        <button
          key={d}
          aria-label={longDay(d)}
          aria-pressed={selected === d}
          className={
            (selected === d ? "chosen " : "") +
            (today === d ? "now " : "") +
            (items.some((x) => !x.done && onDay(x, d)) ? "has" : "")
          }
          onClick={() => set(d)}
        >
          <span>{fmt(d, { weekday: "short" })}</span>
          <b>{day(d).getDate()}</b>
        </button>
      ))}
    </div>
  );
}
function plannerOverdue(x) {
  return (
    !x.done &&
    ["Task", "Assignment"].includes(x.kind) &&
    isOverdue({ status: "todo", dueDate: taskInstant(x.until || x.date, x.time) })
  );
}
function ItemList({ items, edit, update, courses, dates = false, onDate, today }) {
  const rows = onDate ? agendaRows(items, onDate) : items;
  return (
    <div className="list">
      {rows.map((x) => {
        if (x.gap)
          return (
            <div className="freeGap" key={"gap-" + x.time}>
              <strong>Free</strong>
              <span>{hm(x.time)} – {hm(x.end)}</span>
            </div>
          );
        const c = courses.find((y) => y.id === x.course),
          late = plannerOverdue(x);
        const overnight = x.kind === "RA duty" && x.until > x.date && x.time && x.end;
        const handoff = onDate === x.date ? "Starts" : onDate === x.until ? "Ends" : "Continues";
        return (
          <div className={"item " + (x.done ? "done" : "")} key={x.id}>
            {x.source && x.source !== "tasks" ? (
              ic(types[x.kind], 19)
            ) : (
              <button
                className="check"
                role="checkbox"
                aria-checked={!!x.done}
                aria-label={(x.done ? "Reopen " : "Complete ") + x.title}
                onClick={() => update({ ...x, done: !x.done })}
              >
                {x.done && ic(Check, 15)}
              </button>
            )}
            <button className="itemText" onClick={() => edit(x.kind, x)}>
              <div>
                <strong>{x.title}</strong>
                <div className="meta">
                  <span className={"tag " + (c?.color || tones[x.kind])}>
                    {x.kind === "Assignment" && c
                      ? [c.code, c.title].filter(Boolean).join(" · ")
                      : displayCourse(c) || x.tag || x.kind}
                  </span>
                  {x.priority === "High" && <span className="late">High priority</span>}
                  {(x.series || x.source === "class") && ic(Repeat2, 15)}
                  {x.source && ic(ExternalLink, 13)}
                  {late && <span className="late">Overdue</span>}
                </div>
              </div>
              {overnight ? (
                <span className="timing shiftTime">
                  {onDate && (
                    <b>
                      {handoff} {onDate === today ? "today" : fmt(onDate)}
                    </b>
                  )}
                  <span>
                    From {fmt(x.date)} · {hm(x.time)}
                  </span>
                  <span>
                    To {fmt(x.until)} · {hm(x.end)}
                  </span>
                </span>
              ) : (
                <span className="timing">
                  {dates && <b>{dateShort(x.date)}</b>}
                  {x.until && x.until !== x.date && <span>to {fmt(x.until)}</span>}
                  {x.time ? hm(x.time) + (x.end ? " – " + hm(x.end) : "") : !dates ? "All day" : ""}
                </span>
              )}
            </button>
          </div>
        );
      })}
    </div>
  );
}

export default function Home() {
  const router = useRouter();
  const params = useSearchParams();
  const [feed, setFeed] = useState({ tasks: [], events: [] });
  const { value: classes, owner, hydrated: classesReady } = useSyncedSetting(CLASSES);
  useEffect(() => {
    try {
      expireDrafts(localStorage, owner);
    } catch {
      // Browsers may disable storage. The editor warns on the first failed write.
    }
  }, [owner]);
  const [data, setData] = useState(empty),
    [ready, setReady] = useState(false),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const versions = useRef({}),
    revision = useRef(0),
    lock = useRef(false),
    toastTimer = useRef(),
    loadSeq = useRef(0);
  const [today, setToday] = useState(current);
  const section = params.get("section"),
    target = params.get("date"),
    scale = params.get("mode");
  const page = Object.hasOwn(screenType, section) ? section : "Dashboard";
  const date = plannerDate(target, today);
  const mode = ["Year", "Month", "Week"].includes(scale) ? scale : "Month";
  const unscheduled = useRef([]);
  const [toast, setToast] = useState(""),
    [modal, setModal] = useState(null),
    [quick, setQuick] = useState(false);
  const [filter, setFilter] = useState("Open"),
    [courseFilter, setCourseFilter] = useState(""),
    [search, setSearch] = useState("");
  const [calMonth, setCalMonth] = useState(() => month(date));
  const year = date.slice(0, 4);
  useEffect(() => setCalMonth(month(date)), [date]);
  useEffect(() => {
    const close = () => {
      setQuick(false);
      setModal(null);
    };
    window.addEventListener("popstate", close);
    return () => window.removeEventListener("popstate", close);
  }, []);
  function navigate(section, nextDate, scale) {
    const query = new URLSearchParams({ section, mode: scale });
    if (nextDate !== today) query.set("date", nextDate);
    const url = "/year?" + query;
    if (section !== page) window.history.pushState(null, "", url);
    else window.history.replaceState(null, "", url);
  }
  const pick = (d) => navigate(page, d, mode);
  const setMode = (m) => navigate(page, date, m);
  function notify(s) {
    setToast(s);
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(""), 4000);
  }
  async function load() {
    if (lock.current) return;
    const n = ++loadSeq.current;
    try {
      const response = await fetch("/api/year?year=" + year, { cache: "no-store" });
      if (!response.ok)
        throw Error("Could not open your planner. Check your connection and try again.");
      const result = await response.json();
      if (n !== loadSeq.current || lock.current) return;
      revision.current = result.revision;
      versions.current = result.versions;
      // Retain assignment metadata when Tasks temporarily clears a due date.
      unscheduled.current = (result.data.items || []).filter(
        (x) => result.links?.[x.id]?.dueDate === null
      );
      setFeed(result.schedule || { tasks: [], events: [] });
      setData({ ...empty, ...mergeLinks(result.data, result.links) });
      setReady(true);
      setError("");
    } catch (e) {
      if (n === loadSeq.current)
        setError("Could not open your planner. Check your connection and try again.");
    }
  }
  useEffect(() => {
    const now = current();
    setToday(now);

    const key = (e) => {
      if (e.key === "Escape") {
        setQuick(false);
      }
      if (
        (e.metaKey || e.ctrlKey) &&
        e.key.toLowerCase() === "k" &&
        !document.querySelector("dialog[open]")
      ) {
        e.preventDefault();
        setSearch("");
        setQuick(false);
        setToast("");
        setModal({ type: "Search", x: {} });
      }
    };
    const timer = setInterval(() => setToday(current()), 60000);

    window.addEventListener("keydown", key);
    return () => {
      clearInterval(timer);

      window.removeEventListener("keydown", key);
    };
  }, []);
  useEffect(() => {
    load();
    // Refresh the projection when switching years, not on every date selection.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [year]);
  useScheduleRefresh(() => {
    setToday(current());
    if (!modal) load();
  });
  async function save(changes, msg = "", dismiss = true, file = null, releaseDate = "", repair = []) {
    if (lock.current || !ready) {
      if (!ready) notify("Please wait until the planner has loaded.");
      return false;
    }
    lock.current = true;
    setBusy(true);
    loadSeq.current++;
    const newer = { ...data, ...changes };
    let refresh = false;
    try {
      const body = new FormData();
      body.append(
        "payload",
        JSON.stringify({
          data: {
            ...newer,
            studyZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
            items: [...newer.items.map(serializeItem), ...unscheduled.current],
          },
          revision: revision.current,
          versions: versions.current,
        })
      );
      if (releaseDate) body.append("releaseDate", releaseDate);
      for (const id of repair) body.append("repairStudy", id);
      if (file) body.append("file", file);
      const r = await fetch("/api/year?year=" + year, {
        method: "POST",
        headers: postHeaders,
        body,
      });
      const result = await r.json().catch(() => ({
        error:
          r.status === 413
            ? "Upload too large. Choose a smaller file."
            : "Could not save changes. Please try again.",
      }));
      if (!r.ok) {
        refresh = r.status === 409;
        throw Error(result.error || "Could not save changes.");
      }
      const { added = [], removed = [], missed = 0, enrolled = [] } = result.study || {};
      if (added.length || removed.length) {
        const gone = new Set(removed);
        newer.items = [
          ...newer.items
            .filter((x) => !gone.has(x.id))
            .map((x) => (enrolled.includes(x.id) ? { ...x, autoStudy: true } : x)),
          ...added,
        ];
      }
      const summary = [];
      if (releaseDate && !added.length) summary.push("No upcoming assignment fits this opening");
      if (added.length)
        summary.push(
          added.length + " study session" + (added.length === 1 ? "" : "s") + " scheduled"
        );
      if (removed.length && !added.length) summary.push("Future automatic sessions cleared");
      if (missed) summary.push(missed + " couldn’t fit. Check Study hours.");
      if (summary.length) msg = [msg, ...summary].filter(Boolean).join(" · ");
      setData(newer);
      scheduleChanged();
      versions.current = result.versions;
      revision.current = result.revision;
      if (dismiss) setModal(null);
      if (msg) notify(msg);
      return true;
    } catch (e) {
      notify(
        e instanceof TypeError ? "Unable to save. Check your connection and try again." : e.message
      );
      return false;
    } finally {
      lock.current = false;
      setBusy(false);
      if (refresh) {
        setModal(null);
        await load();
      }
    }
  }
  function go(view, nextDate = date, nextMode = view === "Calendar" ? "Month" : mode) {
    navigate(view, nextDate, nextMode);
    setFilter("Open");
    setCourseFilter("");
    setQuick(false);
    setModal(null);

    window.scrollTo({ top: 0 });
  }
  function edit(type, x = {}, extra = {}) {
    setQuick(false);
    setToast("");
    if (x.source) {
      setModal(null);
      router.push(x.href);
      return;
    }
    if (ready) loadSeq.current++;
    setModal({ type, x, ...extra });
  }
  function openSearch() {
    setSearch("");
    edit("Search");
  }
  function addNew(type, extra = {}) {
    edit(type, {}, extra);
  }
  const { courses, files, goals, habits, notes, weekStart } = data;
  const items = useMemo(() => {
    // Include adjacent days for calendar weeks and the study lookahead.
    const from = add(year + "-01-01", -6);
    const through = add(year + "-12-31", 13);
    const days = (Date.parse(through) - Date.parse(from)) / 86400000 + 1;
    const meetings = classOccurrences(classes, day(from), days);
    const linked = new Set(data.items.map((x) => x.id));
    return [
      ...data.items,
      ...scheduleItems(feed.tasks, [...feed.events, ...meetings], linked, year, { from, through }),
    ];
  }, [data.items, classes, year, feed]);
  async function checkItem(x) {
    if (!x.source) return save({ items: place(data.items, x) }, "", false);
    if (lock.current || x.source !== "tasks") return;
    lock.current = true;
    loadSeq.current++;
    setBusy(true);
    try {
      const response = await fetch("/api/tasks", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: x.id, status: x.done ? "done" : "todo" }),
      });
      if (!response.ok) throw Error();
      const task = await response.json();
      setFeed((prev) => ({ ...prev, tasks: place(prev.tasks, task) }));
      scheduleChanged();
    } catch {
      notify("Could not update this task. Please try again.");
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  const sorted = useMemo(() => ordered(items), [items]);
  const name = data.name.trim().split(/\s+/);
  const week = weeks(date, weekStart),
    daily = sorted.filter((x) => onDay(x, date));
  const deadlines = sorted.filter((x) => !x.done && ["Assignment", "Task"].includes(x.kind));
  const listProps = {
    edit,
    update: checkItem,
    courses,
    today,
  };
  const miniProps = { weekStart, items, today, value: date };
  const quickAdd = (kind) => addNew(kind, { course: courseFilter });
  const gotoDate = (d, m = "Week") => {
    go("Calendar", d, m);
  };
  const dayStrip = <DayStrip dates={week} selected={date} set={pick} items={items} today={today} />;
  const quickMenu = (
    <div className="popover">
      <div className="popTitle">Add to planner</div>
      {Object.entries(types).map(([k, Icon]) => (
        <button key={k} onClick={() => quickAdd(k)}>
          {ic(Icon, 18)}
          {k === "Syllabus" ? "Upload syllabus" : k === "Trip" ? "Travel fund" : k}
        </button>
      ))}
    </div>
  );
  function dayPlan() {
    return daily.length ? (
      <div className="padTop">
        <div className="row">
          <strong>{dateShort(date)}</strong>
          <button className="textBtn" onClick={() => edit("Pick")}>
            {ic(Plus, 17)}Add item
          </button>
        </div>
        <ItemList items={daily} onDate={date} {...listProps} />
      </div>
    ) : (
      <div className="openDay">
        <Image width={145} height={86} unoptimized src="/year/book.webp" alt="" />
        <h3>Your day is open</h3>
        <p>No plans for {dateShort(date)} yet.</p>
        <button className="textBtn" onClick={() => edit("Pick")}>
          {ic(Plus, 17)}Add a plan
        </button>
      </div>
    );
  }
  function dashboard() {
    return (
      <>
        <div className="banner">
          <div>
            <h1>{name[0] ? "Hello, " + name[0] + "!" : "Hello, " + year + "!"}</h1>
            <p>
              {ic(CalendarDays, 18)}
              {longDay(date)}
            </p>
          </div>
        </div>
        <div className="shortcuts">
          {shortcuts.map(([key, title, Icon, tone]) => (
            <button key={key} onClick={() => quickAdd(key)}>
              {glyph(Icon, tone)}
              {title}
            </button>
          ))}
        </div>
        <div className="actions lifeLinks">
          <Link className="soft" href="/meals">
            Meal planner
          </Link>
          <button className="soft" onClick={() => go("Study")}>
            Plan study time
          </button>
          <button className="soft" onClick={() => go("Notion")}>
            Import from Notion
          </button>
        </div>
        <div className="dashGrid">
          <section className="card schedule">
            <div className="row">
              <h2>Weekly plans</h2>
              <Chevrons move={(n) => pick(add(date, 7 * n))} unit="week">
                <button className="today" onClick={() => pick(today || date)}>
                  Today
                </button>
              </Chevrons>
            </div>
            {dayStrip}
            {dayPlan()}
          </section>
          <MiniMonth
            {...miniProps}
            display={calMonth}
            prev={(n) => setCalMonth(month(calMonth, n))}
            choose={(d, heading) => (heading ? gotoDate(d, "Month") : pick(d))}
          />
          <section className="card upcoming">
            <div className="row">
              <h2>Upcoming deadlines</h2>
              <button className="textBtn" onClick={() => edit("Deadlines")}>
                View all
              </button>
            </div>
            {deadlines.length ? (
              <ItemList items={deadlines.slice(0, 4)} {...listProps} dates />
            ) : (
              <div className="quiet">
                {glyph(ClipboardList)}
                <div>
                  <strong>No deadlines yet</strong>
                  <p>Tasks and assignments will appear here.</p>
                </div>
              </div>
            )}
          </section>
          <section className="card memo">
            <div className="row">
              <h2>{ic(NotebookPen, 20)}Quick note</h2>
              <IButton label="New note" icon={Plus} onClick={() => addNew("Note")} />
            </div>
            <button
              className={"scratch " + (!notes.length ? "muted" : "")}
              onClick={() => edit("Note", notes[0] || {})}
            >
              {notes.length ? notes[0].title + "\n" + notes[0].detail : "Jot something down…"}
            </button>
          </section>
        </div>
      </>
    );
  }
  function calendar() {
    const label =
      mode === "Year"
        ? date.slice(0, 4)
        : mode === "Month"
          ? monthName(date)
          : period(week[0], week[6]);
    function move(n) {
      pick(mode === "Week" ? add(date, n * 7) : month(date, n * (mode === "Year" ? 12 : 1)));
    }
    return (
      <section className="card fullCal">
        <div className="row calHead">
          <div className="inline">
            <h2>{label}</h2>
            <Chevrons unit={mode.toLowerCase()} move={move} />
          </div>
          <div className="inline">
            <button
              className="today"
              onClick={() => {
                navigate(page, today || date, "Month");
              }}
            >
              Today
            </button>
            <Tabs opts={["Year", "Month", "Week"]} value={mode} onChange={setMode} />
          </div>
        </div>
        <div className="inline scheduleLinks">
          <Link className="textBtn" href={"/calendar?view=day&date=" + date}>
            {ic(CalendarDays, 16)} Day schedule
          </Link>
          <Link className="textBtn" href={"/tasks?date=" + date}>
            {ic(ListChecks, 16)} Task board
          </Link>
          <span>{dateShort(date)}</span>
        </div>
        {mode === "Year" ? (
          <div className="yearGrid">
            {Array.from({ length: 12 }, (_, i) => (
              <MiniMonth
                {...miniProps}
                year
                key={i}
                display={month(date.slice(0, 4) + "-01-01", i)}
                choose={(d, heading) => gotoDate(d, heading ? "Month" : "Week")}
              />
            ))}
          </div>
        ) : mode === "Month" ? (
          <>
            <div className="calendarGrid">
              {week.map((d) => (
                <div className="calDow" key={d}>
                  {fmt(d, { weekday: "short" })}
                </div>
              ))}
              {cells(date, weekStart).map((d) => {
                const events = sorted.filter((x) => onDay(x, d));
                return (
                  <button
                    key={d}
                    aria-label={longDay(d)}
                    onClick={() => pick(d)}
                    className={
                      "calCell " +
                      (d.slice(0, 7) !== date.slice(0, 7) ? "outside " : "") +
                      (d === date ? "picked " : "") +
                      (d === today ? "now" : "")
                    }
                  >
                    <strong>{day(d).getDate()}</strong>
                    {events.slice(0, 3).map((x) => (
                      <span
                        key={x.id}
                        className={
                          "calTag " +
                          (courses.find((c) => c.id === x.course)?.color || tones[x.kind]) +
                          (x.done ? " done" : "")
                        }
                      >
                        {plannerOverdue(x) && "Overdue · "}
                        {x.title}
                      </span>
                    ))}
                    {events.length > 3 && <small>+{events.length - 3} more</small>}
                  </button>
                );
              })}
            </div>
            <div className="row padTop">
              <h3>{longDay(date)}</h3>
              <button className="soft" onClick={() => edit("Pick")}>
                {ic(Plus, 17)}Add item
              </button>
            </div>
            {daily.length ? (
              <ItemList items={daily} onDate={date} {...listProps} />
            ) : (
              <p className="padTop">No plans for this day.</p>
            )}
          </>
        ) : (
          <>
            {dayStrip}
            {week.map((d) => (
              <div key={d} className="weekDay">
                <div className="row">
                  <button
                    className={"bare " + (d === date ? "accent" : "")}
                    onClick={() => pick(d)}
                  >
                    {longDay(d)}
                  </button>
                  <IButton
                    label={"Add to " + dateShort(d)}
                    icon={Plus}
                    onClick={() => {
                      pick(d);
                      edit("Pick");
                    }}
                  />
                </div>
                <ItemList items={sorted.filter((x) => onDay(x, d))} {...listProps} onDate={d} />
              </div>
            ))}
          </>
        )}
      </section>
    );
  }
  function itemPage() {
    const type = screenType[page];
    const all = sorted.filter(
      (x) => x.kind === type && (!courseFilter || x.course === courseFilter)
    );
    const filtered = all.filter((x) => filter === "All" || (filter === "Done" ? x.done : !x.done));
    return (
      <section className="card">
        <div className="row wrap">
          <Tabs opts={["Open", "Done", "All"]} value={filter} onChange={setFilter} />
          {type === "Task" && (
            <Link className="textBtn" href={"/tasks?date=" + date}>
              Open task board {ic(ExternalLink, 15)}
            </Link>
          )}
          {type === "Assignment" && (
            <select
              aria-label="Filter by course"
              className="smSelect"
              value={courseFilter}
              onChange={(e) => setCourseFilter(e.target.value)}
            >
              <option value="">All courses</option>
              {courseOptions(courses)}
            </select>
          )}
        </div>
        {type === "RA duty" && <RAPlans key={owner} {...{ owner, data, items, busy, today, save, edit }} />}
        {type === "Task" && <PlannerSchedule day={date} filter={filter} onDay={pick} />}
        {type === "Assignment" && data.items.some((item) => item.notionId) && (
          <NotionImport {...{ items, data, busy, go, save }} editing={!!modal} background />
        )}
        {filtered.length ? (
          <ItemList items={filtered} {...listProps} dates />
        ) : (
          <Empty
            icon={types[type]}
            title={
              filter === "Done"
                ? "Nothing completed yet"
                : all.length
                  ? "All caught up"
                  : "No " + page.toLowerCase() + " yet"
            }
            text={
              filter !== "Done"
                ? type === "RA duty"
                  ? "Plan duty shifts, one-on-ones, rounds and programs."
                  : type === "Assignment"
                    ? "Add a deadline or import dates from a syllabus."
                    : "Plan your next to-do and choose a due date."
                : ""
            }
            action={
              filter !== "Done" ? "Add " + type.toLowerCase().replace("ra duty", "RA duty") : null
            }
            onClick={() => quickAdd(type)}
          />
        )}
      </section>
    );
  }
  function school() {
    if (page === "Courses")
      return courses.length ? (
        <div className="tiles">
          {courses.map((c) => (
            <section key={c.id} className="card">
              <div className="row">
                {glyph(BookOpen, c.color)}
                <IButton label="Edit course" icon={Pencil} onClick={() => edit("Course", c)} />
              </div>
              <h3>
                {c.code} {c.title}
              </h3>
              <p>{[c.term, c.teacher].filter(Boolean).join(" · ")}</p>
              <CourseTimes id={c.id} items={items} today={today} go={go} />
              <div className="actions">
                <button
                  className="textBtn"
                  onClick={() => {
                    go("Assignments");
                    setCourseFilter(c.id);
                  }}
                >
                  {
                    items.filter((x) => x.course === c.id && x.kind === "Assignment" && !x.done)
                      .length
                  }{" "}
                  open assignments
                </button>
                <button
                  className="textBtn"
                  onClick={() => {
                    go("Syllabi");
                    setCourseFilter(c.id);
                  }}
                >
                  {files.filter((f) => f.course === c.id).length} files
                </button>
              </div>
              <div className="actions">
                <button className="soft" onClick={() => addNew("Class", { course: c.id })}>
                  {ic(Plus, 16)}Class time
                </button>
                <button className="soft" onClick={() => addNew("Assignment", { course: c.id })}>
                  {ic(Plus, 16)}Assignment
                </button>
              </div>
            </section>
          ))}
        </div>
      ) : (
        <section className="card">
          <Empty
            icon={GraduationCap}
            title="Add your first course"
            text="Keep classes, professor details and deadlines together."
            action="Add course"
            onClick={() => addNew("Course")}
          />
        </section>
      );
    const shown = files.filter((f) => !courseFilter || f.course === courseFilter);
    return (
      <section className="card">
        <div className="row wrap">
          <select
            className="smSelect"
            aria-label="Course"
            value={courseFilter}
            onChange={(e) => setCourseFilter(e.target.value)}
          >
            <option value="">All courses</option>
            {courseOptions(courses)}
          </select>
          <button className="textBtn" onClick={() => quickAdd("Course")}>
            {ic(Plus, 16)}New course
          </button>
        </div>
        {!shown.length ? (
          <Empty
            icon={Files}
            title="Your syllabus library"
            text="Upload a file and review possible due dates before adding them."
            action="Upload syllabus"
            onClick={() => quickAdd("Syllabus")}
          />
        ) : (
          shown.map((f) => (
            <div key={f.id} className="fileRow">
              {glyph(FileText, "blue")}
              <div className="grow">
                <strong>{f.title}</strong>
                <p>
                  {[
                    displayCourse(courses.find((c) => c.id === f.course)),
                    readable(f.date),
                    Math.ceil(f.size / 1024) + " KB",
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
              </div>
              <a
                href={fileUrl(f.id)}
                className="icon"
                title="Download syllabus"
                aria-label="Download syllabus"
              >
                {ic(Download)}
              </a>
              <IButton label="Manage syllabus" icon={Pencil} onClick={() => edit("Syllabus", f)} />
            </div>
          ))
        )}
      </section>
    );
  }
  function progress(travel) {
    const visible = goals.filter((g) => g.travel === travel);
    const type = travel ? "Trip" : "Goal";
    return (
      <>
        {visible.length ? (
          <div className="tiles">
            {visible.map((g) => {
              const value = sum(g),
                percent = Math.max(0, Math.min(100, (100 * value) / g.target));
              const how = (v) => (travel ? money(v) : v + " " + g.unit);
              return (
                <section className="card" key={g.id}>
                  <div className="row">
                    {glyph(travel ? Plane : Target, travel ? "blue" : "purple")}
                    <IButton label="Edit target" icon={Pencil} onClick={() => edit(type, g)} />
                  </div>
                  <h3>{g.title}</h3>
                  <p>{g.date ? "Target · " + readable(g.date) : "No target date"}</p>
                  <div className="row padTop">
                    <strong>
                      {how(value)} of {how(g.target)}
                    </strong>
                    <span>{Math.floor(percent)}%</span>
                  </div>
                  <progress value={percent} max={100} />
                  <p>
                    {percent >= 100
                      ? "Target reached!"
                      : how(Math.round((g.target - value) * 100) / 100) + " left"}
                  </p>
                  <div className="actions">
                    <button className="soft" onClick={() => edit("Progress", g)}>
                      {ic(Plus, 16)}
                      {travel ? "Log savings" : "Log progress"}
                    </button>
                    <button className="textBtn" onClick={() => edit("History", g)}>
                      History
                    </button>
                  </div>
                </section>
              );
            })}
          </div>
        ) : (
          <section className="card">
            <Empty
              icon={travel ? Plane : Target}
              title={travel ? "Start a travel fund" : "What do you want to accomplish?"}
              text={
                travel
                  ? "Set a savings target and record deposits or withdrawals."
                  : "Choose a target and track each step toward it."
              }
              action={travel ? "New travel fund" : "New goal"}
              onClick={() => addNew(type)}
            />
          </section>
        )}
        {!travel && (
          <section className="card habit">
            <div className="row wrap">
              <h2>Daily habits</h2>
              <button className="soft" onClick={() => quickAdd("Habit")}>
                {ic(Plus, 16)}New habit
              </button>
            </div>
            <div className="row padTop">
              <strong>{period(week[0], week[6])}</strong>
              <Chevrons unit="habit week" move={(n) => pick(add(date, n * 7))} />
            </div>
            {habits.length ? (
              <>
                <HabitYear habits={habits} year={year} pick={pick} />
                {habits.map((h) => (
                  <div className="habitRow" key={h.id}>
                    <button className="textBtn" onClick={() => edit("Habit", h)}>
                      {h.title} {ic(Pencil, 15)}
                    </button>
                    <div className="habitWeek">
                      {week.map((d) => (
                        <button
                          key={d}
                          aria-label={h.title + " " + longDay(d)}
                          aria-pressed={h.dates.includes(d)}
                          onClick={() =>
                            save(
                              {
                                habits: place(habits, {
                                  ...h,
                                  dates: h.dates.includes(d)
                                    ? h.dates.filter((v) => v !== d)
                                    : [...h.dates, d],
                                }),
                              },
                              "",
                              false
                            )
                          }
                        >
                          <span>{fmt(d, { weekday: "short" })}</span>
                          <b>{h.dates.includes(d) ? ic(Check, 17) : day(d).getDate()}</b>
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
              </>
            ) : (
              <p className="padTop">Add a habit to start checking off days.</p>
            )}
          </section>
        )}
      </>
    );
  }
  const close = () => setModal(null);
  async function remove(type, x, whole = false) {
    const key =
      {
        Course: "courses",
        Syllabus: "files",
        Habit: "habits",
        Goal: "goals",
        Trip: "goals",
        Note: "notes",
      }[type] || "items";
    let changes = {
      [key]: whole ? data.items.filter((i) => i.series !== x.series) : without(data[key], x),
    };
    if (type === "Course") {
      changes.items = data.items.map((i) => (i.course === x.id ? { ...i, course: "" } : i));
      changes.files = files.map((i) => (i.course === x.id ? { ...i, course: "" } : i));
    }
    if (type === "Syllabus")
      changes.items = data.items.map((i) => (i.file === x.id ? { ...i, file: "" } : i));
    return save(changes, "Removed from planner");
  }
  function modalContents() {
    if (!modal) return null;
    const { type, x } = modal;
    if (type === "Pick")
      return (
        <div className="pickGrid">
          {kinds.map((k) => (
            <button className="soft" key={k} onClick={() => quickAdd(k)}>
              {ic(types[k])}
              {k}
            </button>
          ))}
        </div>
      );
    if (type === "Deadlines")
      return deadlines.length ? (
        <ItemList items={deadlines} {...listProps} dates />
      ) : (
        <Empty title="No upcoming deadlines" action="Add task" onClick={() => quickAdd("Task")} />
      );
    if (type === "Search") {
      const result = [
        ...items.map((x) => [x.kind, x]),
        ...courses.map((x) => ["Course", x]),
        ...notes.map((x) => ["Note", x]),
        ...goals.map((x) => [x.travel ? "Trip" : "Goal", x]),
        ...habits.map((x) => ["Habit", x]),
        ...files.map((x) => ["Syllabus", x]),
      ].filter(([t, v]) =>
        [v.title, v.detail, v.date, v.code, t]
          .join(" ")
          .toLowerCase()
          .includes(search.toLowerCase().trim())
      );
      return (
        <>
          <input
            autoFocus
            aria-label="Search planner"
            placeholder="Search entries, courses, notes…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <div className="results">
            {result.length ? (
              result.map(([t, v]) => (
                <button key={v.id} onClick={() => edit(t, v)}>
                  {glyph(types[t])}
                  <div>
                    {v.title}
                    <p>
                      {t} {v.date && "· " + readable(v.date)}
                    </p>
                  </div>
                </button>
              ))
            ) : (
              <p>{search ? "No matching plans." : "Your planner is empty."}</p>
            )}
          </div>
        </>
      );
    }
    if (type === "History")
      return (
        <>
          <h3>{x.title}</h3>
          {x.entries.length ? (
            x.entries.map((v) => (
              <div key={v.id} className="fileRow">
                <div className="grow">
                  <strong>{x.travel ? money(v.value) : v.value + " " + x.unit}</strong>
                  <p>
                    {readable(v.date)} {v.note}
                  </p>
                </div>
                <IButton
                  icon={Pencil}
                  label="Edit entry"
                  onClick={() => edit("Progress", x, { entry: v })}
                />
              </div>
            ))
          ) : (
            <p className="padTop">No entries yet.</p>
          )}
          <button className="soft padTop" onClick={() => edit("Progress", x)}>
            {ic(Plus, 16)}New entry
          </button>
        </>
      );
    return (
      <Editor
        owner={owner}
        schedule={items}
        {...{ modal, data, save, close, edit, remove, date, today, busy }}
      />
    );
  }
  const currentType = screenType[page],
    academic = ["Courses", "Assignments", "Syllabi", "Study", "Notion"].includes(page);
  const tabOptions = [
    ["Dashboard", "Overview"],
    ["Calendar", "Calendar"],
    ["Tasks", "Tasks"],
    ["Assignments", "Academics"],
    ["RA duties", "RA duties"],
    ["Goals & habits", "Goals & habits"],
    ["Travel savings", "Travel"],
    ["Notes", "Notes"],
  ];
  const dialogLabels = {
    Settings: "Planner settings",
    Deadlines: "All deadlines",
    Search: "Search planner",
    Pick: "Add to " + dateShort(date),
    Progress: modal?.entry ? "Edit entry" : "Log progress",
    History: "Progress history",
    Trip: modal?.x.id ? "Edit travel fund" : "New travel fund",
    Syllabus: modal?.x.id ? "Manage syllabus" : "Upload syllabus",
  };
  return (
    <div className="yr">
      <header className="row pageHead">
        <div className="inline">
          <span className="brandIcon">{ic(CalendarRange, 23)}</span>
          <h2>2027 Planner</h2>
        </div>
        <div className="inline tools">
          <button className="search" onClick={openSearch} aria-label="Search planner">
            {ic(Search, 18)}
            <span>Search planner</span>
            <kbd>⌘ K</kbd>
          </button>
          <IButton
            label="Planner settings and export"
            icon={Settings}
            onClick={() => edit("Settings")}
          />
          <div className="quickMenu">
            <button className="primary" aria-expanded={quick} onClick={() => setQuick(!quick)}>
              {ic(Plus, 18)}Add new
            </button>
            {quick && (
              <>
                <button
                  className="outsideMenu"
                  onClick={() => setQuick(false)}
                  aria-label="Close add menu"
                />
                {quickMenu}
              </>
            )}
          </div>
        </div>
      </header>
      <nav aria-label="Planner sections" className="yrNav">
        <select
          aria-label="Planner section"
          className="mobileSections"
          value={academic ? "Assignments" : page}
          onChange={(e) => go(e.target.value)}
        >
          {tabOptions.map(([v, n]) => (
            <option key={v} value={v}>
              {n}
            </option>
          ))}
        </select>
        {tabOptions.map(([v, n]) => (
          <button
            key={v}
            aria-current={page === v || (academic && v === "Assignments") ? "page" : undefined}
            className={page === v || (academic && v === "Assignments") ? "active" : ""}
            onClick={() => go(v)}
          >
            {n}
          </button>
        ))}
      </nav>
      {error && (
        <div role="alert" className="card row">
          {error}
          <button className="soft" onClick={load}>
            Retry
          </button>
        </div>
      )}
      {!ready && !error ? (
        <div className="empty">Opening your planner…</div>
      ) : (
        ready && (
          <>
            {page !== "Dashboard" && (
              <div className="row wrap subhead">
                <h2>{academic ? "Academics" : page}</h2>
                <button className="primary" onClick={() => quickAdd(currentType)}>
                  {ic(Plus, 17)}
                  {page === "Syllabi"
                    ? "Upload syllabus"
                    : page === "Travel savings"
                      ? "New travel fund"
                      : "Add " +
                        (currentType === "RA duty" ? currentType : currentType.toLowerCase())}
                </button>
              </div>
            )}
            {academic && (
              <div className="schoolNav">
                <Tabs
                  opts={["Assignments", "Courses", "Syllabi", "Study", "Notion"]}
                  value={page}
                  onChange={(view) => go(view)}
                />
              </div>
            )}
            {page === "Dashboard" ? (
              dashboard()
            ) : page === "Calendar" ? (
              calendar()
            ) : page === "Study" ? (
              <div className="academicFlow">
                <Semester
                  {...{ items, data, date, today, busy, go, save }}
                  ready={ready && classesReady}
                />
                <Study
                  {...{ items, data, date, today, busy, go, save, edit }}
                  ready={classesReady}
                />
              </div>
            ) : page === "Notion" ? (
              <NotionImport
                {...{ items, data, busy, go, save }}
                editing={!!modal}
                showAssignments={(day) => {
                  go("Assignments", day);
                  setFilter("All");
                }}
              />
            ) : page === "Courses" || page === "Syllabi" ? (
              school()
            ) : page === "Goals & habits" || page === "Travel savings" ? (
              progress(page === "Travel savings")
            ) : page === "Notes" ? (
              notes.length ? (
                <div className="tiles">
                  {notes.map((n) => (
                    <button key={n.id} className="card memo note" onClick={() => edit("Note", n)}>
                      <strong>{n.title}</strong>
                      <p>{n.detail}</p>
                      <small>{readable(n.date)}</small>
                    </button>
                  ))}
                </div>
              ) : (
                <section className="card">
                  <Empty
                    icon={StickyNote}
                    title="Save a thought"
                    text="Keep lists, ideas and reminders close by."
                    action="New note"
                    onClick={() => quickAdd("Note")}
                  />
                </section>
              )
            ) : (
              itemPage()
            )}
          </>
        )
      )}
      {modal && ready && (
        <Dialog
          key={modal.type + modal.x.id}
          title={
            dialogLabels[modal.type] ||
            (modal.x.id ? "Edit " : "Add ") +
              (modal.type === "RA duty" ? modal.type : modal.type.toLowerCase())
          }
          close={close}
          busy={busy}
          wide={modal.type === "Syllabus"}
        >
          {modalContents()}
          {toast && (
            <div className="formError" role="status">
              {toast}
            </div>
          )}
        </Dialog>
      )}
      {toast && !modal && (
        <div role="status" className="yrToast">
          {toast}
        </div>
      )}
    </div>
  );
}

// The signed-in shell mounts the editor only after it resolves the owner.
// Remount on discard so even uncontrolled date, time and text fields reset.
function Editor(props) {
  const { x, type } = props.modal;
  const key = draftKey(props.owner, type, x.id);
  const [generation, reset] = useState(0);
  return (
    <EditorFields key={generation} {...props} storageKey={key} reset={() => reset((n) => n + 1)} />
  );
}

function EditorFields({
  schedule,
  modal,
  data,
  save,
  close,
  edit,
  remove,
  date,
  today,
  busy,
  storageKey,
  reset,
}) {
  const { x, type, entry } = modal;
  const [initial] = useState(() => {
    if (!storageKey) return null;
    try {
      return readDraft(localStorage, storageKey);
    } catch {
      return null;
    }
  });
  const [draft, setDraft] = useState(initial);
  const [storageError, setStorageError] = useState(false);
  const [dirty, setDirty] = useState(0);
  const lastWrite = useRef(0);
  const formRef = useRef(null);
  const values = draft?.values ?? {};
  const [repeat, setRepeat] = useState(values.repeat || ""),
    [days, setDays] = useState(initial?.days ?? [day(date).getDay()]);
  const [start, setStart] = useState(values.date ?? (x.date || date)),
    [course, setCourse] = useState(values.course ?? (x.course || modal.course || ""));
  const conflicting = initial && initial.source !== draftSource(x);
  const [reviewed, setReviewed] = useState(false);
  function changed() {
    if (storageKey) setDirty((n) => n + 1);
  }
  // Capture after React commits conditional fields (new course and repeat).
  // A synchronous small write survives an immediate close, reload or Back.
  useLayoutEffect(() => {
    if (!storageKey || dirty === lastWrite.current || !formRef.current) return;
    lastWrite.current = dirty;
    const next = snapshot(new FormData(formRef.current), days, initial?.source ?? draftSource(x));
    setDraft(next);
    try {
      localStorage.setItem(storageKey, JSON.stringify(next));
      setStorageError(false);
    } catch {
      setStorageError(true);
    }
  }, [dirty, storageKey, days, initial, x]);

  function clearDraft() {
    if (!storageKey) return true;
    try {
      const current = readDraft(localStorage, storageKey);
      // Do not clear a newer draft written in another tab.
      if (current && current.saved !== draft?.saved) return false;
      localStorage.removeItem(storageKey);
      return true;
    } catch {
      setStorageError(true);
      return false;
    }
  }
  async function deleteItem(whole = false) {
    if (await remove(type, x, whole)) clearDraft();
  }

  const { items, courses, notes, files, habits, goals } = data;
  const isItem = kinds.includes(type),
    task = ["Assignment", "Task"].includes(type),
    school = ["Assignment", "Class", "Syllabus"].includes(type);
  const [file, setFile] = useState(null),
    [reading, setReading] = useState(false),
    [found, setFound] = useState([]),
    [warning, warn] = useState(""),
    [confirm, ask] = useState(false);
  const readId = useRef(0);
  async function chooseFile(file) {
    const n = ++readId.current;
    setFile(null);
    setReading(false);
    setFound([]);
    warn("");
    if (!file) return;
    if (
      !file.size ||
      file.size > 3 * 1024 * 1024 ||
      !/[.](pdf|docx|txt|csv|png|jpe?g)$/i.test(file.name)
    )
      return warn("Choose a supported file up to 3 MB.");
    setFile(file);
    setReading(true);
    try {
      const source = await readSyllabus(file);
      if (n === readId.current) setFound(findDates(source));
    } catch {
      if (n === readId.current) {
        setFound([]);
        warn("Could not read the text in this file. You can still save it and add dates manually.");
      }
    } finally {
      if (n === readId.current) setReading(false);
    }
  }
  function changeRow(i, fields) {
    setFound((rows) => rows.map((v, j) => (i === j ? { ...v, ...fields } : v)));
  }
  const needTitle = type !== "Progress" && type !== "Syllabus" && type !== "Settings";
  const showFlyer = type === "RA duty" || (type === "Note" && (x.flyer || x.title?.startsWith("RA Program · ")));
  const withDetail = !["Habit", "Settings", "Syllabus", "Progress"].includes(type);
  const selected = found.filter((v) => v.selected);
  async function submit(e) {
    e.preventDefault();
    warn("");
    if (busy || reading) return;
    if (conflicting && !reviewed)
      return warn("Review the newer saved version before applying this draft.");
    if (school && course && course !== "new" && !courses.some((c) => c.id === course))
      return warn("Choose an available course or select Unassigned.");
    const f = new FormData(e.currentTarget);
    const str = (k) => String(f.get(k) || "").trim();
    const title = str("title"),
      detail = str("detail");
    if (needTitle && !title) return warn("Enter a title.");
    const base = { id: x.id || uid(), title, detail };
    if (showFlyer) {
      const flyer = str("flyer");
      if (flyer && !isCanvaFlyer(flyer)) return warn("Paste a secure Canva design link or leave this blank.");
      base.flyer = flyer || undefined;
    }
    const newCourse =
      course === "new"
        ? { id: uid(), title: str("newCourse"), term: str("term"), code: "", color: "purple" }
        : null;
    if (newCourse && !newCourse.title) return warn("Enter the course name.");
    const chosen = newCourse?.id || course;
    if (isItem) {
      const time = str("time"),
        end = str("end"),
        until = str("until");
      if (!task && (!time || !end)) return warn("Choose a start and end time.");
      if (!task && (!until || until === start) && end <= time)
        return warn("Choose a later end time or an end date for an overnight shift.");
      if (repeat && until > add(start, 1))
        return warn("Repeating entries can last up to one night.");
      const item = {
        ...x,
        ...base,
        kind: type,
        course: school ? chosen : "",
        date: start,
        time,
        end,
        until,
        tag: str("tag"),
        priority: str("priority") || "Medium",
        link: str("link"),
        done: !!f.get("done"),
      };
      if (x.studyRef && x.autoStudy &&
          (start !== x.date || time !== x.time || end !== x.end || (until || start) !== (x.until || x.date)))
        item.autoStudy = false;
      if (item.link && !checkLink(item.link))
        return warn("Use a link starting with https:// or http://.");
      const batch = series(item, repeat, str("stop"), days);
      if (!batch.length) return warn("Choose at least one matching day.");
      const saved = await save(
        {
          items: repeat ? [...batch, ...items] : place(items, item),
          courses: newCourse ? [newCourse, ...courses] : courses,
        },
        repeat ? batch.length + " plans added" : "Plan saved"
      );
      if (saved) clearDraft();
      return saved;
    }
    if (type === "Course")
      return save(
        {
          courses: place(courses, {
            ...base,
            term: str("term"),
            code: str("code"),
            teacher: str("teacher"),
            color: str("color"),
          }),
        },
        "Course saved"
      );
    if (type === "Note")
      return save({ notes: [{ ...base, date: today }, ...without(notes, x)] }, "Note saved");
    if (type === "Habit")
      return save(
        { habits: place(habits, { id: base.id, title, dates: x.dates || [] }) },
        "Habit saved"
      );
    if (["Goal", "Trip"].includes(type))
      return save(
        {
          goals: place(goals, {
            ...base,
            target: Number(str("target")),
            unit: str("unit"),
            date: str("targetDate"),
            travel: type === "Trip",
            entries: x.entries || [],
          }),
        },
        "Target saved"
      );
    if (type === "Progress") {
      const v = {
        id: entry?.id || uid(),
        value: Number(str("value")),
        date: str("date"),
        note: str("note"),
      };
      if (!v.value) return warn("Enter a nonzero amount.");
      const g = { ...x, entries: place(x.entries, v) };
      if (sum(g) < 0) return warn("This would take your total below zero.");
      return save({ goals: place(goals, g) }, "Progress saved");
    }
    if (type === "Settings")
      return save({ name: str("name"), weekStart: Number(str("start")) }, "Preferences saved");
    if (type === "Syllabus") {
      if (!file && !x.id) return warn("Select a syllabus to upload.");
      const doc = x.id
        ? { ...x, course: chosen }
        : { id: uid(), title: file.name, size: file.size, date: today, course: chosen };
      const batch = selected.map((r) => ({
        id: uid(),
        kind: "Assignment",
        date: r.date,
        title: r.title.trim(),
        time: r.time,
        detail: r.line,
        course: chosen,
        file: doc.id,
        priority: "Medium",
        done: false,
      }));
      if (batch.some((i) => !i.title || !i.date))
        return warn("Review the assignment titles and dates.");
      const known = new Set(
        items
          .filter((x) => x.kind === "Assignment")
          .map((i) => [i.course, i.date, i.title.trim().toLowerCase()].join("|"))
      );
      const fresh = batch.filter((i) => {
        const key = [i.course, i.date, i.title.toLowerCase()].join("|");
        if (known.has(key)) return false;
        known.add(key);
        return true;
      });
      return save(
        {
          files: place(files, doc),
          items: [...fresh, ...items],
          courses: newCourse ? [newCourse, ...courses] : courses,
        },
        "Syllabus saved" +
          (batch.length
            ? " · " +
              fresh.length +
              " added, " +
              (batch.length - fresh.length) +
              " duplicates skipped"
            : ""),
        true,
        file
      );
    }
  }
  const canDelete = !!x.id && (type !== "Progress" || entry);
  if (confirm)
    return (
      <div className="form">
        <h3>Delete {entry ? "this entry" : x.title}?</h3>
        <p>
          {isItem
            ? "This also removes the linked record from " + (task ? "Tasks." : "Calendar.")
            : type === "Course"
              ? "Your files and scheduled items will stay in the planner."
              : type === "Syllabus"
                ? "Your imported assignments will stay in the planner."
                : "This cannot be undone."}
        </p>
        <div className="actions">
          <button className="soft" onClick={() => ask(false)}>
            Cancel
          </button>
          <button
            className="danger"
            disabled={busy}
            onClick={() =>
              entry
                ? save(
                    { goals: place(goals, { ...x, entries: without(x.entries, entry) }) },
                    "Entry deleted"
                  )
                : deleteItem()
            }
          >
            {x.series ? "Delete this one" : "Delete"}
          </button>
          {x.series && (
            <button className="danger" disabled={busy} onClick={() => deleteItem(true)}>
              Delete series
            </button>
          )}
        </div>
      </div>
    );
  return (
    <form className="form" onSubmit={submit} ref={formRef} onChange={changed}>
      {storageKey && (
        <div className="draftNote">
          <span role="status">
            {storageError
              ? "Draft could not be saved. Keep this form open."
              : dirty
                ? "Draft saved on this device"
                : draft
                  ? "Draft restored on this device"
                  : "Drafts autosave on this device for 7 days."}
          </span>
          {draft && (
            <button
              type="button"
              className="textBtn"
              disabled={busy}
              onClick={() => {
                if (clearDraft()) reset();
                else
                  warn("Could not clear this draft. Reopen the form to check for newer changes.");
              }}
            >
              Discard draft
            </button>
          )}
        </div>
      )}
      {conflicting && (
        <div className="formError">
          <p>
            The saved plan changed after this draft was started. Discard the draft to see the
            current plan.
          </p>
          <label className="inline">
            <input
              type="checkbox"
              checked={reviewed}
              onChange={(e) => setReviewed(e.target.checked)}
            />
            Replace the saved version with my draft
          </label>
        </div>
      )}
      {needTitle && (
        <Field
          label={
            type === "Course"
              ? "Course name"
              : type === "Trip"
                ? "Destination or fund name"
                : type === "Habit"
                  ? "Daily habit"
                  : "Title"
          }
          name="title"
          autoFocus
          required
          maxLength={200}
          defaultValue={values.title ?? x.title ?? ""}
          placeholder={
            type === "Habit"
              ? "Read for 20 minutes"
              : type === "Assignment"
                ? "Assignment name"
                : type === "RA duty"
                  ? "Evening rounds"
                  : ""
          }
        />
      )}
      {school && (
        <Field label="Course">
          <select name="course" value={course} onChange={(e) => setCourse(e.target.value)}>
            <option value="">Unassigned</option>
            {course && course !== "new" && !courses.some((c) => c.id === course) && (
              <option value={course} disabled>
                Choose another course
              </option>
            )}
            {courseOptions(courses)}
            <option value="new">+ Create course</option>
          </select>
        </Field>
      )}
      {course === "new" && (
        <div className="pair">
          <Field
            label="Course name"
            required
            name="newCourse"
            defaultValue={values.newCourse}
            maxLength={120}
          />
          <Field
            label="Term"
            name="term"
            defaultValue={values.term ?? "Spring 2027"}
            maxLength={60}
          />
        </div>
      )}
      {type === "Course" && (
        <>
          <div className="pair">
            <Field label="Course code" name="code" maxLength={40} defaultValue={x.code} />
            <Field
              label="Term"
              name="term"
              defaultValue={x.term || "Spring 2027"}
              required
              maxLength={60}
            />
          </div>
          <Field label="Professor" name="teacher" maxLength={100} defaultValue={x.teacher} />
          <Field label="Color">
            <select name="color" defaultValue={x.color || "purple"}>
              {colors.map((c) => (
                <option key={c} value={c}>
                  {c[0].toUpperCase() + c.slice(1)}
                </option>
              ))}
            </select>
          </Field>
        </>
      )}
      {type === "RA duty" && (
        <Field label="Duty type">
          <select name="tag" defaultValue={values.tag ?? (x.tag || "Duty shift")}>
            {[
              "Duty shift",
              "Rounds",
              "One-on-one",
              "Mentoring",
              "Staff meeting",
              "Program",
              "Other",
            ].map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>
        </Field>
      )}
      {isItem && (
        <>
          <div className="pair">
            <Field
              label={task ? "Due date" : "Start date"}
              type="date"
              name="date"
              value={start}
              required
              onChange={(e) => {
                setStart(e.target.value);
                if (e.target.value) setDays([day(e.target.value).getDay()]);
              }}
            />
            <Field
              label={task ? "Due time" : "Start time"}
              type="time"
              name="time"
              required={!task}
              defaultValue={
                values.time ?? (x.time || (task ? "23:59" : type === "RA duty" ? "17:00" : "09:00"))
              }
            />
          </div>
          {!task ? (
            <div className="pair">
              <Field
                label="End date (if later)"
                type="date"
                name="until"
                min={start}
                defaultValue={values.until ?? x.until}
              />
              <Field
                label="End time"
                name="end"
                type="time"
                required
                defaultValue={values.end ?? (x.end || (type === "RA duty" ? "22:00" : "10:00"))}
              />
            </div>
          ) : (
            <>
              <Field label="Priority">
                <select name="priority" defaultValue={values.priority ?? (x.priority || "Medium")}>
                  {["Low", "Medium", "High", "Urgent"].map((p) => (
                    <option key={p}>{p}</option>
                  ))}
                </select>
              </Field>
              <Field
                label="Canvas or reference link"
                name="link"
                type="url"
                defaultValue={values.link ?? x.link}
                maxLength={1000}
                placeholder="https://…"
              />
              {checkLink(x.link) && (
                <a className="textBtn" href={x.link} target="_blank" rel="noreferrer">
                  {ic(ExternalLink, 16)}Open reference
                </a>
              )}
              {x.file && files.some((f) => f.id === x.file) && (
                <a className="textBtn" href={fileUrl(x.file)}>
                  {ic(Download, 16)}Download syllabus
                </a>
              )}
            </>
          )}
          {!x.id && (
            <>
              <div className="pair">
                <Field label="Repeat">
                  <select name="repeat" value={repeat} onChange={(e) => setRepeat(e.target.value)}>
                    <option value="">Doesn’t repeat</option>
                    <option>Daily</option>
                    <option>Weekly</option>
                    <option>Monthly</option>
                  </select>
                </Field>
                {repeat && start && (
                  <Field
                    label="Repeat through"
                    name="stop"
                    type="date"
                    min={start}
                    max={add(start, 365)}
                    required
                    defaultValue={values.stop ?? add(start, 28)}
                  />
                )}
              </div>
              {repeat === "Weekly" && (
                <div className="repeat">
                  {dow.map((d, i) => (
                    <button
                      type="button"
                      key={d}
                      title={d}
                      aria-pressed={days.includes(i)}
                      onClick={() => {
                        setDays(days.includes(i) ? days.filter((v) => v !== i) : [...days, i]);
                        changed();
                      }}
                    >
                      {d.slice(0, 2)}
                    </button>
                  ))}
                </div>
              )}
            </>
          )}
          {x.id && (
            <label className="inline">
              <input type="checkbox" name="done" defaultChecked={draft?.done ?? x.done} />
              Completed
            </label>
          )}
        </>
      )}
      {["Goal", "Trip"].includes(type) && (
        <>
          <div className="pair">
            <Field
              label={type === "Trip" ? "Savings target ($)" : "Target amount"}
              name="target"
              type="number"
              min=".01"
              step=".01"
              max="999999999"
              required
              defaultValue={x.target}
            />
            {type === "Goal" && (
              <Field
                name="unit"
                label="Unit"
                placeholder="books, hours, credits…"
                defaultValue={x.unit}
                required
                maxLength={40}
              />
            )}
          </div>
          <Field
            label="Target date (optional)"
            type="date"
            name="targetDate"
            defaultValue={x.date}
          />
        </>
      )}
      {type === "Progress" && (
        <>
          <h3>{x.title}</h3>
          <div className="pair">
            <Field
              label={x.travel ? "Amount in USD" : "Amount (" + x.unit + ")"}
              name="value"
              type="number"
              step=".01"
              max="999999999"
              required
              defaultValue={entry?.value}
            />
            <Field
              type="date"
              label="Date"
              name="date"
              required
              defaultValue={entry?.date || today}
            />
          </div>
          <p>Use a negative amount to subtract from your total.</p>
          <Field label="Note" name="note" defaultValue={entry?.note} maxLength={200} />
        </>
      )}
      {showFlyer && (
        <>
          <Field
            label="Canva flyer (optional)"
            name="flyer"
            type="url"
            placeholder="https://www.canva.com/…"
            defaultValue={values.flyer ?? x.flyer ?? ""}
            maxLength={1000}
          />
          {isCanvaFlyer(x.flyer) && (
            <a className="textBtn" href={x.flyer} target="_blank" rel="noopener noreferrer">
              {ic(ExternalLink, 16)}Open saved flyer in Canva
            </a>
          )}
        </>
      )}
      {withDetail && (
        <Field label={type === "Note" ? "Note" : "Notes"}>
          <textarea
            name="detail"
            rows={type === "Note" ? 7 : 3}
            defaultValue={values.detail ?? x.detail ?? ""}
            maxLength={2000}
            placeholder={
              type === "Assignment"
                ? "Page numbers, word count, submission instructions…"
                : type === "RA duty"
                  ? "Location or reminders. Keep resident details out of your planner."
                  : "Add details…"
            }
          />
        </Field>
      )}
      {type === "Settings" && (
        <>
          <Field label="Display name" name="name" maxLength={100} defaultValue={data.name} />
          <Field label="Start weeks on">
            <select name="start" defaultValue={data.weekStart}>
              <option value="0">Sunday</option>
              <option value="1">Monday</option>
            </select>
          </Field>
          <h3>Export your plans</h3>
          <p>
            The calendar file includes scheduled items. The JSON backup includes planner details and
            file names. Download your original syllabi separately.
          </p>
          <div className="actions">
            <button
              type="button"
              className="soft"
              onClick={() => saveFile("Planner-2027.ics", calendarFile(schedule), "text/calendar")}
            >
              {ic(Download, 16)}Calendar
            </button>
            <button
              type="button"
              className="soft"
              onClick={() =>
                saveFile("Planner-2027.json", JSON.stringify(data, null, 2), "application/json")
              }
            >
              {ic(Download, 16)}JSON
            </button>
          </div>
        </>
      )}
      {type === "Syllabus" &&
        (x.id ? (
          <a className="textBtn" href={fileUrl(x.id)}>
            {ic(Download, 16)}
            {x.title}
          </a>
        ) : (
          <>
            <label className="upload">
              {ic(FileUp, 28)}
              <strong>{file?.name || "Choose a syllabus"}</strong>
              <span>PDF, DOCX, TXT, CSV, PNG or JPG · Up to 3 MB</span>
              <input
                aria-label="Choose a syllabus"
                type="file"
                accept=".docx,.pdf,.txt,.csv,.jpg,.jpeg,.png"
                onChange={(e) => chooseFile(e.target.files?.[0])}
              />
            </label>
            {!file && !warning && (
              <p>
                Review possible 2027 deadlines before saving. Scans and images can be stored but
                need manual entry.
              </p>
            )}
            {reading ? (
              <p>Looking for dates…</p>
            ) : (
              file && (
                <>
                  <h3>{found.length ? "Review possible deadlines" : "No dates detected"}</h3>
                  <p>
                    {found.length
                      ? "Check each suggestion against the original. Dates without a year use 2027. Only selected rows will be added."
                      : "You can save the file and add assignments manually."}
                  </p>
                  {found.map((r, i) => (
                    <div key={i} className="suggestion">
                      <label className="inline">
                        <input
                          type="checkbox"
                          checked={r.selected}
                          onChange={(e) => changeRow(i, { selected: e.target.checked })}
                        />
                        {r.line}
                      </label>
                      <input
                        aria-label="Assignment title"
                        maxLength={200}
                        value={r.title}
                        required={r.selected}
                        onChange={(e) => changeRow(i, { title: e.target.value })}
                      />
                      <div className="pair">
                        <input
                          type="date"
                          aria-label="Due date"
                          required={r.selected}
                          value={r.date}
                          onChange={(e) => changeRow(i, { date: e.target.value })}
                        />
                        <input
                          type="time"
                          aria-label="Due time"
                          value={r.time}
                          onChange={(e) => changeRow(i, { time: e.target.value })}
                        />
                      </div>
                    </div>
                  ))}
                  <button
                    type="button"
                    className="textBtn"
                    onClick={() =>
                      setFound([
                        ...found,
                        {
                          line: "Manual assignment",
                          title: "",
                          date,
                          time: "23:59",
                          selected: true,
                        },
                      ])
                    }
                  >
                    {ic(Plus, 17)}Add a row
                  </button>
                </>
              )
            )}
          </>
        ))}
      {warning && (
        <p className="formError" role="alert">
          {warning}
        </p>
      )}
      <div className="foot">
        {canDelete && (
          <IButton label="Delete" className="delete" icon={Trash2} onClick={() => ask(true)} />
        )}
        <button type="button" className="soft" onClick={close} disabled={busy}>
          {draft && !storageError ? "Close" : "Cancel"}
        </button>
        <button className="primary" disabled={busy || reading} type="submit">
          {busy
            ? "Saving…"
            : type === "Syllabus" && !x.id
              ? selected.length
                ? "Save + add " + selected.length
                : "Save syllabus"
              : x.id
                ? "Save changes"
                : isItem
                  ? "Save plan"
                  : "Save"}
        </button>
      </div>
    </form>
  );
}
