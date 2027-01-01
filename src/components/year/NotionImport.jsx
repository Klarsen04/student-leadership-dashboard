"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  CalendarDays,
  Check,
  CloudDownload,
  ExternalLink,
  FileUp,
  RefreshCw,
  Search,
  Table2,
} from "lucide-react";
import { isOverdue, taskInstant } from "@/lib/schedule";
import { uid, hm, fmt } from "@/lib/year/planner";
import { scheduleChanged } from "@/lib/useScheduleRefresh";
import {
  csvTable,
  defaultMap,
  reviewNotion,
  applyNotion,
  courseResolver,
  courseRepairs,
  statusChoices,
} from "@/lib/year/notion";

const titles = {
  title: "Assignment title",
  due: "Due date",
  course: "Course",
  status: "Completion status",
  link: "Canvas URL",
};
const date = (d) => fmt(d, { month: "short", day: "numeric", year: "numeric" });
const key = (row) =>
  JSON.stringify([row.pageId || row.index, row.title, row.due, row.subject, row.before?.id]);
const empty = { changes: [], skippedRows: [], sync: [] };
const views = ["All", "Open", "Done", "To import"];

function AssignmentRow({ row, checked, toggle, go, choices, changeStatus, pending }) {
  const { title, due, subject, status, points, url, pageUrl, before, reason, remoteDone } = row;
  const linked = before && !row.entry;
  const changedDate =
    before && due && (before.date !== due.date || (before.time || "") !== due.time);
  const differs = linked && remoteDone !== undefined && remoteDone !== !!before.done;
  return (
    <tr className="notionRow">
      <td className="notionName">
        <div>
          {row.entry ? (
            <input
              type="checkbox"
              aria-label={"Import " + title}
              checked={checked}
              onChange={toggle}
            />
          ) : linked ? (
            <Check size={17} aria-label="Linked" />
          ) : (
            <span>—</span>
          )}
          <span>
            <b>{title || "Untitled assignment"}</b>
            <small>
              {row.entry
                ? before
                  ? "Update"
                  : "New"
                : reason === "Already in Leadora" && linked
                  ? "Linked"
                  : reason}
              {row.category && " · " + row.category}
            </small>
            {before && title !== before.title && <small>Previously {before.title}</small>}
          </span>
        </div>
      </td>

      <td className="notionSubject">{subject ? <span>{subject}</span> : "No course"}</td>
      <td className="notionDate">
        {due ? (
          <>
            <b>{date(due.date)}</b> {hm(due.time)}
            {row.fromSpan && <small>From Date Span</small>}
          </>
        ) : (
          "No due date"
        )}
        {changedDate && (
          <small>
            Saved for {date(before.date)} {hm(before.time)}
          </small>
        )}
      </td>
      <td className="notionPoints">{points ? points + " pts" : "—"}</td>
      <td className="notionState">
        {choices && before?.notionId && row.pageId === before.notionId ? (
          <>
            <select
              className="notionStatusSelect"
              aria-label={"Status for " + title}
              value={pending || row.remoteStatus || ""}
              data-done={pending ? pending === "done" : remoteDone}
              onChange={(event) => changeStatus(row, event.target.value)}
            >
              {!choices[row.remoteStatus] && (
                <option value={row.remoteStatus || ""} disabled>
                  {status || "No status"}
                </option>
              )}
              {Object.entries(choices).map(([key, label]) => (
                <option key={key} value={key}>
                  {key === row.remoteStatus ? status : label}
                </option>
              ))}
            </select>
            {pending && <small>Pending sync</small>}
          </>
        ) : (
          <span data-done={remoteDone}>{status || "No status"}</span>
        )}
        {due &&
          isOverdue({
            status: (linked ? before.done : remoteDone) ? "done" : "todo",
            dueDate: taskInstant(due.date, due.time),
          }) && <small className="late">Overdue</small>}
        {differs && <small>{before.done ? "Done in Leadora" : "Open in Leadora"}</small>}
      </td>
      <td className="notionLinks">
        {pageUrl && (
          <a
            href={pageUrl}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={"Open " + title + " in Notion"}
          >
            Notion <ExternalLink size={12} />
          </a>
        )}
        {url && (
          <a
            href={url}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={"Open " + title + " in Canvas"}
          >
            Canvas <ExternalLink size={12} />
          </a>
        )}
        {before && (
          <button
            aria-label={"Show " + title + " on calendar"}
            onClick={() => go("Calendar", before.date)}
          >
            <CalendarDays size={16} /> Calendar
          </button>
        )}
      </td>
    </tr>
  );
}

export default function NotionImport({
  items,
  data,
  busy,
  go,
  save,
  editing,
  background = false,
  showAssignments,
}) {
  const [table, setTable] = useState(null);
  const [custom, setCustom] = useState(false);
  const [map, setMap] = useState({});
  const [selected, select] = useState(null);
  const [loading, setLoading] = useState(false);
  const [pending, setPending] = useState({});
  const [syncWarning, setSyncWarning] = useState("");
  const [error, warn] = useState("");
  const [setup, setSetup] = useState("");
  const [notice, setNotice] = useState("");
  const [view, setView] = useState("All");
  const [query, setQuery] = useState("");
  const [destinations, setDestinations] = useState(new Map());
  const [course, setCourse] = useState("");
  const [sort, setSort] = useState("Due date");
  const [refreshed, setRefreshed] = useState("");
  const controller = useRef(null);
  const lastRequest = useRef(0);
  const applied = useRef(null);

  const load = useCallback(async (file = null, automatic = false) => {
    if (controller.current) return;
    const abort = new AbortController();
    controller.current = abort;
    lastRequest.current = Date.now();
    setLoading(true);
    warn("");
    try {
      let result;
      if (file) {
        if (file.size > 3000000) throw Error("Choose a CSV under 3 MB.");
        result = csvTable(await file.text());
      } else {
        const reply = await fetch("/api/notion", {
          method: "POST",
          headers: { "X-Leadora": "assignments" },
          signal: abort.signal,
          cache: "no-store",
        });
        result = await reply.json();
        if (!reply.ok) throw Error(result.error || "Sign in again to connect.");
        if (abort.signal.aborted) return;
        if (result.setup) {
          setSetup(result.id);
          setTable(null);
          return;
        }
      }
      if (abort.signal.aborted) return;
      if (!result.rows.length) throw Error("This database has no accessible assignments.");
      setSetup("");
      setCustom(false);
      const mapping = defaultMap(result.headers, result.types);
      setMap(mapping);
      setTable(result);
      // Another open device may already have delivered our queued change.
      if (result.types) {
        const options = statusChoices(
          result.types[mapping.status],
          result.statuses?.[mapping.status]
        );
        setPending((current) => {
          if (!Object.keys(current).length) return current;
          const next = { ...current };
          for (const row of result.rows)
            if (next[row.pageId] && options[next[row.pageId]] === row.cells[mapping.status])
              delete next[row.pageId];
          return next;
        });
      }
      setRefreshed(new Date().toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }));
      if (!automatic) {
        setDestinations(new Map());
        setView("All");
        setCourse("");
        setQuery("");
        select(null);
        setNotice("");
      }
    } catch (e) {
      if (!abort.signal.aborted) warn(e.message || "Couldn’t read your assignments.");
    } finally {
      if (controller.current === abort) {
        controller.current = null;
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    load();
    return () => {
      controller.current?.abort();
      controller.current = null;
    };
  }, [load]);

  const live = !!table?.types && !custom;
  useEffect(() => {
    if (!live || busy || editing) return;
    function refresh() {
      if (!document.hidden && navigator.onLine && Date.now() - lastRequest.current > 3000)
        load(null, true);
    }
    const timer = setInterval(refresh, 60000);
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", refresh);
      clearInterval(timer);
    };
  }, [live, busy, editing, load]);

  const choices = useMemo(
    () => (live ? statusChoices(table.types[map.status], table.statuses?.[map.status]) : {}),
    [live, table, map.status]
  );
  useEffect(() => {
    if (!live) return;
    function synced({ detail: { message, updates, datesChanged } }) {
      if (datesChanged) load(null, true);
      setSyncWarning(message);
      if (!updates.length) return;
      const labels = new Map(updates.map((x) => [x.pageId, x.label]));
      setTable((previous) => ({
        ...previous,
        rows: previous.rows.map((row) => {
          if (!labels.has(row.pageId)) return row;
          const cells = [...row.cells];
          cells[map.status] = labels.get(row.pageId);
          return { ...row, cells };
        }),
      }));
      setPending((current) => {
        const next = { ...current };
        for (const { pageId, label } of updates)
          if (message || choices[next[pageId]] === label) delete next[pageId];
        return next;
      });
    }
    window.addEventListener("leadora:notion-result", synced);
    return () => window.removeEventListener("leadora:notion-result", synced);
  }, [live, map.status, choices, load]);

  async function changeStatus(row, status) {
    const { pageId, before } = row;
    if (!before?.notionId || before.notionId !== pageId || !choices[status]) return;
    setPending((current) => ({ ...current, [pageId]: status }));
    try {
      const response = await fetch("/api/tasks", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: before.id, status }),
      });
      if (!response.ok) throw Error();
      scheduleChanged();
    } catch {
      setPending((current) => ({ ...current, [pageId]: undefined }));
      warn("Couldn’t save your status. Please try again.");
    }
  }

  const needsColumns = map.due < 0 || map.title < 0 || map.due === map.title;
  const { changes, skippedRows, sync } = useMemo(
    () => (table && !needsColumns ? reviewNotion(table, map, items, data.courses, !live) : empty),
    [table, map, items, data.courses, needsColumns, live]
  );
  // Live statuses are reconciled on the server. Only repair missing courses here.
  // Use the current planner revision and its normal conflict/transaction handling.
  useEffect(() => {
    if (!live || busy || editing || !table || applied.current === table) return;
    applied.current = table;
    if (!sync.length) return;
    save(applyNotion(data, sync, uid, new Map()), "", false).then((ok) => {
      if (!ok) warn("Couldn’t sync the linked assignments. Refresh to retry.");
      else
        setNotice(
          "Updated " + sync.length + " linked assignment" + (sync.length === 1 ? "" : "s") + "."
        );
    });
  }, [live, busy, editing, table, sync, data, save]);

  const rows = useMemo(() => [...changes, ...skippedRows], [changes, skippedRows]);
  const visible = useMemo(() => {
    const term = query.trim().toLowerCase();
    return rows
      .filter((r) => {
        if (course && course !== r.subject) return false;
        if (view === "Done" && r.remoteDone !== true) return false;
        if (view === "Open" && r.remoteDone === true) return false;
        if (view === "To import" && !r.entry) return false;
        return [r.title, r.subject, r.status, r.category].join(" ").toLowerCase().includes(term);
      })
      .sort((a, b) => {
        if (sort === "Source order") return a.index - b.index;
        if (sort === "Name")
          return (a.title || "").localeCompare(b.title || "", undefined, { numeric: true });
        if (!a.due || !b.due) return Number(!!b.due) - Number(!!a.due);
        const stamp = (r) => r.due.date + (r.due.time || "23:59");
        return stamp(a).localeCompare(stamp(b));
      });
  }, [course, query, rows, view, sort]);
  const subjects = [...new Set(rows.map((r) => r.subject).filter(Boolean))].sort();
  const available = visible.filter((r) => r.entry);
  const picked = available.filter((r) => (selected ? selected.has(key(r)) : !r.before));
  const chosen = new Set(picked.map(key));

  const resolve = useMemo(
    () => courseResolver(data.courses, data.items),
    [data.courses, data.items]
  );
  const destination = (s) => {
    const id = destinations.get(s);
    if (
      id === "unfiled" ||
      (id === "create" && !resolve(s)) ||
      data.courses.some((c) => c.id === id)
    )
      return id;
    return resolve(s)?.id || "";
  };
  const needed = new Set(
    picked
      .filter((r) => r.subject && !r.entry.course && !destination(r.subject))
      .map((r) => r.subject)
  );
  async function repair(subject, id) {
    if (busy || !data.courses.some((c) => c.id === id)) return;
    const updates = new Set(courseRepairs(data.items, subject, id));
    if (
      await save(
        { items: data.items.map((x) => (updates.has(x) ? { ...x, course: id } : x)) },
        "Updated course links",
        false
      )
    )
      setNotice("Updated " + updates.size + " saved assignment(s).");
  }

  async function submit() {
    if (busy || !picked.length || needed.size) return;
    if (
      await save(
        applyNotion(
          data,
          picked,
          uid,
          new Map(subjects.filter((s) => destinations.has(s)).map((s) => [s, destination(s)]))
        ),
        "Saved to Assignments, Tasks and Calendar"
      )
    ) {
      select(new Set());
      setView("All");
      setNotice(
        "Saved " +
          picked.length +
          " assignment" +
          (picked.length === 1 ? "" : "s") +
          " to your planner and calendar."
      );
    }
  }
  if (background)
    return error ? (
      <p role="status">
        Notion sync paused.{" "}
        <button className="textBtn" onClick={() => go("Notion")}>
          Check connection
        </button>
      </p>
    ) : null;
  return (
    <div className="academicFlow">
      <section className="card notionSpace">
        <div className="row wrap">
          <div>
            <h3>
              <Table2 size={21} />
              Notion assignments
            </h3>
            {table && (
              <small>
                {live ? "Connected" : "Preview"} · {refreshed} · {rows.length} assignment
                {rows.length === 1 ? "" : "s"}
              </small>
            )}
          </div>
          <div className="actions">
            <button
              className="soft"
              disabled={loading || busy}
              aria-label={loading ? "Refreshing…" : "Refresh from Notion"}
              onClick={() => {
                load();
                window.dispatchEvent(new Event("leadora:check-notion"));
              }}
            >
              <RefreshCw size={16} />
              {loading ? (
                "Refreshing…"
              ) : (
                <span>
                  Refresh<span className="notionLong"> from Notion</span>
                </span>
              )}
            </button>
            <label className="soft filePicker">
              <FileUp size={16} />
              <span>
                Choose <span className="notionLong">Notion </span>CSV
              </span>
              <input
                type="file"
                accept=".csv,text/csv"
                disabled={loading || busy}
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) load(file);
                  e.target.value = "";
                }}
              />
            </label>
          </div>
        </div>
        {setup && (
          <div className="importInfo">
            <b>Connect your assignments database</b>
            <p>
              Give the Notion connection Read content and Update content access to your assignments
              database. In hosting settings, add NOTION_TOKEN, NOTION_DATA_SOURCE_ID and
              NOTION_OWNER_USER_ID, then redeploy. Your Leadora user ID is <code>{setup}</code>.
            </p>
            <p>You can also use a Notion CSV without a connection.</p>
          </div>
        )}
        {error && <p role="alert">{error}</p>}
        {live && syncWarning && (
          <p role="status" className="late">
            {syncWarning}
          </p>
        )}
        {table && (
          <>
            <p>
              {live
                ? "Linked statuses sync both ways. New Notion deadlines move automatic sessions unless you also edited the date here. Review conflicting dates below."
                : "Review the selected rows before importing. This preview won’t write to Notion."}
            </p>
            <p>
              Importing books study time on both calendars using your{" "}
              <button className="textBtn" onClick={() => go("Study")}>
                Study hours
              </button>
              . Mark work done to clear its future automatic sessions.
            </p>
            <details className="notionColumns" open={needsColumns}>
              <summary>Match columns</summary>
              <div className="studyFields">
                {Object.entries(titles).map(([name, title]) => (
                  <label key={name}>
                    {title}
                    <select
                      value={map[name]}
                      onChange={(e) => {
                        setCustom(true);
                        select(null);

                        setCourse("");
                        setMap({ ...map, [name]: Number(e.target.value) });
                      }}
                    >
                      <option value="-1">
                        {name === "title" || name === "due" ? "Choose column" : "None"}
                      </option>
                      {table.headers.map((h, i) => (
                        <option key={i} value={i}>
                          {h}
                        </option>
                      ))}
                    </select>
                  </label>
                ))}
              </div>
              <p>
                Only linked statuses are sent to Notion. Use Due or the end of Date Span. Times are
                shown in {Intl.DateTimeFormat().resolvedOptions().timeZone}. Numeric dates use
                month/day/year. Refresh restores automatic matching.
              </p>
            </details>
            {needsColumns ? (
              <p role="status">
                {table.types && table.headers.length === 1 && table.types[0] === "title"
                  ? "Notion only shared the title. Check the original assignments data source for a Due column."
                  : "Choose separate assignment title and due date columns above."}
              </p>
            ) : (
              <>
                {!!subjects.length && (
                  <details className="notionColumns" open={!!needed.size || destinations.size > 0}>
                    <summary>
                      Match courses{" "}
                      {needed.size ? "· " + needed.size + " to review" : "· " + subjects.length}
                    </summary>
                    <p>
                      Choose one destination per Canvas label. Future imports reuse matching saved
                      assignments. To change previously imported assignments together, choose Move.
                    </p>
                    <div className="studyFields">
                      {subjects.map((s) => {
                        const id = destination(s);
                        const target = data.courses.find((c) => c.id === id);
                        const count = target ? courseRepairs(data.items, s, id).length : 0;
                        return (
                          <div key={s} className="min-w-0 [overflow-wrap:anywhere]">
                            <label>
                              {s}
                              <select
                                aria-label={"Match course for " + s}
                                value={id}
                                onChange={(e) =>
                                  setDestinations(new Map(destinations).set(s, e.target.value))
                                }
                              >
                                <option value="" disabled>
                                  Choose a course
                                </option>
                                {data.courses.map((c) => (
                                  <option key={c.id} value={c.id}>
                                    {[c.code, c.title, c.term].filter(Boolean).join(" · ")}
                                  </option>
                                ))}
                                {!resolve(s) && <option value="create">Create a new course</option>}
                                <option value="unfiled">Import without a course</option>
                              </select>
                            </label>
                            {count > 0 && (
                              <button
                                type="button"
                                className="soft"
                                disabled={busy || loading}
                                onClick={() => repair(s, id)}
                              >
                                Move {count} saved {count === 1 ? "assignment" : "assignments"} to{" "}
                                {target.code || target.title}
                              </button>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </details>
                )}
                {!!needed.size && (
                  <p role="status">
                    Choose a course in Match courses or deselect the unmatched assignments to
                    import.
                  </p>
                )}
                <div className="row wrap notionTools">
                  <div className="tabs">
                    {views.map((v) => (
                      <button
                        key={v}
                        aria-pressed={view === v}
                        className={view === v ? "active" : ""}
                        onClick={() => {
                          setView(v);
                        }}
                      >
                        {v}
                      </button>
                    ))}
                  </div>
                  <div className="notionFilters">
                    <label>
                      <Search size={16} />
                      <input
                        type="search"
                        aria-label="Search Notion"
                        value={query}
                        placeholder="Search assignments"
                        onChange={(e) => {
                          setQuery(e.target.value);
                        }}
                      />
                    </label>
                    <select
                      aria-label="Notion course"
                      value={course}
                      onChange={(e) => {
                        setCourse(e.target.value);
                      }}
                    >
                      <option value="">All courses</option>
                      {subjects.map((s) => (
                        <option key={s}>{s}</option>
                      ))}
                    </select>
                    <select
                      aria-label="Sort assignments"
                      value={sort}
                      onChange={(e) => setSort(e.target.value)}
                    >
                      <option>Due date</option>
                      <option>Name</option>
                      <option>Source order</option>
                    </select>
                  </div>
                </div>
                <div className="row wrap notionSelection">
                  <div className="actions">
                    <small>
                      {visible.length} shown
                      <span className="notionLong">
                        {" "}
                        · {Intl.DateTimeFormat().resolvedOptions().timeZone}
                      </span>
                    </small>
                    {!!available.length && (
                      <>
                        <button
                          className="textBtn"
                          onClick={() => select(new Set(available.map(key)))}
                        >
                          Select shown
                        </button>
                        <button className="textBtn" onClick={() => select(new Set())}>
                          Clear
                        </button>
                      </>
                    )}
                  </div>
                  <div className="actions">
                    <button
                      className="soft"
                      aria-label="View assignments"
                      onClick={() => showAssignments(rows.find((r) => r.before)?.before.date)}
                    >
                      <span className="notionLong">View assignments</span>
                      <span className="notionShort">View saved</span>
                    </button>
                    {!!available.length && (
                      <button
                        className="primary"
                        disabled={busy || loading || !picked.length || !!needed.size}
                        aria-label={
                          "Import " +
                          picked.length +
                          " assignment" +
                          (picked.length === 1 ? "" : "s")
                        }
                        onClick={submit}
                      >
                        <CloudDownload size={16} />
                        <span>
                          Import {picked.length}
                          <span className="notionLong">
                            {" "}
                            assignment{picked.length === 1 ? "" : "s"}
                          </span>
                        </span>
                      </button>
                    )}
                  </div>
                </div>
                {notice && (
                  <div className="notionNotice" role="status">
                    <Check size={16} />
                    {notice}
                  </div>
                )}
                {visible.length ? (
                  <div className="notionGrid">
                    <table aria-label="Notion assignments">
                      <thead>
                        <tr>
                          {["Assignment", "Course", "Due", "Points", "Status", "Links"].map((h) => (
                            <th key={h} scope="col">
                              {h}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {visible.map((row) => (
                          <AssignmentRow
                            key={row.index}
                            row={row}
                            choices={Object.keys(choices).length ? choices : null}
                            pending={pending[row.pageId]}
                            changeStatus={changeStatus}
                            checked={chosen.has(key(row))}
                            go={go}
                            toggle={(e) => {
                              const next = new Set(
                                selected ?? changes.filter((r) => !r.before).map(key)
                              );
                              if (e.target.checked) next.add(key(row));
                              else next.delete(key(row));
                              select(next);
                            }}
                          />
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <p role="status">
                    {view === "To import" && !changes.length
                      ? "You're up to date. No new or changed assignments."
                      : "No assignments match these filters."}
                  </p>
                )}
              </>
            )}
          </>
        )}
      </section>
    </div>
  );
}
