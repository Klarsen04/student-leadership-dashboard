"use client";

import { useState } from "react";
import Image from "next/image";
import {
  isCanvaFlyer,
  newDates,
  planLimit,
  planTitle,
  proposalNote,
  readPlans,
} from "@/lib/year/raPlans";
import { galleryFile } from "@/lib/year/raGallery";
import { fmt, hm, uid } from "@/lib/year/planner";

function Flyer({ url, title }) {
  return isCanvaFlyer(url) ? (
    <a
      className="textBtn"
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={"Open flyer in Canva for " + title}
    >
      Open flyer in Canva ↗
    </a>
  ) : null;
}

function PlanCard({ plan, data, items, locked, today, save, edit }) {
  const title = planTitle(plan);
  const note = data.notes.find((n) => n.title === title);
  const matching = (item) => data.items.filter((row) =>
    row.kind === item.kind && row.tag === item.tag &&
    row.title.trim().toLowerCase() === item.title.trim().toLowerCase());
  const savedRows = plan.items.flatMap((item) => {
    const rows = matching(item);
    const exact = rows.filter((row) => row.date === item.date);
    return exact.length === 1 ? exact : rows.length === 1 ? rows : [];
  });
  const savedIds = new Set(savedRows.map((row) => row.id));
  const dates = newDates(plan.items.filter((item) => !matching(item).length), items);
  async function removeDates(ids) {
    if (locked || !window.confirm("Remove selected entries from your calendar? Your proposal will be kept.")) return;
    await save({ items: data.items.filter((row) => !ids.has(row.id)) }, "Calendar entries removed");
  }
  const program = plan.items.find((item) => item.tag === "Program");
  const matches =
    program && plan.flyer
      ? data.items.filter(
          (item) =>
            item.kind === "RA duty" &&
            item.tag === "Program" &&
            
            item.title.trim().toLowerCase() === program.title.toLowerCase(),
        )
      : [];
  const existing = matches.length === 1 ? matches[0] : null;

  function attach(collection, record) {
    const updated = data[collection].map((row) =>
      row.id === record.id ? { ...row, flyer: plan.flyer } : row,
    );
    return save({ [collection]: updated }, "Flyer attached");
  }

  async function addDates(event) {
    event.preventDefault();
    if (locked) return;
    const form = event.currentTarget;
    const selected = new FormData(form);
    const additions = dates
      .filter((item) => selected.has(item.date + item.title))
      .map((item) => ({ ...item, id: uid(), done: false }));
    if (!additions.length) {
      form.querySelector("input")?.focus();
      return;
    }
    if (await save({ items: [...additions, ...data.items] }, "Selected dates added")) form.reset();
  }

  return (
    <details className="raPlanCard">
      <summary>
        <span>
          {plan.alternate && "Option · "}
          {plan.type} · {plan.title}
        </span>
        {program && (
          <small>
            {fmt(program.date)} · {hm(program.time)} – {hm(program.end)}
          </small>
        )}
        {plan.image && (
          <Image
            unoptimized
            width={plan.type === "Board" ? 1450 : 393}
            height={plan.type === "Board" ? 720 : 509}
            src={"data:image/jpeg;base64," + plan.image}
            alt={plan.title + (plan.type === "Board" ? " board and door" : " flyer")}
          />
        )}
      </summary>
      <Flyer url={plan.flyer} title={plan.title} />
      <p style={{ whiteSpace: "pre-line" }}>{plan.detail}</p>
      <div className="actions">
        {note ? (
          <>
            <button className="soft" onClick={() => edit("Note", note)}>
              Open saved note
            </button>
            {plan.flyer && !note.flyer && (
              <button className="soft" disabled={locked} onClick={() => attach("notes", note)}>
                Attach flyer to saved note
              </button>
            )}
          </>
        ) : (
          <button
            className="primary"
            disabled={locked}
            onClick={() =>
              save(
                {
                  notes: [proposalNote(plan, uid(), today), ...data.notes],
                },
                "Proposal saved in Notes",
              )
            }
          >
            Save proposal to Notes
          </button>
        )}
        {existing && !existing.flyer && (
          <button className="soft" disabled={locked} onClick={() => attach("items", existing)}>
            Attach flyer to existing event
          </button>
        )}
      </div>
      {plan.items.length > 0 && (
        <form onSubmit={addDates}>
          <fieldset disabled={locked}>
            <legend>Optional calendar entries · local time</legend>
            {savedIds.size > 0 && (
              <div>
                <p>Added to your calendar</p>
                {data.items.filter((row) => savedIds.has(row.id)).map((row) => (
                  <div className="row wrap" key={row.id}>
                    <span>{fmt(row.date, { dateStyle: "medium" })} · {row.title}
                      {row.time && " · " + hm(row.time) + " – " + hm(row.end)}</span>
                    <button type="button" className="soft" onClick={() => edit(row.kind, row)}>Edit</button>
                    <button type="button" className="textBtn" onClick={() => removeDates(new Set([row.id]))}>Remove</button>
                  </div>
                ))}
                <button type="button" className="soft" onClick={() => removeDates(savedIds)}>Remove all dates</button>
              </div>
            )}
            {plan.items.some((item) => matching(item).length > 1) && (
              <p>Multiple matching entries exist. Manage ambiguous matches in your calendar.</p>
            )}
            {dates.map((item) => (
              <label key={item.date + item.title}>
                <input type="checkbox" name={item.date + item.title} />
                <span>
                  {fmt(item.date, { dateStyle: "medium" })} ·{" "}
                  {item.time ? "Program " + hm(item.time) + " to " + hm(item.end) : item.title}
                </span>
              </label>
            ))}
            {dates.length > 0 && <button className="soft">Add checked dates</button>}
          </fieldset>
        </form>
      )}
    </details>
  );
}

export default function RAPlans({ owner, data, busy, ...props }) {
  const [preview, setPreview] = useState(null);
  const [kept, setKept] = useState(null);
  const [started, setStarted] = useState(false);
  const [reading, setReading] = useState(false);
  const [error, setError] = useState("");
  const locked = reading || busy;
  const saved = data.notes.filter((n) => /^RA (Program|Board) · /.test(n.title));

  async function openFile(file) {
    if (file.size > planLimit) throw new Error("Choose a plan file under 6 MB.");
    setPreview({ id: uid(), file, plans: readPlans(await file.text()) });
  }

  async function load(action, file) {
    setReading(true);
    setError("");
    try {
      if (action === "preview") {
        setPreview(null);
        await openFile(file);
      } else if (action === "read") {
        const previous = await galleryFile(owner, "read");
        if (previous) {
          setKept(previous);
          await openFile(previous);
        }
      } else {
        await galleryFile(owner, action, file);
        setKept(action === "forget" ? null : file);
      }
    } catch (e) {
      setError(
        action === "preview"
          ? e.message
          : "Device storage unavailable. You can still preview a file.",
      );
    } finally {
      setReading(false);
    }
  }

  return (
    <details
      className="raPlans"
      onToggle={(e) => {
        if (e.target === e.currentTarget && e.currentTarget.open && !started && owner) {
          setStarted(true);
          load("read");
        }
      }}
    >
      <summary>Boards &amp; programs · {saved.length} saved</summary>
      <p>
        Open a Leadora RA plans file to browse. Expand a design to see its proposal. Save proposals
        or check program dates to keep their Canva links in your planner.
      </p>
      <label>
        Choose a plan file
        <input
          type="file"
          accept=".json,application/json"
          disabled={locked}
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (file) load("preview", file);
          }}
        />
      </label>
      {error && <p role="alert">{error}</p>}
      <div role="status">
        {reading ? (
          "Loading gallery…"
        ) : (
          <>
            {preview && (
              <p>
                {preview.file.name} · {preview.plans.length} designs
              </p>
            )}
            {kept && <p>Kept on this device · {kept.name}</p>}
          </>
        )}
      </div>
      {(preview || kept) && (
        <>
          <p>
            Pictures stay on this device. On a trusted device, keep one file here for next time.
          </p>
          <div className="actions">
            {owner && preview && preview.file !== kept && (
              <button className="soft" disabled={locked} onClick={() => load("keep", preview.file)}>
                {kept ? "Replace kept gallery" : "Keep gallery on this device"}
              </button>
            )}
            {kept && preview?.file !== kept && (
              <button className="soft" disabled={locked} onClick={() => load("preview", kept)}>
                Reopen kept gallery
              </button>
            )}
            {kept && (
              <button className="textBtn" disabled={locked} onClick={() => load("forget")}>
                Forget kept file
              </button>
            )}
            {preview && (
              <button className="textBtn" disabled={locked} onClick={() => setPreview(null)}>
                Close preview
              </button>
            )}
          </div>
        </>
      )}
      {preview &&
        ["Program", "Board"].map((type) => {
          const group = preview.plans.filter((plan) => plan.type === type);
          return (
            group.length > 0 && (
              <section className="raGallery" key={preview.id + type}>
                <h3>
                  {type === "Program" ? "Programs" : "Boards & doors"} · {group.length}
                </h3>
                <div className="raPlanGrid">
                  {group.map((plan, index) => (
                    <PlanCard key={index + plan.title} {...{ plan, data, locked, ...props }} />
                  ))}
                </div>
              </section>
            )
          );
        })}
      {saved.length > 0 && (
        <details>
          <summary>Saved proposals</summary>
          {saved.map((note) => (
            <div className="row wrap" key={note.id}>
              <button className="textBtn" onClick={() => props.edit("Note", note)}>
                {note.title}
              </button>
              <Flyer url={note.flyer} title={note.title} />
            </div>
          ))}
        </details>
      )}
    </details>
  );
}
