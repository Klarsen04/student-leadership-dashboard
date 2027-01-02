"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { designId } from "@/lib/year/canva";

async function request(owner, action, params = {}) {
  const response = await fetch("/api/year/canva", {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Leadora-Account": owner },
    cache: "no-store",
    body: JSON.stringify({ action, ...params }),
  });
  if (!response.ok) throw Error();
  return response.json();
}

export function useCanva(owner, gallery) {
  const [result, setResult] = useState({});
  const [message, setMessage] = useState("");
  const [working, setWorking] = useState(false);
  const refresh = useRef(null);
  const [checkingNow, setCheckingNow] = useState(false);
  const programs = gallery ? gallery.plans.filter((p) => p.type === "Program") : [];
  const ids = [
    ...new Set((gallery?.plans || []).map((p) => designId(p.flyer)).filter(Boolean)),
  ].join(",");
  useEffect(() => {
    let active = true;
    setCheckingNow(false);
    setResult({});
    if (!owner || !gallery || working) return;
    let last = 0;
    let checking = false;
    let queued;
    async function check(manual = false) {
      if (document.hidden || navigator.onLine === false) return;
      clearTimeout(queued);
      const wait = manual ? 0 : 3000 - (Date.now() - last);
      if (checking || wait > 0) {
        queued = setTimeout(() => check(manual), Math.max(300, wait));
        return;
      }
      setCheckingNow(true);
      checking = true;
      last = Date.now();
      try {
        const next = await request(owner, "previews", { ids: ids ? ids.split(",") : [] });
        if (active) setResult({ ...next, checked: Date.now() });
      } catch {
        if (active) setResult({ status: "unavailable" });
      } finally {
        checking = false;
        if (active) setCheckingNow(false);
      }
    }
    refresh.current = () => check(true);
    const resume = () => check();
    check();
    const interval = setInterval(check, 60000);
    const events = ["focus", "pageshow", "online"];
    events.forEach((name) => window.addEventListener(name, resume));
    document.addEventListener("visibilitychange", resume);
    return () => {
      active = false;
      refresh.current = null;
      clearTimeout(queued);
      clearInterval(interval);
      events.forEach((name) => window.removeEventListener(name, resume));
      document.removeEventListener("visibilitychange", resume);
    };
  }, [owner, gallery, ids, working]);

  async function change(action) {
    if (
      action === "disconnect" &&
      !window.confirm(
        "Disconnect Canva across your devices? Your saved gallery and links will stay."
      )
    )
      return;
    setMessage("");
    setWorking(true);
    try {
      const next = await request(owner, action);
      if (action === "connect") {
        if (!next.url) throw Error();
        window.location.assign(next.url);
        return;
      }
      if (!next.revoked)
        setMessage(
          "Disconnected in Leadora. Check your connected apps in Canva to finish revoking access."
        );
    } catch {
      setMessage("Could not change the Canva connection. Try again.");
    }
    setWorking(false);
  }
  return {
    ...result,
    message,
    working,
    change,
    checkingNow,
    refresh: () => refresh.current?.(),
    recent: (query) => request(owner, "recent", { query }),
    total: programs.length,
    linkedCount: programs.filter((plan) => designId(plan.flyer)).length,
  };
}

export function CanvaControls({ canva, locked }) {
  const { status, change, message, working } = canva;
  const linked = status === "connected";
  return (
    <div>
      <strong>Canva previews</strong>
      {status === "unconfigured" ? (
        <p>
          Showing saved images. Automatic previews need a one-time Canva setup on the server.{" "}
          <a
            className="textBtn"
            target="_blank"
            rel="noopener noreferrer"
            href="https://github.com/Klarsen04/student-leadership-dashboard/blob/main/docs/ra-plans.md#automatic-canva-previews"
          >
            Setup guide ↗
          </a>
        </p>
      ) : status === "unavailable" ? (
        <p>Canva is unavailable. Showing saved images and retrying automatically.</p>
      ) : status ? (
        <>
          {linked ? (
            <>
              <p role="status">
                {canva.linkedCount} of {canva.total} flyers linked · Checked{" "}
                {new Date(canva.checked).toLocaleTimeString()}
              </p>
              {canva.linkedCount < canva.total && (
                <p>
                  Open a program marked “Not linked” or “Short link” and select Choose from Canva.
                </p>
              )}
              {canva.linkedCount > 0 && (
                <>
                  <p>
                    Linked flyers refresh when you return and every minute while the gallery is
                    open.
                  </p>
                  <button
                    className="soft"
                    disabled={locked || canva.checkingNow}
                    onClick={canva.refresh}
                  >
                    {canva.checkingNow ? "Checking Canva…" : "Refresh previews"}
                  </button>
                </>
              )}
            </>
          ) : (
            <p>
              Connect the Canva account that owns your flyers to refresh previews automatically.
            </p>
          )}
          {!linked && (
            <button className="soft" disabled={locked} onClick={() => change("connect")}>
              {status === "reconnect" ? "Reconnect Canva" : "Connect Canva"}
            </button>
          )}
          {(linked || status === "reconnect") && (
            <button className="textBtn" disabled={locked} onClick={() => change("disconnect")}>
              Disconnect Canva
            </button>
          )}
        </>
      ) : (
        <p>{working ? "Updating Canva connection…" : "Checking Canva…"}</p>
      )}
      {message && <p role="alert">{message}</p>}
    </div>
  );
}

export function editedAt(updated) {
  return updated
    ? " · Edited " +
        new Date(updated * 1000).toLocaleString(undefined, {
          dateStyle: "medium",
          timeStyle: "short",
        })
    : "";
}

function DesignPicker({ plan, locked, link, recent }) {
  const [items, setItems] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  async function search(query) {
    setLoading(true);
    setError("");
    try {
      const result = await recent(query);
      if (!result.items) throw Error();
      setItems(result.items);
    } catch {
      setError(
        "Couldn’t load designs. Check your Canva connection or paste the editor address below."
      );
    } finally {
      setLoading(false);
    }
  }
  return (
    <div>
      <button
        type="button"
        className="soft"
        disabled={locked || loading}
        onClick={() => search("")}
      >
        {loading ? "Loading designs…" : "Choose from Canva"}
      </button>
      {error && <p role="alert">{error}</p>}
      {items && (
        <>
          <form
            onSubmit={(event) => {
              event.preventDefault();
              search(event.currentTarget.elements.query.value.trim());
            }}
          >
            <label>
              Search your designs
              <input type="search" name="query" maxLength={255} style={{ width: "100%" }} />
            </label>
            <button type="submit" className="soft" disabled={locked || loading}>
              Search Canva
            </button>
          </form>
          <p>
            {items.length
              ? "Most recently edited first. Choose the exact copy you edited."
              : "No designs found. Try another title or check the connected account."}
          </p>
          <div className="canvaChoices">
            {items.map((item) => (
              <button
                key={item.id}
                type="button"
                className="soft"
                disabled={locked || loading}
                onClick={async (event) => {
                  const box = event.currentTarget.closest("details");
                  if (
                    !window.confirm(
                      "Use “" + item.title + "” for " + plan.title + " on all devices?"
                    )
                  )
                    return;
                  if (await link(plan, item.link)) {
                    setItems(null);
                    box.open = false;
                  }
                }}
              >
                {item.image && (
                  <Image
                    unoptimized
                    width={72}
                    height={88}
                    referrerPolicy="no-referrer"
                    src={item.image}
                    alt=""
                  />
                )}
                <span>
                  {item.title}
                  {editedAt(item.updated)}
                  {item.id === designId(plan.flyer) && " · Currently linked"}
                </span>
              </button>
            ))}
          </div>
          <button type="button" className="textBtn" onClick={() => setItems(null)}>
            Close designs
          </button>
        </>
      )}
    </div>
  );
}

export function FlyerLink({ plan, locked, link, canva }) {
  const [error, setError] = useState("");
  return (
    <details open={canva.status === "connected" && !designId(plan.flyer)}>
      <summary>{plan.flyer ? "Change Canva link" : "Link Canva flyer"}</summary>
      {canva.status === "connected" && (
        <DesignPicker {...{ plan, locked, link, recent: canva.recent }} />
      )}
      <form
        onSubmit={async (event) => {
          event.preventDefault();
          const form = event.currentTarget;
          const url = form.elements.flyer.value.trim();
          if (!designId(url)) {
            setError(
              "Open the flyer in Canva and paste the full /design/ address from the address bar."
            );
            return;
          }
          setError("");
          if (await link(plan, url)) form.closest("details").open = false;
        }}
      >
        <label>
          Canva editor address
          <input
            key={plan.flyer}
            name="flyer"
            type="url"
            required
            maxLength={1000}
            disabled={locked}
            defaultValue={plan.flyer || ""}
            placeholder="https://www.canva.com/design/…"
            style={{ width: "100%", minWidth: 0 }}
          />
        </label>
        <p>
          This changes the gallery link on all devices. Existing notes and events stay the same.
        </p>
        {error && <p role="alert">{error}</p>}
        <button className="soft" disabled={locked}>
          Save link
        </button>
        {plan.flyer && (
          <button
            className="textBtn"
            disabled={locked}
            type="button"
            onClick={() => {
              if (window.confirm("Remove this gallery link and show the saved image?")) {
                setError("");
                link(plan, "");
              }
            }}
          >
            Remove link
          </button>
        )}
      </form>
    </details>
  );
}
