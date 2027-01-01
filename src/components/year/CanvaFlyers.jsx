"use client";

import { useEffect, useState } from "react";
import { designId } from "@/lib/year/canva";

async function request(owner, action, ids) {
  const response = await fetch("/api/year/canva", {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Leadora-Account": owner },
    cache: "no-store",
    body: JSON.stringify({ action, ids }),
  });
  if (!response.ok) throw Error();
  return response.json();
}

export function useCanva(owner, gallery) {
  const [result, setResult] = useState({});
  const [message, setMessage] = useState("");
  const [working, setWorking] = useState(false);
  const ids = [
    ...new Set((gallery?.plans || []).map((p) => designId(p.flyer)).filter(Boolean)),
  ].join(",");
  useEffect(() => {
    let active = true;
    setResult({});
    if (!owner || !gallery || working) return;
    let last = 0;
    let checking = false;
    async function check() {
      if (checking || document.hidden || navigator.onLine === false || Date.now() - last < 3000)
        return;
      checking = true;
      last = Date.now();
      try {
        const next = await request(owner, "previews", ids ? ids.split(",") : []);
        if (active) setResult(next);
      } catch {
        if (active) setResult({ status: "unavailable" });
      } finally {
        checking = false;
      }
    }
    check();
    const interval = setInterval(check, 60000);
    const events = ["focus", "pageshow", "online"];
    events.forEach((name) => window.addEventListener(name, check));
    document.addEventListener("visibilitychange", check);
    return () => {
      active = false;
      clearInterval(interval);
      events.forEach((name) => window.removeEventListener(name, check));
      document.removeEventListener("visibilitychange", check);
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
  return { ...result, message, working, change };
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
          <p>
            {linked
              ? "Linked flyers refresh when you return and every minute while this gallery is visible."
              : "Connect the Canva account that owns your flyers to refresh previews automatically."}
          </p>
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

export function FlyerLink({ plan, locked, link }) {
  const [error, setError] = useState("");
  return (
    <details>
      <summary>{plan.flyer ? "Change Canva link" : "Link Canva flyer"}</summary>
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
