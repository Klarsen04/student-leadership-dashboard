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
import { csvTable, defaultMap, reviewNotion, applyNotion } from "@/lib/year/notion";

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

function AssignmentRow({ row, checked, toggle, go }) {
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
        <span data-done={remoteDone}>{status || "No status"}</span>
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
  const [error, warn] = useState("");
  const [setup, setSetup] = useState("");
  const [notice, setNotice] = useState("");
  const [view, setView] = useState("All");
  const [query, setQuery] = useState("");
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
      setRefreshed(new Date().toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }));
      if (!automatic) {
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

  const needsColumns = map.due < 0 || map.title < 0 || map.due === map.title;
  const { changes, skippedRows, sync } = useMemo(
    () => (table && !needsColumns ? reviewNotion(table, map, items, data.courses) : empty),
    [table, map, items, data.courses, needsColumns]
  );
  // Apply only ID-linked status and missing course metadata once per live response.
  // Use the current planner revision and its normal conflict/transaction handling.
  useEffect(() => {
    if (!live || busy || editing || !table || applied.current === table) return;
    applied.current = table;
    if (!sync.length) return;
    save(applyNotion(data, sync, uid), "", false).then((ok) => {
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

  async function submit() {
    if (busy || !picked.length) return;
    if (await save(applyNotion(data, picked, uid), "Saved to Assignments, Tasks and Calendar")) {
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
              onClick={() => load()}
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
              Share it with a read-only Notion connection. In hosting settings, add NOTION_TOKEN,
              NOTION_DATA_SOURCE_ID and NOTION_OWNER_USER_ID, then redeploy. Your Leadora user ID is{" "}
              <code>{setup}</code>.
            </p>
            <p>You can also use a Notion CSV without a connection.</p>
          </div>
        )}
        {error && <p role="alert">{error}</p>}
        {table && (
          <>
            <p>
              {live
                ? "Task status syncs from Notion. Select new assignments and deadline changes to import."
                : "Review the selected rows before importing. Live sync is paused for this preview."}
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
                Nothing is written back to Notion. Use Due or the end of Date Span. Times are shown
                in {Intl.DateTimeFormat().resolvedOptions().timeZone}. Numeric dates use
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
                        disabled={busy || loading || !picked.length}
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
