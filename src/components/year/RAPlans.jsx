"use client";

import { useState } from "react";
import Image from "next/image";
import { newDates, planLimit, planTitle, readPlans } from "@/lib/year/raPlans";
import { fmt, hm, uid } from "@/lib/year/planner";

export default function RAPlans({ data, items, busy, today, save, edit }) {
  const [plans, setPlans] = useState([]);
  const [reading, setReading] = useState(false);
  const [error, setError] = useState("");
  const locked = reading || busy;
  const saved = data.notes.filter((n) => /^RA (Program|Board) · /.test(n.title));

  async function choose(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = "";
    setReading(true);
    setError("");
    setPlans([]);
    try {
      if (file.size > planLimit) throw new Error("Choose a plan file under 6 MB.");
      setPlans(readPlans(await file.text()));
    } catch (e) {
      setError(e.message || "Could not read this file.");
    } finally {
      setReading(false);
    }
  }

  return (
    <details className="raPlans">
      <summary>Boards &amp; programs · {saved.length} saved</summary>
      <p>
        Preview a Leadora RA plans JSON file here. Pictures stay on this device.
        Save a proposal to Notes or add dates separately. Check your schedule first.
      </p>
      <label>
        Choose a plan file
        <input type="file" accept=".json,application/json" disabled={locked} onChange={choose} />
      </label>
      {error && <p role="alert">{error}</p>}
      <div role="status">
        {reading ? "Reading file…" : plans.length > 0 && plans.length + " plans to review"}
      </div>
      {plans.length > 0 && (
        <button className="soft" disabled={locked} onClick={() => setPlans([])}>
          Close preview
        </button>
      )}
      {plans.map((plan, index) => {
        const title = planTitle(plan);
        const note = saved.find((n) => n.title === title);
        const dates = newDates(plan.items, items);
        return (
          <details key={index}>
            <summary>{plan.alternate && "Option · "}{plan.type} · {plan.title}</summary>
            {plan.image && (
              <Image
                unoptimized
                width={800}
                height={560}
                src={"data:image/jpeg;base64," + plan.image}
                alt={plan.title + " layout"}
              />
            )}
            <p style={{ whiteSpace: "pre-line" }}>{plan.detail}</p>
            {note ? (
              <button className="soft" onClick={() => edit("Note", note)}>Open saved note</button>
            ) : (
              <button
                className="primary"
                disabled={locked}
                onClick={() => save({
                  notes: [{ title, detail: plan.detail, id: uid(), date: today }, ...data.notes],
                }, "Proposal saved in Notes")}
              >
                Save proposal to Notes
              </button>
            )}
            {plan.items.length > 0 && (
              <form
                onSubmit={async (event) => {
                  event.preventDefault();
                  const form = event.currentTarget;
                  const selected = new FormData(form);
                  const additions = dates
                    .filter((item) => selected.has(item.date + item.title))
                    .map((item) => ({ ...item, id: uid(), done: false }));
                  if (locked) return;
                  if (!additions.length) {
                    form.querySelector("input")?.focus();
                    return;
                  }
                  if (await save({ items: [...additions, ...data.items] }, "Selected dates added")) {
                    form.reset();
                  }
                }}
              >
                <fieldset disabled={locked}>
                  <legend>Optional calendar entries · local time</legend>
                  {plan.items.length > dates.length && <p>Matching dates already in your planner are skipped.</p>}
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
      })}
      {saved.length > 0 && (
        <details>
          <summary>Saved proposals</summary>
          {saved.map((note) => (
            <button className="textBtn" key={note.id} onClick={() => edit("Note", note)}>
              {note.title}
            </button>
          ))}
        </details>
      )}
    </details>
  );
}
