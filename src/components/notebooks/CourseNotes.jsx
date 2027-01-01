"use client";
import { useEffect, useMemo, useState } from "react";
import { BookOpen, CalendarDays, FileDown, Plus, Search } from "lucide-react";
import { useSyncedSetting } from "@/lib/synced-setting";
import { useScheduleRefresh } from "@/lib/useScheduleRefresh";
import {
  groupCourses,
  reviewPrompts,
  journalSetting,
  saveCourseNote,
  exportCourse,
} from "@/lib/course-notes";
import { current, uid, fmt } from "@/lib/year/planner";
import { mergeLinks } from "@/lib/year/links";
import { isOwned, fileMissing, duplicatePlanner } from "@/lib/planner-library";
import { loadPageIndex } from "@/lib/planner-pages";
import { toast } from "sonner";
const btn =
  "inline-flex items-center justify-center gap-1.5 min-h-10 rounded-xl bg-[#f1eafb] px-3 py-2 text-sm font-semibold text-[#5b3b81] hover:bg-[#e8dcfb]";
const input =
  "w-full min-w-0 rounded-xl border border-[#e3dae9] bg-white px-3 py-2.5 text-base font-normal text-[#372b45] focus:outline-purple-400";
const dateLabel = (d) => fmt(d, { month: "short", day: "numeric", year: "numeric" });
export default function CourseNotes({ planners, onOpen, onChanged }) {
  const {
    value: notes,
    current: latest,
    setValue,
    hydrated,
    owner,
  } = useSyncedSetting(journalSetting);
  const [data, update] = useState(null);
  const [includeFormer, setIncludeFormer] = useState(false);
  const [q, search] = useState("");
  const [draft, edit] = useState(null);
  const [error, problem] = useState("");
  const [saving, wait] = useState(false);
  const [version, reload] = useState(0);
  useScheduleRefresh(() => reload((n) => n + 1));
  useEffect(() => {
    if (!owner) return;
    const controller = new AbortController();
    fetch("/api/year?year=" + current().slice(0, 4), {
      cache: "no-store",
      signal: controller.signal,
    })
      .then(async (r) => {
        if (!r.ok) throw Error();
        const { data, links } = await r.json();
        if (!controller.signal.aborted) {
          const plan = mergeLinks(data, links);
          const undated = (data?.items || [])
            .filter((x) => x.kind === "Assignment" && links[x.id]?.dueDate === null)
            .map((x) => ({ ...x, date: "", title: links[x.id].title }));
          update({ courses: plan?.courses || [], items: [...(plan?.items || []), ...undated] });
          problem("");
        }
      })
      .catch(() => {
        if (!controller.signal.aborted)
          problem("Couldn’t refresh your courses. Your saved notes are still available.");
      });
    return () => controller.abort();
  }, [owner, version]);
  const groups = useMemo(
    () => groupCourses(data?.courses || [], data?.items || [], notes),
    [data, notes]
  );
  const former = groups.filter((g) => g.archived);
  const shown = q.trim()
    ? groupCourses(data?.courses || [], data?.items || [], notes, q)
    : groups.filter((g) => includeFormer || !g.archived);
  const group = groups.find((x) => x.id === draft?.course);
  const books = planners.filter(isOwned);
  const field = (patch) => edit((prev) => ({ ...prev, ...patch }));
  const cache = "course-note-draft:" + owner;
  useEffect(() => {
    if (!owner) return;
    try {
      const n = JSON.parse(localStorage.getItem(cache));
      if (n?.course && n?.id) edit(n);
    } catch {}
  }, [owner, cache]);
  useEffect(() => {
    if (draft && owner) {
      try {
        localStorage.setItem(cache, JSON.stringify(draft));
      } catch {
        toast.warning("Draft storage is full. Save this note before leaving.");
      }
    }
  }, [cache, draft, owner]);
  function close() {
    edit(null);
    try {
      localStorage.removeItem(cache);
    } catch {}
  }
  function begin(c, kind) {
    edit({
      id: uid(),
      title: "",
      kind,
      date: current(),
      body: "",
      course: c.id,
      courseName: c.name,
      entry: "",
      book: "",
      page: 1,
    });
  }
  async function open(n) {
    const book = books.find((x) => x.id === n.book);
    if (!book || (await fileMissing(book))) {
      toast.error("Restore the notebook or add its PDF on this device first.");
      return;
    }
    const index = await loadPageIndex(book);
    const page = index.pages.findIndex((x) => x.slot === n.slot) + 1;
    if (!page) {
      toast.error("That handwritten page is no longer in the notebook.");
      return;
    }
    onOpen(book.id, page);
  }
  async function submit(e) {
    e.preventDefault();
    if (saving || !group) return;
    wait(true);
    try {
      const n = { ...draft, courseName: group.name };
      const book = books.find((x) => x.id === n.book);
      if (n.book === "new") {
        if (!n.title.trim()) throw Error("Name the note first.");
        const base = planners.find(
          (p) => p.id === (n.kind === "Assignment" ? "assignment-notebook" : "cornell-notebook")
        );
        if (!base) throw Error("Reload the template shelf and try again.");
        const result = await duplicatePlanner(base, {
          name: (group.name + " · " + n.title).slice(0, 80),
          withInk: false,
        });
        n.book = result.id;
        n.bookName = result.name;
        n.page = 2;
        n.slot = 2;
        field({ book: n.book, bookName: n.bookName, page: n.page, slot: n.slot });
        await onChanged();
      } else if (n.book && !n.slot) {
        if (!book) throw Error("Choose an available notebook or detach the page.");
        const index = await loadPageIndex(book);
        const target = index.pages[n.page - 1];
        if (!target) throw Error("Choose a page in this notebook.");
        n.slot = target.slot;
        n.bookName = book.name;
      }
      const saved = latest().find((x) => x.id === n.id);
      if ((saved?.modified || 0) !== (n.modified || 0))
        throw Error("This note changed elsewhere. Save a separate copy to keep both versions.");
      n.modified = Date.now();
      setValue(saveCourseNote(latest(), n));
      close();
      if (group.archived) setIncludeFormer(true);
      search("");
      toast.success("Saved to " + group.name);
    } catch (e) {
      toast.error(e.message);
    } finally {
      wait(false);
    }
  }
  function download(g) {
    const url = URL.createObjectURL(
      new Blob([exportCourse(g)], { type: "text/plain;charset=utf-8" })
    );
    const a = document.createElement("a");
    a.href = url;
    a.download = g.name.replace(/[^\w -]/g, "").slice(0, 60) + " notes.txt";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  if (!hydrated || (!data && !error)) return <p className="p-6">Loading course notes…</p>;
  return (
    <div className="px-4 md:px-8 pb-8 text-[#392a46] space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <h2 className="text-xl font-bold flex-1">Course notes</h2>
        <a href="/year?section=Courses" className={btn}>
          Manage courses
        </a>
      </div>
      {error && (
        <p role="alert">
          {error}{" "}
          <button className={btn} onClick={() => reload((v) => v + 1)}>
            Retry
          </button>
        </p>
      )}
      {draft ? (
        <form
          onSubmit={submit}
          className="rounded-3xl bg-[#fffdf9] border border-[#e7ddef] p-4 md:p-6 space-y-4"
        >
          <h3 className="text-lg font-bold">{draft.modified ? "Edit note" : "New note"}</h3>
          <div className="grid sm:grid-cols-2 gap-3">
            <label>
              Course
              <select
                className={input}
                value={draft.course}
                onChange={(e) => field({ course: e.target.value, entry: "", entryTitle: "" })}
              >
                {groups.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Note type
              <select
                className={input}
                value={draft.kind}
                onChange={(e) => field({ kind: e.target.value, entry: "", entryTitle: "" })}
              >
                {Object.keys(reviewPrompts).map((t) => (
                  <option key={t}>{t}</option>
                ))}
              </select>
            </label>
            <label>
              Date
              <input
                required
                type="date"
                className={input}
                value={draft.date}
                onChange={(e) => field({ date: e.target.value })}
              />
            </label>
            <label>
              Link a calendar item
              <select
                className={input}
                value={draft.entry}
                onChange={(e) => {
                  const row = group?.entries.find((x) => x.id === e.target.value);
                  field({
                    entry: e.target.value,
                    entryTitle: row?.title || "",
                    title: draft.title || row?.title || "",
                    date: row?.kind === "Class" ? row.date : draft.date,
                  });
                }}
              >
                <option value="">No link</option>
                {draft.entry && !group?.entries.some((x) => x.id === draft.entry) && (
                  <option value={draft.entry}>{draft.entryTitle} (previous)</option>
                )}
                {group?.entries
                  .filter(
                    (x) =>
                      x.id === draft.entry ||
                      x.kind === (draft.kind === "Lecture" ? "Class" : "Assignment")
                  )
                  .map((x) => (
                    <option key={x.id} value={x.id}>
                      {x.date ? dateLabel(x.date) : "Undated"} · {x.title}
                    </option>
                  ))}
              </select>
            </label>
          </div>
          <label className="block">
            Title
            <input
              required
              maxLength={180}
              className={input}
              value={draft.title}
              placeholder="What did you cover?"
              onChange={(e) => field({ title: e.target.value })}
            />
          </label>
          <div className="flex items-center justify-between gap-2">
            <label htmlFor="note-body">Notes</label>
            <button
              type="button"
              disabled={saving}
              className={btn}
              onClick={() =>
                field({ body: (draft.body ? draft.body + "\n\n" : "") + reviewPrompts[draft.kind] })
              }
            >
              Insert {draft.kind.toLowerCase()} prompts
            </button>
          </div>
          <textarea
            className={input}
            rows={9}
            id="note-body"
            value={draft.body}
            placeholder="Type or paste notes here…"
            onChange={(e) => field({ body: e.target.value })}
          />
          <div className="grid gap-3 sm:grid-cols-[1fr_8rem]">
            <label>
              Handwritten pages
              <select
                className={input}
                value={draft.book}
                onChange={(e) => field({ book: e.target.value, slot: null, page: 1, bookName: "" })}
              >
                <option value="">None</option>
                <option value="new">
                  Create a writable {draft.kind === "Assignment" ? "assignment" : "Cornell"}{" "}
                  notebook
                </option>
                {draft.book && draft.book !== "new" && !books.some((x) => x.id === draft.book) && (
                  <option value={draft.book}>Unavailable notebook</option>
                )}
                {books.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </label>
            {draft.book && draft.book !== "new" && (
              <label>
                Page
                <input
                  className={input}
                  type="number"
                  min="1"
                  required
                  value={draft.page}
                  onChange={(e) => field({ page: Number(e.target.value) || "", slot: null })}
                />
              </label>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <button className={btn + " bg-violet-200"} disabled={saving || !group}>
              Save note
            </button>
            {draft.modified && (
              <button
                className={btn}
                type="button"
                disabled={saving}
                onClick={() => field({ id: uid(), modified: 0, title: draft.title + " (copy)" })}
              >
                Make a copy
              </button>
            )}
            <button className={btn} disabled={saving} type="button" onClick={close}>
              Discard draft
            </button>
            <small>Drafts stay on this device. Saved notes sync to your account.</small>
          </div>
        </form>
      ) : (
        <>
          <label className="flex gap-2 items-center">
            <Search size={20} />
            <input
              className={input}
              type="search"
              placeholder="Search courses, titles and notes"
              aria-label="Search course notes"
              value={q}
              onChange={(e) => search(e.target.value)}
            />
          </label>
          {former.length > 0 && !q.trim() && (
            <div className="space-y-2">
              <button
                className={btn}
                onClick={() => setIncludeFormer(!includeFormer)}
                aria-expanded={includeFormer}
              >
                {includeFormer ? "Hide" : "Show"} unlinked work and former courses ({former.length})
              </button>
              {includeFormer && (
                <p className="text-sm text-[#665977]">
                  These notes or assignments have no matching course in Academics. An imported
                  assignment can keep its Notion label after you remove a course. Edit a note
                  to move it into a current folder.
                </p>
              )}
            </div>
          )}
          {!shown.length && (
            <p>
              {q
                ? "No matching notes."
                : "Add a course or import a semester in the year planner to start your first notebook."}
            </p>
          )}
          {shown.map((g) => (
            <section
              key={g.id}
              className="rounded-3xl bg-[#fffdf9] border border-[#e7ddef] p-4 md:p-5 space-y-3"
            >
              <div className="flex flex-wrap items-center gap-2">
                <div className="mr-auto min-w-0">
                  <h3 className="font-bold text-lg break-words">{g.name}</h3>
                  <p className="text-xs text-[#665977]">
                    {g.term || (g.unlinked ? "Unlinked work" : g.archived ? "Former course" : "Course folder")} · {g.notes.length}{" "}
                    {g.notes.length === 1 ? "note" : "notes"}
                  </p>
                </div>
                {["Lecture", "Assignment"].map((t) => (
                  <button className={btn} key={t} onClick={() => begin(g, t)}>
                    <Plus size={15} />
                    {t} note
                  </button>
                ))}
                {!!g.notes.length && (
                  <button className={btn} onClick={() => download(g)}>
                    <FileDown size={15} />
                    Export text
                  </button>
                )}
              </div>
              {g.notes.map((n) => {
                const entry = g.entries.find((x) => x.id === n.entry);
                return (
                  <article key={n.id} className="border-t border-[#e7ddef] pt-3 space-y-2">
                    <div className="flex flex-wrap gap-2 items-center">
                      <span className="rounded-full px-2.5 py-1 bg-[#f2eafa] text-xs font-medium">
                        {n.kind}
                      </span>
                      <b className="min-w-0 break-words">{n.title}</b>
                      <small>{dateLabel(n.date)}</small>
                    </div>
                    {entry?.date ? (
                      <a
                        href={"/year?section=Calendar&mode=Week&date=" + entry.date}
                        className="inline-flex gap-2 items-center text-sm text-purple-800 underline"
                      >
                        <CalendarDays size={15} />
                        {entry.title} · {dateLabel(entry.date)}
                        {entry.done ? " · Done" : ""}
                      </a>
                    ) : n.entryTitle ? (
                      <p className="text-sm">{n.entryTitle}</p>
                    ) : null}
                    {n.body && (
                      <p className="whitespace-pre-wrap break-words max-h-64 overflow-auto text-sm leading-6">
                        {n.body}
                      </p>
                    )}
                    <div className="flex gap-2 flex-wrap">
                      {n.book && (
                        <button className={btn} onClick={() => open(n)}>
                          <BookOpen size={15} />
                          Open handwriting
                        </button>
                      )}
                      <button className={btn} onClick={() => edit(n)}>
                        Edit
                      </button>
                      <button
                        className="text-sm text-red-800 p-2"
                        onClick={() => {
                          if (confirm("Delete this note? Any attached notebook is kept."))
                            setValue(latest().filter((x) => x.id !== n.id));
                        }}
                      >
                        Delete
                      </button>
                    </div>
                  </article>
                );
              })}
            </section>
          ))}
        </>
      )}
    </div>
  );
}
