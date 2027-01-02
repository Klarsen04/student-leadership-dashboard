"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import { useScheduleRefresh } from "@/lib/useScheduleRefresh";
import { applyShopping, budget, readShopping, totals } from "@/lib/year/shopping";
import styles from "./shopping.module.css";

const money = (c) => (c / 100).toLocaleString("en-US", { style: "currency", currency: "USD" });
const groups = { boards: "Boards & doors", programs: "Programs" };

async function request(owner, change) {
  const response = await fetch("/api/year/shopping", {
    cache: "no-store",
    headers: { "X-Leadora-Account": owner, "Content-Type": "application/json" },
    ...(change
      ? { method: "PATCH", body: JSON.stringify(change), keepalive: change.field !== "import" }
      : {}),
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || "Shopping unavailable.");
  return result;
}

// Serialize rapid taps. Ignore older reads while edits are in flight, and
// leave the queue available for an explicit retry after a failed request.
function useShopping(owner, open) {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const sync = useRef({ pending: [], running: false, token: 0 });
  const state = sync.current;

  const refresh = useCallback(async () => {
    if (state.running || state.pending.length) return;
    const token = ++state.token;
    try {
      const fresh = await request(owner);
      if (token === state.token) {
        setData(fresh);
        setError("");
      }
    } catch {
      if (token === state.token)
        setError("Couldn’t refresh your shopping lists. Check your connection.");
    }
  }, [owner, state]);
  useEffect(() => {
    if (open) void refresh();
  }, [open, refresh]);
  useScheduleRefresh(() => {
    if (open) void refresh();
  });

  async function flush() {
    if (state.running) return;
    state.running = true;
    setSaving(true);
    setError("");
    try {
      while (state.pending.length) {
        const fresh = await request(owner, state.pending[0]);
        state.pending.shift();
        if (!state.pending.length) setData(fresh);
      }
    } catch (e) {
      setError(
        "Unsaved changes. " + e.message + " Retry or discard pending edits to load the saved copy."
      );
    } finally {
      state.running = false;
      setSaving(false);
    }
  }

  function edit(change) {
    if (change.list !== undefined) change.name = data.lists[change.list].name;
    let next;
    try {
      next = applyShopping(data, change);
    } catch (e) {
      if (change.field === "import") throw e;
      setError("Another device changed this item. Retry to see the latest values before editing.");
      return;
    }
    if (change.field === "import" && next.lists.length === data.lists.length) return 0;
    state.token++;
    state.pending.push(change);
    setData(next);
    void flush();
    return next.lists.length - data.lists.length;
  }

  useEffect(() => {
    function warn(e) {
      if (!state.pending.length) return;
      e.preventDefault();
      e.returnValue = true;
    }
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [state]);
  return {
    data,
    edit,
    saving,
    importing: state.pending.some((action) => action.field === "import"),
    error,
    retry: state.pending.length ? flush : refresh,
    discard: state.pending.length
      ? () => {
          state.pending = [];
          setData(null);
          void refresh();
        }
      : null,
  };
}

function Amount({ label, value, onCommit, quantity = false }) {
  const [draft, setDraft] = useState(null);
  const display = quantity ? String(value) : (value / 100).toFixed(2);
  return (
    <label>
      {label}
      <input
        type="number"
        min="0"
        max={quantity ? 999 : 99999.99}
        step={quantity ? 1 : 0.01}
        required
        inputMode={quantity ? "numeric" : "decimal"}
        value={draft?.text ?? display}
        onChange={(e) => setDraft({ text: e.target.value, base: draft?.base ?? value })}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            e.currentTarget.blur();
          }
          if (e.key === "Escape") setDraft(null);
        }}
        onBlur={(e) => {
          if (!draft) return;
          const input = e.currentTarget;
          if (input.validity.valid) {
            const n = Math.round(input.valueAsNumber * (quantity ? 1 : 100));
            if (n !== draft.base) onCommit(n, draft.base);
          } else input.reportValidity();
          setDraft(null);
        }}
      />
    </label>
  );
}

function Summary({ data, group, edit }) {
  const { spent, need, left } = budget(data, group);
  const chosen = data.lists.filter((l) => l.group === group && l.included);
  return (
    <div className={styles.summary}>
      <Amount
        label={groups[group] + " budget ($)"}
        value={data.limits[group]}
        onCommit={(value, previous) => edit({ field: "limit", value, previous, group })}
      />
      <div>
        <small>Spent</small>
        <b>{money(spent)}</b>
      </div>
      <div>
        <small>To buy</small>
        <b>{money(need)}</b>
      </div>
      <div className={left < 0 ? styles.over : ""}>
        <small>{left < 0 ? "Over budget" : "After shopping"}</small>
        <b>{money(Math.abs(left))}</b>
      </div>
      {chosen.length > 0 && <small>Included · {chosen.map((l) => l.name).join(", ")}</small>}
    </div>
  );
}

function ShoppingLists({ data, edit }) {
  const [index, select] = useState(0);
  const [needed, filter] = useState(false);
  const list = data.lists[index];
  const { need, spent, owned } = totals([list]);
  const others = data.lists.filter((l) => l.group === list.group && l !== list && l.included);
  const overlap = others.some(
    (l) => /^(Boards|Events) •/.test(l.name) || /^(Boards|Events) •/.test(list.name)
  );
  return (
    <>
      <div className={styles.budgets}>
        {Object.keys(groups).map((g) => (
          <Summary key={g} data={data} group={g} edit={edit} />
        ))}
      </div>
      <p>
        Include the lists you plan to use. Purchases always count toward spending. Items you already
        have cost nothing.
      </p>
      <label>
        Shopping list
        <select
          value={index}
          onChange={(e) => {
            select(Number(e.target.value));
            filter(false);
          }}
        >
          {Object.entries(groups).map(([g, title]) => (
            <optgroup label={title} key={g}>
              {data.lists.map(
                (l, i) =>
                  l.group === g && (
                    <option key={i} value={i}>
                      {l.included ? "✓ " : ""}
                      {l.name}
                    </option>
                  )
              )}
            </optgroup>
          ))}
        </select>
      </label>
      <label className={styles.check}>
        <input
          type="checkbox"
          checked={list.included}
          onChange={(e) =>
            edit({
              field: "included",
              list: index,
              value: e.target.checked,
              previous: list.included,
            })
          }
        />
        Include in {groups[list.group].toLowerCase()} budget
      </label>
      {overlap && (
        <p className={styles.over}>
          Combined and individual lists may repeat supplies. Count each purchase once.
        </p>
      )}
      <div className={styles.subtotal} aria-live="polite">
        <strong>{money(need)} to buy</strong> · {money(spent)} bought · {money(owned)} on hand
      </div>
      {(list.note || list.borrow) && (
        <details key={index}>
          <summary>Materials &amp; office supplies</summary>
          <p>{list.note}</p>
          <p>{list.borrow}</p>
        </details>
      )}
      <label className={styles.check}>
        <input type="checkbox" checked={needed} onChange={(e) => filter(e.target.checked)} />
        Only show items left to buy
      </label>
      {needed && need === 0 && <p>Nothing left on this list.</p>}
      {list.items.map((item, row) => {
        if (needed && (item.status !== "need" || !item.qty || !item.cents)) return null;
        const change = (field, value, previous = item[field]) =>
          edit({ field, list: index, row, value, previous });
        return (
          <div
            className={styles.item}
            key={index + "-" + row}
            role="group"
            aria-label={item.name}
            data-state={item.status}
          >
            <div>
              {item.url ? (
                <a href={item.url} target="_blank" rel="noopener noreferrer">
                  {item.name}&nbsp;↗
                </a>
              ) : (
                <strong>{item.name}</strong>
              )}
              <small>{[item.store, item.pack].filter(Boolean).join(" · ")}</small>
            </div>
            <div className={styles.inputs}>
              <Amount
                quantity
                label="Qty"
                value={item.qty}
                onCommit={(v, p) => change("qty", v, p)}
              />
              <Amount
                label="Price each"
                value={item.cents}
                onCommit={(v, p) => change("cents", v, p)}
              />
              <b>{money(item.qty * item.cents)}</b>
            </div>
            <div className={styles.states}>
              {[
                ["have", "Have it"],
                ["bought", "Bought"],
              ].map(([status, label]) => (
                <label key={status} className={styles.check}>
                  <input
                    type="checkbox"
                    checked={item.status === status}
                    onChange={(e) => change("status", e.target.checked ? status : "need")}
                  />
                  {label}
                </label>
              ))}
            </div>
          </div>
        );
      })}
    </>
  );
}

export default function Shopping({ owner, gallery }) {
  const [open, setOpen] = useState(false);
  const [notice, setNotice] = useState("");
  const [loading, setLoading] = useState(false);
  const { data, edit, error, retry, discard, saving, importing } = useShopping(owner, open);
  async function load(file) {
    if (!file) return;
    setLoading(true);
    try {
      if (file.size > 6 * 1024 * 1024) throw new Error();
      const count = edit({ field: "import", value: readShopping(await file.text()) });
      setNotice(
        count
          ? "Added " + count + " new lists. Matching lists keep their checkmarks and prices."
          : "All matching lists are already here."
      );
    } catch {
      setNotice(
        "Couldn’t add lists. Choose a shopping calculator HTML or gallery JSON with priced items up to 6 MiB."
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <details
      className={styles.panel}
      onToggle={(e) => {
        if (e.target === e.currentTarget) setOpen(e.currentTarget.open);
      }}
    >
      <summary>
        Shopping calculator{data?.lists.length ? " · " + data.lists.length + " lists" : ""}
      </summary>
      <div role="status">
        {saving
          ? "Saving…"
          : error || (data ? "Synced to your account" : "Opening shopping lists…")}
      </div>
      {error && (
        <div>
          <button className="soft" onClick={retry}>
            Retry
          </button>{" "}
          {discard && (
            <button
              className="soft"
              onClick={() => {
                setNotice("");
                discard();
              }}
            >
              Discard pending edits
            </button>
          )}
        </div>
      )}
      {data && (
        <fieldset disabled={loading || importing || !!error}>
          <details open={!data.lists.length || undefined}>
            <summary>Import shopping lists</summary>
            <label>
              Shopping calculator HTML or gallery JSON
              <input
                type="file"
                accept=".html,.json"
                disabled={saving}
                onChange={(e) => {
                  void load(e.target.files?.[0]);
                  e.target.value = "";
                }}
              />
            </label>
            {gallery && (
              <button className="soft" disabled={saving} onClick={() => load(gallery)}>
                Use saved gallery materials
              </button>
            )}
          </details>
          {notice && <p role="status">{notice}</p>}
          {data.lists.length > 0 && <ShoppingLists data={data} edit={edit} />}
        </fieldset>
      )}
    </details>
  );
}
