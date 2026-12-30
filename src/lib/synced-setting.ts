"use client";

import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { scheduleChanged, useScheduleRefresh } from "./useScheduleRefresh";
import { docValue, type SyncDoc } from "./sync";

export interface SettingSpec<T> {
  key: string;
  fallback: T;
  revive?: (raw: unknown) => T | null;
}
interface Entry<T> {
  spec: SettingSpec<T>;
  owner: string;
  value: T;
  revision: number;
  hydrated: boolean;
  dirty: boolean;
  writing: boolean;
  conflict: boolean;
  listeners: Set<() => void>;
}

let owner = "";
const entries = new Map<string, Entry<unknown>>();
let seq = 0;
let snapshot: SyncDoc[] | null = null;
const notify = <T>(e: Entry<T>) => e.listeners.forEach((fn) => fn());
const keyFor = <T>(e: Entry<T>) => "leadora:" + e.owner + ":" + e.spec.key;

function revive<T>(spec: SettingSpec<T>, raw: unknown) {
  if (raw == null) return spec.fallback;
  return (spec.revive ? spec.revive(raw) : (raw as T)) ?? spec.fallback;
}
function cache<T>(e: Entry<T>) {
  try {
    localStorage.setItem(
      keyFor(e),
      JSON.stringify({ value: e.value, revision: e.revision, dirty: e.dirty })
    );
  } catch {
    /* Storage can be disabled. The signed-in server still works. */
  }
}

function adopt<T>(e: Entry<T>, rows: SyncDoc[]) {
  if (e.writing || e.conflict || e.owner !== owner) return;
  if (e.dirty) {
    void flush(e);
    return;
  }
  const row = rows.find((x) => x.key === e.spec.key);
  const revision = row?.updatedAt ?? 0;
  if (e.hydrated && revision === e.revision) return;
  e.value = revive(e.spec, docValue(row));
  e.revision = revision;
  e.hydrated = true;
  cache(e);
  notify(e);
}
function entryFor<T>(spec: SettingSpec<T>): Entry<T> {
  const previous = entries.get(spec.key) as Entry<T> | undefined;
  if (previous) return previous;
  const e: Entry<T> = {
    spec,
    value: spec.fallback,
    owner,
    revision: 0,
    dirty: false,
    hydrated: false,
    writing: false,
    conflict: false,
    listeners: new Set(),
  };
  if (!owner || typeof window === "undefined") return e;
  entries.set(spec.key, e as Entry<unknown>);
  // Only restore the signed-in account's cache. Never upload old, unowned
  // browser defaults on a failed GET or a shared device.
  try {
    const saved = JSON.parse(localStorage.getItem(keyFor(e)) || "null");
    if (saved) {
      e.value = revive(spec, saved.value);
      e.dirty = !!saved.dirty;
      e.revision = saved.revision || 0;
    }
  } catch {}
  if (snapshot && !e.dirty) adopt(e, snapshot);
  return e;
}

async function refreshSettings() {
  if (!owner) return;
  const request = ++seq;
  try {
    const response = await fetch("/api/sync?scope=setting", {
      cache: "no-store",
      headers: { "X-Leadora-Account": owner },
    });
    if (!response.ok) return;
    const { items } = await response.json();
    if (request !== seq || !Array.isArray(items)) return;
    snapshot = items;
    entries.forEach((e) => adopt(e, items));
  } catch {
    /* Retain the last good copy until reconnect. */
  }
}

// Share one pull across all mounted hooks. Gate the first render so changing
// accounts cannot reuse a previous user's in-memory class schedule.
export function useSettingsAccount(id?: string) {
  const [active, setActive] = useState("");
  useEffect(() => {
    if (!id) return;
    if (owner !== id) {
      entries.clear();
      snapshot = null;
      owner = id;
    }
    setActive(id);
    void refreshSettings();
    return () => {
      owner = "";
      seq++;
      entries.clear();
      snapshot = null;
    };
  }, [id]);
  useScheduleRefresh(() => {
    if (!document.querySelector('[role="dialog"],dialog[open]')) void refreshSettings();
  });
  return !!id && active === id;
}

// Serialize bursts of edits. Acknowledging one write must never clear a newer
// edit, nor may a stale in-flight GET roll the value back.
async function flush<T>(e: Entry<T>) {
  if (!e.dirty || e.writing || e.conflict || !owner || e.owner !== owner) return;
  e.writing = true;
  const current = e.value;
  let ok = false;
  try {
    const body = JSON.stringify({
      scope: "setting",
      key: e.spec.key,
      value: JSON.stringify(current),
      baseUpdatedAt: e.revision,
    });
    const res = await fetch("/api/sync", {
      method: "PUT",
      keepalive: body.length < 15000,
      headers: { "Content-Type": "application/json", "X-Leadora-Account": owner },
      body,
    });
    if (e.owner !== owner) return;
    if (res.status === 409) {
      e.conflict = true;
      const { latest } = await res.json();
      const resolve = (keepLocal: boolean) => {
        if (e.owner !== owner) return;
        e.conflict = false;
        e.revision = latest?.updatedAt ?? 0;
        e.dirty = keepLocal;
        if (!keepLocal) e.value = revive(e.spec, docValue(latest));
        e.hydrated = true;
        cache(e);
        notify(e);
        if (keepLocal) void flush(e);
        else void refreshSettings();
      };
      toast.warning(
        "Another device changed your " + e.spec.key.replace("leadership-os-", "") + ".",
        {
          duration: Infinity,
          action: { label: "Use saved", onClick: () => resolve(false) },
          cancel: { label: "Keep mine", onClick: () => resolve(true) },
        }
      );
      return;
    }
    if (!res.ok) throw Error();
    const { saved } = await res.json();
    if (e.owner !== owner) return;
    ++seq;
    e.revision = saved[0].updatedAt;
    e.dirty = e.value !== current;
    e.hydrated = true;
    cache(e);
    notify(e);
    ok = true;
    scheduleChanged();
  } catch {
    toast.error("Couldn’t sync this change. Retrying when connected.", {
      id: "sync-" + e.spec.key,
    });
  } finally {
    e.writing = false;
    if (ok && e.dirty) void flush(e);
  }
}

export function readSetting<T>(spec: SettingSpec<T>) {
  return entryFor(spec).value;
}
export function writeSetting<T>(spec: SettingSpec<T>, value: T) {
  const e = entryFor(spec);
  e.value = value;
  e.dirty = true;
  cache(e);
  notify(e);
  void flush(e);
}
export function useSyncedSetting<T>(spec: SettingSpec<T>) {
  const e = entryFor(spec);
  const [, redraw] = useState(0);
  useEffect(() => {
    const update = () => redraw((n) => n + 1);
    e.listeners.add(update);
    update();
    if (e.dirty) void flush(e);
    return () => {
      e.listeners.delete(update);
    };
  }, [e]);
  const setValue = useCallback((next: T) => writeSetting(spec, next), [spec]);
  const current = useCallback(() => readSetting(spec), [spec]);
  return { value: e.value, setValue, current, hydrated: e.hydrated, owner: e.owner };
}
