"use client";
import { useState, useMemo } from "react";
import { CloudDownload, FileUp } from "lucide-react";
import { uid, hm } from "@/lib/year/planner";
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
export default function NotionImport({ items, data, busy, save, go }) {
  const [table, setTable] = useState(null);
  const [map, setMap] = useState({});
  const [selected, select] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, warn] = useState("");
  const [setup, setSetup] = useState("");
  const { changes, skipped } = useMemo(
    () => (table ? reviewNotion(table, map, items, data.courses) : { changes: [], skipped: 0 }),
    [table, map, items, data.courses]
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
      setMap(defaultMap(result.headers));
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
          Run your Canvas extension and export to Notion as usual. Refresh here to review deadlines,
          or export the Notion database as CSV and select the unzipped file.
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
          This import is one-way. It keeps your completion status and never deletes work. For date
          ranges, Leadora uses the end. Use a Canvas URL column to recognize changed CSV deadlines.
        </p>
      </section>
      {table && (
        <section className="card">
          <h3>Review deadlines</h3>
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
          {map.due < 0 || map.title < 0 || map.due === map.title ? (
            <p>Choose separate title and due date columns.</p>
          ) : (
            <>
              <p>
                {changes.length} new or updated · {skipped} unchanged, repeated or missing a usable
                title or date. Times are shown in your local time zone. Check numeric dates, which
                use month/day/year.
              </p>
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
                  <label key={key(x)} className="studyRow">
                    <input
                      type="checkbox"
                      checked={picked.includes(x)}
                      onChange={(e) =>
                        select(
                          e.target.checked
                            ? [...picked.map(key), key(x)]
                            : picked.filter((y) => y !== x).map(key)
                        )
                      }
                    />
                    <span>
                      <b>{x.entry.title}</b>
                      <small>
                        {x.subject}{" "}
                        {x.before
                          ? " · Update from " + x.before.date + " " + hm(x.before.time) + " → "
                          : " · "}
                        {x.entry.date} {hm(x.entry.time)}
                      </small>
                    </span>
                  </label>
                ))}
              </div>
              <button className="primary" onClick={submit} disabled={busy || !picked.length}>
                Import {picked.length} assignment{picked.length === 1 ? "" : "s"}
              </button>
            </>
          )}
        </section>
      )}
    </div>
  );
}
