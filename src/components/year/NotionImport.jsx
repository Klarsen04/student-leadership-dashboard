"use client";
import { useState, useMemo } from "react";
import { CloudDownload, FileUp } from "lucide-react";
import { uid, hm, fmt } from "@/lib/year/planner";
import { csvTable, defaultMap, reviewNotion } from "@/lib/year/notion";

const titles = { title: "Assignment title", due: "Due date", course: "Course", link: "Canvas URL" };
const key = (x) =>
  JSON.stringify([
    x.entry.notionId,
    x.entry.link,
    x.entry.title,
    x.entry.date,
    x.entry.time,
    x.subject,
    x.before?.id,
  ]);
const deadline = (due) =>
  [fmt(due.date, { month: "short", day: "numeric", year: "numeric" }), hm(due.time)]
    .filter(Boolean)
    .join(" · ");

function DeadlineRow({ row, checked, onChange }) {
  const { title, subject, due, url, points, status, before, reason, fromSpan } = row;
  const info = [subject, points && points + " pts", status].filter(Boolean).join(" · ");
  const content = (
    <>
      <span>
        <b>{title || "Untitled assignment"}</b>
        {info && <small>{info}</small>}
        {before && (
          <small>
            Update from {before.title} · {deadline(before)}
          </small>
        )}
        {reason && <small>{reason}</small>}
      </span>
      {due && (
        <span className="notionDue">
          {deadline(due)}
          {fromSpan && <small>From Date Span</small>}
        </span>
      )}
    </>
  );
  return (
    <div className="notionRow">
      {reason ? (
        <div className="notionCells">{content}</div>
      ) : (
        <label className="notionCells">
          <input type="checkbox" checked={checked} onChange={onChange} />
          {content}
        </label>
      )}
      {url && (
        <a
          href={url}
          rel="noopener noreferrer"
          target="_blank"
          aria-label={"Open " + title + " in Canvas"}
        >
          Canvas ↗
        </a>
      )}
    </div>
  );
}

export default function NotionImport({ items, data, busy, save, go }) {
  const [table, setTable] = useState(null);
  const [map, setMap] = useState({});
  const [selected, select] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, warn] = useState("");
  const [setup, setSetup] = useState("");
  const needsColumns = map.due < 0 || map.title < 0 || map.due === map.title;
  const { changes, skippedRows } = useMemo(
    () =>
      table && !needsColumns
        ? reviewNotion(table, map, items, data.courses)
        : { changes: [], skippedRows: [] },
    [table, map, items, data.courses, needsColumns]
  );
  const picked = changes.filter((x) => (selected ? selected.includes(key(x)) : !x.before));
  async function load(file) {
    setLoading(true);
    warn("");
    setSetup("");
    setTable(null);
    select(null);
    try {
      let result;
      if (file) {
        if (file.size > 3000000) throw Error("Choose a CSV under 3 MB.");
        result = csvTable(await file.text());
      } else {
        const reply = await fetch("/api/notion", {
          method: "POST",
          headers: { "X-Leadora": "assignments" },
        });
        result = await reply.json();
        if (!reply.ok) throw Error(result.error || "Sign in again to connect.");
        if (result.setup) {
          setSetup(result.id);
          return;
        }
      }
      if (!result.rows.length) throw Error("This database has no accessible assignments.");
      setMap(defaultMap(result.headers, result.types));
      setTable(result);
    } catch (e) {
      warn(e.message || "Couldn’t read the assignment list.");
    } finally {
      setLoading(false);
    }
  }
  async function submit() {
    const updates = new Map(picked.filter((x) => x.before).map((x) => [x.before.id, x.entry]));
    const fresh = picked.filter((x) => !x.before).map((x) => ({ ...x.entry, id: uid() }));
    const merged = [...data.items.map((x) => updates.get(x.id) || x), ...fresh];
    if (await save({ items: merged }, "Saved to Assignments, Tasks and Calendar")) {
      setTable(null);
      go("Assignments", picked[0].entry.date);
    }
  }
  return (
    <div className="academicFlow">
      <section className="card">
        <h3>From Canvas to Leadora</h3>
        <p>
          Export your Canvas assignments to Notion, then refresh here to review them. You can also
          choose an unzipped Notion CSV.
        </p>
        <div className="actions">
          <button className="primary" disabled={loading || busy} onClick={() => load()}>
            <CloudDownload size={17} />
            Refresh from Notion
          </button>
          <label className="soft filePicker">
            <FileUp size={17} />
            Choose Notion CSV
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
        {setup && (
          <div className="importInfo">
            <b>Connect your assignments database</b>
            <p>
              Share only that database with a read-only Notion connection. In the hosting settings,
              add NOTION_TOKEN, NOTION_DATA_SOURCE_ID and NOTION_OWNER_USER_ID, then redeploy. Your
              Leadora user ID is <code>{setup}</code>.
            </p>
            <p>You can use CSV without a connection.</p>
          </div>
        )}
        {loading && <p role="status">Checking assignments…</p>}
        {error && <p role="alert">{error}</p>}
        <p>
          Refresh only previews assignments. Import saves selected deadlines to Assignments, Tasks
          and Calendar. Your Leadora completion status stays the same.
        </p>
      </section>
      {table && (
        <section className="card">
          <h3>Review deadlines</h3>
          <details className="notionColumns" open={needsColumns}>
            <summary>Match columns</summary>
            <div className="studyFields">
              {Object.entries(titles).map(([name, title]) => (
                <label key={name}>
                  {title}
                  <select
                    value={map[name]}
                    onChange={(e) => {
                      select(null);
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
              Use the due date, or the end of a date range. Include the Canvas URL to match CSV
              updates. Numeric dates use month/day/year.
            </p>
          </details>
          {needsColumns ? (
            <p role="status">
              {table.types && table.headers.length === 1 && table.types[0] === "title"
                ? "Notion only shared the title. Check that the connected data source is the assignments table with a Due column. You can also import its CSV."
                : "Choose separate assignment title and due date columns above."}
            </p>
          ) : (
            <>
              <p role="status">
                {changes.length} new or updated · {skippedRows.length} skipped · Times in{" "}
                {Intl.DateTimeFormat().resolvedOptions().timeZone}
              </p>
              {changes.length > 0 && (
                <>
                  <div className="actions">
                    <button className="soft" onClick={() => select(changes.map(key))}>
                      Select all
                    </button>
                    <button className="soft" onClick={() => select([])}>
                      Clear selection
                    </button>
                  </div>
                  <div className="importList">
                    {changes.map((x) => (
                      <DeadlineRow
                        key={key(x)}
                        row={x}
                        checked={picked.includes(x)}
                        onChange={(e) =>
                          select(
                            e.target.checked
                              ? [...picked.map(key), key(x)]
                              : picked.filter((y) => y !== x).map(key)
                          )
                        }
                      />
                    ))}
                  </div>
                  <button className="primary" onClick={submit} disabled={busy || !picked.length}>
                    Import {picked.length} assignment{picked.length === 1 ? "" : "s"}
                  </button>
                </>
              )}
              {skippedRows.length > 0 && (
                <details open={!changes.length} className="notionColumns">
                  <summary>Skipped assignments ({skippedRows.length})</summary>
                  <div className="importList">
                    {skippedRows.map((row, i) => (
                      <DeadlineRow key={i} row={row} />
                    ))}
                  </div>
                </details>
              )}
            </>
          )}
        </section>
      )}
    </div>
  );
}
