"use client";

import Shopping from "./Shopping";
import { useEffect, useRef, useState } from "react";
import { CanvaControls, editedAt, FlyerLink, useCanva } from "./CanvaFlyers";
import { designId, withFlyer } from "@/lib/year/canva";
import Image from "next/image";
import {
  isCanvaFlyer,
  newDates,
  planTitle,
  proposalNote,
} from "@/lib/year/raPlans";
import { useScheduleRefresh } from "@/lib/useScheduleRefresh";
import {
  accountGallery,
  appendDesigns,
  previewFile,
  removeGallery,
  saveGallery,
} from "@/lib/year/gallerySync";
import { galleryFile } from "@/lib/year/raGallery";
import { fmt, hm, uid } from "@/lib/year/planner";

function GalleryInput({ children, disabled, onFile }) {
  return (
    <label>
      {children}
      <input
        type="file"
        accept=".json,application/json"
        disabled={disabled}
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = "";
          if (file) onFile(file);
        }}
      />
    </label>
  );
}

function downloadBackup(file) {
  const url = URL.createObjectURL(file);
  const link = document.createElement("a");
  link.href = url;
  link.download = "Leadora-RA-backup.json";
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}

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

function PlanCard({ plan, data, items, locked, today, save, edit, canva, link }) {
  const [failed, setFailed] = useState(null);
  const id = designId(plan.flyer);
  const thumbnail = id && Object.hasOwn(canva.images || {}, id) && canva.images[id];
  const live = thumbnail && canva.images !== failed ? thumbnail : null;
  const info = id && Object.hasOwn(canva.details || {}, id) && canva.details[id];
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
        {plan.type === "Program" && (
          <small className="canvaSource">
            {live ? "Canva preview · " + (info?.title || plan.title) + editedAt(info?.updated)
              : canva.status !== "connected" ? "Saved gallery preview"
              : !id ? (plan.flyer ? "Short link" : "Not linked") + " · Open this program and choose from Canva"
              : info?.issue || "Image failed to load. Check your Canva link."}
          </small>
        )}
        {(live || plan.image) && (
          <Image
            key={live ? id + ":" + info?.updated : "import"}
            unoptimized
            width={plan.type === "Board" ? 1450 : 393}
            height={plan.type === "Board" ? 720 : 509}
            src={live || "data:image/jpeg;base64," + plan.image}
            referrerPolicy="no-referrer"
            onError={live ? () => setFailed(canva.images) : undefined}
            alt={plan.title + (plan.type === "Board" ? " board and door" : " flyer")}
          />
        )}
      </summary>
      <Flyer url={plan.flyer} title={plan.title} />
      {link && plan.type === "Program" && <FlyerLink {...{ plan, locked, link, canva }} />}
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
  const [account, setAccount] = useState(null);
  const [local, setLocal] = useState(null);
  const [pending, setPending] = useState(null);
  const [progress, setProgress] = useState("");
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [syncError, setSyncError] = useState("");
  const panel = useRef(null);
  const request = useRef(0);
  const preview = pending || account?.gallery || local;
  const [open, setOpen] = useState(false);
  const active = open && !pending && account?.gallery;
  const hasPrograms = active && active.plans.some((p) => p.type === "Program");
  const canva = useCanva(owner, hasPrograms && active);
  const locked = !!progress || busy || canva.working;

  useEffect(() => {
    const url = new URL(window.location.href);
    if (!url.searchParams.has("canva")) return;
    if (url.searchParams.get("canva") !== "connected") {
      setError("Canva was not connected. Try again with the account that owns your flyers.");
    }
    url.searchParams.delete("canva");
    window.history.replaceState(window.history.state, "", url);
    panel.current.open = true;
    panel.current.scrollIntoView({ block: "start" });
  }, []);
  const saved = data.notes.filter((n) => /^RA (Program|Board) · /.test(n.title));

  async function refresh() {
    if (!owner || progress || !panel.current?.open) return;
    const token = ++request.current;
    if (!account) setProgress("Opening gallery…");
    try {
      const result = await accountGallery(owner, account?.revision);
      if (token !== request.current) return;
      if (result) {
        setAccount(result);
        setNotice("");
      }
      setSyncError("");
    } catch (e) {
      if (token === request.current) setSyncError(e.message);
    } finally {
      if (token === request.current) setProgress("");
    }
  }

  useScheduleRefresh(refresh);

  async function openPanel(event) {
    if (event.target !== panel.current) return;
    setOpen(panel.current.open);
    if (!panel.current.open || !owner) return;
    void refresh();
    if (local) return;
    try {
      const file = await galleryFile(owner, "read");
      if (file) setLocal(await previewFile(file));
    } catch {
      // A disabled IndexedDB must not prevent access to the account gallery.
    }
  }

  async function upload(file, replace = false) {
    if (locked) return;
    ++request.current;
    setProgress("Checking file…");
    setError("");
    setNotice("");
    try {
      const incoming = await previewFile(file);
      if (!account || syncError) {
        setPending(incoming);
        setError("Preview only. Reload the account gallery before saving this file.");
        return;
      }
      const current = account.gallery;
      let next = incoming;
      let message = "";
      if (current && !replace) {
        next = await appendDesigns(current, incoming);
        const count = next.plans.length - current.plans.length;
        const skipped = incoming.plans.length - count;
        if (!count) {
          setPending(null);
          setNotice("All designs already in your gallery. Saved versions kept.");
          return;
        }
        message = "Added " + count + (skipped ? " · Skipped " + skipped + " already listed" : "");
      } else if (current) {
        if (!window.confirm(
          "Replace all " + current.plans.length + " designs on every device with " + file.name +
          "? Designs and Canva links missing from this file will be lost. Notes and calendar dates stay as they are."
        )) return;
        message = "Gallery replaced";
      }
      // Retry only the source file against the latest account revision.
      setPending(incoming);
      setProgress("Saving to your account…");
      const revision = await saveGallery(owner, account.revision, next.file);
      setAccount({ revision, gallery: next });
      setNotice(message);
      setPending(null);
    } catch (e) {
      setError(e.message);
    } finally {
      setProgress("");
    }
  }

  async function link(plan, url) {
    if (locked || !active || syncError) return false;
    ++request.current;
    setError("");
    setProgress("Saving flyer link…");
    try {
      const file = await withFlyer(active.file, active.plans.indexOf(plan), url);
      const next = await previewFile(file);
      const revision = await saveGallery(owner, account.revision, file);
      setAccount({ revision, gallery: { ...next, id: active.id } });
      return true;
    } catch (e) {
      setError(e.message);
      return false;
    } finally {
      setProgress("");
    }
  }

  async function remove() {
    if (
      locked ||
      !window.confirm(
        "Remove the account gallery from all devices? Saved notes, calendar dates, Canva designs and separate browser copies will stay as they are."
      )
    )
      return;
    ++request.current;
    setProgress("Removing gallery…");
    setNotice("");
    setError("");
    try {
      const revision = await removeGallery(owner, account.revision);
      setAccount({ revision, gallery: null });
    } catch (e) {
      setError(e.message);
    } finally {
      setProgress("");
    }
  }

  async function storeLocal(keep) {
    setProgress("Updating this device…");
    setError("");
    try {
      await galleryFile(owner, keep ? "keep" : "forget", preview?.file);
      setLocal(keep ? preview : null);
    } catch {
      setError("Could not update the copy in this browser.");
    } finally {
      setProgress("");
    }
  }

  return (
    <details className="raPlans" ref={panel} onToggle={openPanel}>
      <summary>Boards &amp; programs · {saved.length} saved proposals</summary>
      {owner && <Shopping key={owner} owner={owner} gallery={account?.gallery?.file} />}
      <p>
        {account?.gallery
          ? "Add new designs across your devices. Matching titles of the same type keep their saved pictures, details and Canva links."
          : "Upload a JSON file to save the gallery and its pictures to your account across devices."}{" "}
        Notes and calendar dates are added only when you choose them.
      </p>
      <GalleryInput disabled={locked || !owner} onFile={upload}>
        {account?.gallery ? "Add designs from JSON" : "Upload gallery"}
      </GalleryInput>
      <div role="status">
        {progress ||
          (preview && (
            <p>
              {pending
                ? "Unsaved preview"
                : account?.gallery
                  ? "Saved to your account"
                  : "On this device only"}
              {" · "}
              {preview.file.name} · {preview.plans.length} designs
              {notice && !pending && " · " + notice}
            </p>
          ))}
      </div>
      {(error || syncError) && (
        <div role="alert">
          <p>{[syncError, error].filter(Boolean).join(" ")}</p>
          <button
            className="soft"
            disabled={locked}
            onClick={() => {
              setError("");
              refresh();
            }}
          >
            Reload account gallery
          </button>
        </div>
      )}
      {pending && (
        <div className="actions">
          <button
            className="primary"
            disabled={locked || !account || !!syncError}
            onClick={() => upload(pending.file)}
          >
            {account?.gallery ? "Add new designs to account" : "Save preview to account"}
          </button>
          <button
            className="textBtn"
            disabled={locked}
            onClick={() => {
              setPending(null);
              setError("");
            }}
          >
            Discard preview
          </button>
        </div>
      )}
      {local && !pending && !account?.gallery && (
        <button
          className="primary"
          disabled={locked || !account || !!syncError}
          onClick={() => upload(local.file)}
        >
          Save this gallery to account
        </button>
      )}
      {(preview || local) && (
        <details>
          <summary>Manage gallery</summary>
          {account?.gallery && !pending && (
            <>
              <button className="soft" disabled={locked} onClick={() => downloadBackup(account.gallery.file)}>
                Download account backup
              </button>
              <GalleryInput disabled={locked || !!syncError} onFile={(file) => upload(file, true)}>
                Replace entire gallery on all devices
              </GalleryInput>
            </>
          )}
          {local && <p>Separate copy in this browser · {local.file.name}</p>}
          <div className="actions">
            {local && account?.gallery && !pending && (
              <button className="soft" disabled={locked} onClick={() => setPending(local)}>
                Preview device copy
              </button>
            )}
            {preview && preview !== local && (
              <button className="soft" disabled={locked} onClick={() => storeLocal(true)}>
                {local ? "Replace device copy" : "Keep a copy on this device"}
              </button>
            )}
            {local && (
              <button className="textBtn" disabled={locked} onClick={() => storeLocal(false)}>
                Forget device copy
              </button>
            )}
            {account?.gallery && !pending && (
              <button className="textBtn" disabled={locked || !!syncError} onClick={remove}>
                Remove account gallery
              </button>
            )}
          </div>
        </details>
      )}
      {hasPrograms && (
        <CanvaControls {...{ canva, locked }} />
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
                    <PlanCard key={index + plan.title} {...{ plan, data, locked, canva, ...props }}
                      link={active && !syncError ? link : null} />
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
