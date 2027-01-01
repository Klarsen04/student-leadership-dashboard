"use client";

import { studyNotice } from "./studyNotice";
import { X } from "lucide-react";
import { useState } from "react";
import { format } from "date-fns";
import { toast } from "sonner";
import type { ClassBlock } from "@/lib/schedule";
import { calHex, type SubCalendar } from "@/lib/useCalendars";
import { scheduleChanged } from "@/lib/useScheduleRefresh";
import type { EngineEvent as CalendarEvent } from "@/components/calendar/engines/types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";

const CLASS_COLORS = [
  "#f9a8d4",
  "#a5b4fc",
  "#86efac",
  "#fcd34d",
  "#fdba74",
  "#c4b5fd",
  "#67e8f9",
  "#fca5a5",
  "#bef264",
  "#d8b4fe",
];

export function EditCalendarDialog({
  cal,
  calendars,
  colorOptions,
  updateCalendar,
  addTag,
  setTagColor,
  deleteTag,
  onRequestDelete,
  onClose,
}: {
  cal: SubCalendar;
  calendars: SubCalendar[];
  colorOptions: string[];
  updateCalendar: (id: string, updates: Partial<Pick<SubCalendar, "name" | "color">>) => void;
  addTag: (calendarId: string, tag: string, color?: string) => boolean;
  setTagColor: (calendarId: string, tag: string, color: string) => void;
  deleteTag: (calendarId: string, tag: string) => void;
  onRequestDelete: () => void;
  onClose: () => void;
}) {
  const [name, setName] = useState(cal.name);
  const [color, setColor] = useState(cal.color);
  const [newTag, setNewTag] = useState("");
  const [newTagColor, setNewTagColor] = useState(cal.color);
  // Tag currently being recoloured (click a tag chip to select it).
  const [recolorTag, setRecolorTag] = useState<string | null>(null);
  // Live tags for this calendar (reflects add/delete immediately).
  const current = calendars.find((c) => c.id === cal.id) ?? cal;

  const save = () => {
    if (!name.trim()) return;
    if (
      calendars.some((c) => c.id !== cal.id && c.name.toLowerCase() === name.trim().toLowerCase())
    ) {
      toast.error("This calendar name is already used.");
      return;
    }
    updateCalendar(cal.id, { name: name.trim(), color });
    onClose();
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Edit calendar</DialogTitle>
          <DialogDescription>
            Rename it, change its colour, and manage its filters.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div>
            <label className="text-sm font-medium text-black/80">Name</label>
            <Input maxLength={50} value={name} onChange={(e) => setName(e.target.value)} />
          </div>
          <div>
            <label className="text-sm font-medium text-black/80 block mb-1.5">Colour</label>
            <div className="flex gap-2 flex-wrap">
              {colorOptions.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setColor(c)}
                  className={`w-7 h-7 rounded-full ${c} transition-all ${color === c ? "ring-2 ring-offset-2 ring-black/30 scale-110" : "hover:scale-105"}`}
                />
              ))}
            </div>
          </div>
          <div>
            <label className="text-sm font-medium text-black/80 block mb-1.5">Filters (tags)</label>
            <div className="flex gap-1.5 flex-wrap mb-2">
              {current.tags.length === 0 && (
                <span className="text-xs text-black/35">No filters yet</span>
              )}
              {current.tags.map((t) => {
                const hex = calHex(t.color);
                const selected = recolorTag === t.name;
                return (
                  <span
                    key={t.name}
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs cursor-pointer transition-shadow ${selected ? "ring-2 ring-black/25" : ""}`}
                    style={{ background: `${hex}22`, color: "#1a1a1a" }}
                    onClick={() => setRecolorTag(selected ? null : t.name)}
                    title="Click to change this filter's colour"
                  >
                    <span className="w-2 h-2 rounded-full" style={{ background: hex }} />
                    {t.name}
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        if (recolorTag === t.name) setRecolorTag(null);
                        deleteTag(cal.id, t.name);
                      }}
                      className="text-black/30 hover:text-red-500"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                );
              })}
            </div>
            {recolorTag && (
              <div className="flex items-center gap-2 mb-2">
                <span className="text-xs text-black/50">Colour for &quot;{recolorTag}&quot;:</span>
                <div className="flex gap-1.5 flex-wrap">
                  {colorOptions.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setTagColor(cal.id, recolorTag, c)}
                      className={`w-5 h-5 rounded-full ${c} transition-all ${current.tags.find((t) => t.name === recolorTag)?.color === c ? "ring-2 ring-offset-1 ring-black/30 scale-110" : "hover:scale-105"}`}
                    />
                  ))}
                </div>
              </div>
            )}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (newTag.trim()) {
                  addTag(cal.id, newTag.trim(), newTagColor);
                  setNewTag("");
                }
              }}
              className="space-y-2"
            >
              <div className="flex gap-2">
                <Input
                  value={newTag}
                  onChange={(e) => setNewTag(e.target.value)}
                  placeholder="Add a filter..."
                  className="h-9"
                />
                <Button type="submit" variant="outline" disabled={!newTag.trim()}>
                  Add
                </Button>
              </div>
              {newTag.trim() && (
                <div className="flex items-center gap-2">
                  <span className="text-xs text-black/50">Colour:</span>
                  <div className="flex gap-1.5 flex-wrap">
                    {colorOptions.map((c) => (
                      <button
                        key={c}
                        type="button"
                        onClick={() => setNewTagColor(c)}
                        className={`w-5 h-5 rounded-full ${c} transition-all ${newTagColor === c ? "ring-2 ring-offset-1 ring-black/30 scale-110" : "hover:scale-105"}`}
                      />
                    ))}
                  </div>
                </div>
              )}
            </form>
          </div>
          <div className="flex gap-2 pt-1">
            <Button onClick={save} className="flex-1" disabled={!name.trim()}>
              Save
            </Button>
            {cal.id !== "default" && (
              <Button
                type="button"
                variant="outline"
                onClick={onRequestDelete}
                className="text-red-500 hover:text-red-600"
              >
                Delete
              </Button>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function timeLabel(hhmm: string): string {
  const [h, m] = hhmm.split(":").map(Number);
  const hour12 = h % 12 === 0 ? 12 : h % 12;
  return `${hour12}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
}

/** Every quarter hour of the day, labelled the way a timetable reads. */
const TIME_OPTIONS = Array.from({ length: 96 }, (_, i) => {
  const value = `${String(Math.floor(i / 4)).padStart(2, "0")}:${String((i % 4) * 15).padStart(2, "0")}`;
  return { value, label: timeLabel(value) };
});

/**
 * A date field plus a *time dropdown*.
 *
 * `datetime-local` pops a calendar for the date half but makes you type the time
 * digit by digit, which is the fiddly bit — so the two halves are split and the
 * time becomes a list of quarter hours. The value stays one
 * `yyyy-MM-dd'T'HH:mm` string, which is what the form and the API already speak.
 */
function DateTimeField({
  label,
  value,
  required,
  onChange,
}: {
  label: string;
  value: string;
  required?: boolean;
  onChange: (value: string) => void;
}) {
  const [date, time] = value ? value.split("T") : ["", ""];

  const update = (nextDate: string, nextTime: string) => {
    // Half a value can't be saved, so picking one side fills the other with
    // something sensible rather than leaving the field invalid.
    if (!nextDate && !nextTime) return onChange("");
    onChange(`${nextDate || format(new Date(), "yyyy-MM-dd")}T${nextTime || "09:00"}`);
  };

  // An event created by dragging on the grid can land off the quarter hour; keep
  // its exact time in the list instead of silently rounding it away.
  const options =
    time && !TIME_OPTIONS.some((o) => o.value === time)
      ? [...TIME_OPTIONS, { value: time, label: timeLabel(time) }].sort((a, b) =>
          a.value.localeCompare(b.value)
        )
      : TIME_OPTIONS;

  return (
    <div>
      <label className="text-sm font-medium text-black/80">{label}</label>
      <div className="flex gap-2">
        <Input
          type="date"
          required={required}
          value={date}
          onChange={(e) => update(e.target.value, time)}
          className="flex-1 min-w-0"
        />
        <select
          required={required}
          value={time}
          onChange={(e) => update(date, e.target.value)}
          className="h-10 shrink-0 border rounded-md px-2 text-sm bg-white text-black"
        >
          <option value="" disabled>
            Time
          </option>
          {options.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      </div>
    </div>
  );
}

export function EventForm({
  calendars,
  event,
  onSaved,
  onCancel,
  defaultStartTime,
  defaultEndTime,
  defaultCalendar,
  defaultTag,
}: {
  calendars: SubCalendar[];
  event?: CalendarEvent;
  onSaved: () => void;
  onCancel: () => void;
  defaultStartTime?: string;
  defaultEndTime?: string;
  defaultCalendar?: string;
  defaultTag?: string;
}) {
  const [form, setForm] = useState({
    title: event?.title || "",
    startTime: event
      ? format(new Date(event.startTime), "yyyy-MM-dd'T'HH:mm")
      : defaultStartTime || "",
    endTime: event ? format(new Date(event.endTime), "yyyy-MM-dd'T'HH:mm") : defaultEndTime || "",
    role: event?.role || defaultTag || "",
    category: event?.category || defaultCalendar || calendars[0]?.name || "",
    location: event?.location || "",
    description: event?.description || "",
  });
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    // Hours per calendar are derived from each event's duration in Analytics —
    // no manual hours field needed.
    const start = new Date(form.startTime),
      end = new Date(form.endTime);
    if (!form.title.trim() || !(end > start)) {
      toast.error("Enter a title and choose an end after the start.");
      setSaving(false);
      return;
    }
    const payload = {
      ...form,
      title: form.title.trim(),
      startTime: start.toISOString(),
      endTime: end.toISOString(),
    };
    try {
      if (event) {
        const res = await fetch("/api/calendar", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id: event.id, ...payload }),
        });
        if (!res.ok) throw new Error();
        studyNotice(res);
        toast.success("Event updated");
      } else {
        const res = await fetch("/api/calendar", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        if (!res.ok) throw new Error();
        studyNotice(res);
        toast.success("Event created");
      }
      scheduleChanged();
      onSaved();
    } catch {
      toast.error(event ? "Failed to update" : "Failed to create");
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div>
        <label className="text-sm font-medium text-black/80">Title *</label>
        <Input
          required
          value={form.title}
          onChange={(e) => setForm({ ...form, title: e.target.value })}
        />
      </div>
      <Input
        aria-label="Event notes"
        placeholder="Notes (optional)"
        maxLength={2000}
        value={form.description}
        onChange={(e) => setForm({ ...form, description: e.target.value })}
      />
      <div className="grid gap-3">
        <DateTimeField
          label="Start *"
          required
          value={form.startTime}
          onChange={(startTime) => setForm({ ...form, startTime })}
        />
        <DateTimeField
          label="End *"
          required
          value={form.endTime}
          onChange={(endTime) => setForm({ ...form, endTime })}
        />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="text-sm font-medium text-black/80">Tag</label>
          <select
            value={form.role}
            onChange={(e) => setForm({ ...form, role: e.target.value })}
            className="w-full h-10 border rounded-md px-3 text-sm bg-white text-black"
          >
            <option value="">No tag</option>
            {Array.from(
              new Set([
                ...(calendars.find((c) => c.name === form.category)?.tags.map((t) => t.name) || []),
                ...(event?.role ? [event.role] : []),
              ])
            ).map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="text-sm font-medium text-black/80">Calendar</label>
          <select
            value={form.category}
            onChange={(e) => setForm({ ...form, category: e.target.value })}
            className="w-full h-10 border rounded-md px-3 text-sm bg-white text-black"
          >
            {Array.from(
              new Set([
                ...calendars.map((c) => c.name),
                ...(event?.category ? [event.category] : []),
              ])
            ).map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </select>
        </div>
      </div>
      <div>
        <label className="text-sm font-medium text-black/80">Location</label>
        <Input
          value={form.location}
          onChange={(e) => setForm({ ...form, location: e.target.value })}
          placeholder="Optional"
        />
      </div>
      <div className="flex gap-2">
        <Button type="submit" className="flex-1" disabled={saving || !form.title}>
          {saving ? "Saving..." : event ? "Save Changes" : "Create Event"}
        </Button>
        <Button type="button" variant="outline" onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </form>
  );
}

/* ---------- Class Form ---------- */
export function ClassForm({
  onSaved,
  onCancel,
  existing,
  calendars,
  defaultCalendar,
}: {
  onSaved: (cls: ClassBlock) => void;
  onCancel: () => void;
  existing?: ClassBlock;
  calendars: SubCalendar[];
  defaultCalendar?: string;
}) {
  const [form, setForm] = useState({
    title: existing?.title ?? "",
    professor: existing?.professor ?? "",
    location: existing?.location ?? "",
    creditHours: existing?.creditHours ?? 3,
    days: existing?.days ?? ([] as string[]),
    startTime: existing?.startTime ?? "09:00",
    endTime: existing?.endTime ?? "10:15",
    color: existing?.color ?? CLASS_COLORS[0],
    calendar: existing?.calendar ?? defaultCalendar ?? calendars[0]?.name ?? "Personal",
    startDate: existing?.startDate ?? "",
    endDate: existing?.endDate ?? "",
  });

  const DAY_OPTIONS = ["Mon", "Tue", "Wed", "Thu", "Fri"];
  const PRESETS = ["MWF", "TuTh", "MW"];

  const toggleDay = (d: string) => {
    setForm((f) => ({
      ...f,
      days: f.days.includes(d) ? f.days.filter((x) => x !== d) : [...f.days, d],
    }));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.title || form.days.length === 0) {
      toast.error("Fill in title and select days");
      return;
    }
    if (
      form.endTime <= form.startTime ||
      (form.startDate && form.endDate && form.endDate < form.startDate)
    ) {
      toast.error("Check your start and end dates and times.");
      return;
    }
    // Preserve id when editing an existing class; generate one for a new class.
    onSaved({ ...form, id: existing?.id ?? `class_${Date.now().toString(36)}` });
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div>
        <label className="text-sm font-medium text-black/80">Class Title *</label>
        <Input
          required
          value={form.title}
          onChange={(e) => setForm({ ...form, title: e.target.value })}
          placeholder="e.g. MATH 201"
        />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="text-sm font-medium text-black/80">Professor</label>
          <Input
            value={form.professor}
            onChange={(e) => setForm({ ...form, professor: e.target.value })}
            placeholder="Dr. Smith"
          />
        </div>
        <div>
          <label className="text-sm font-medium text-black/80">Location</label>
          <Input
            value={form.location}
            onChange={(e) => setForm({ ...form, location: e.target.value })}
            placeholder="Room 201"
          />
        </div>
      </div>
      <div>
        <label className="text-sm font-medium text-black/80 block mb-1.5">Calendar</label>
        <select
          value={form.calendar}
          onChange={(e) => setForm({ ...form, calendar: e.target.value })}
          className="w-full h-10 border rounded-md px-3 text-sm bg-white text-black"
        >
          {calendars.map((c) => (
            <option key={c.id} value={c.name}>
              {c.name}
            </option>
          ))}
        </select>
      </div>
      <div>
        <label className="text-sm font-medium text-black/80 block mb-1.5">Days *</label>
        <div className="flex gap-1 mb-2">
          {PRESETS.map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => setForm({ ...form, days: [p] })}
              className={`px-2.5 py-1 rounded-full text-xs font-medium transition-colors ${form.days.length === 1 && form.days[0] === p ? "bg-[#7FB800] text-black" : "bg-black/5 text-black/60 hover:bg-black/10"}`}
            >
              {p}
            </button>
          ))}
        </div>
        <div className="flex gap-1">
          {DAY_OPTIONS.map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => toggleDay(d)}
              className={`w-9 h-9 rounded-full text-xs font-medium transition-all ${form.days.includes(d) ? "bg-[#7FB800] text-black shadow-sm" : "bg-black/5 text-black/50 hover:bg-black/10"}`}
            >
              {d.charAt(0)}
              {d === "Thu" ? "h" : ""}
            </button>
          ))}
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="text-sm font-medium text-black/80">Repeats from</label>
          <Input
            type="date"
            value={form.startDate}
            onChange={(e) => setForm({ ...form, startDate: e.target.value })}
          />
        </div>
        <div>
          <label className="text-sm font-medium text-black/80">Until</label>
          <Input
            type="date"
            value={form.endDate}
            min={form.startDate || undefined}
            onChange={(e) => setForm({ ...form, endDate: e.target.value })}
          />
        </div>
      </div>
      <p className="text-xs text-black/40 -mt-2">
        Leave the dates empty to repeat every week with no end.
      </p>
      <div className="grid grid-cols-3 gap-3">
        <div>
          <label className="text-sm font-medium text-black/80">Start</label>
          <Input
            type="time"
            value={form.startTime}
            onChange={(e) => setForm({ ...form, startTime: e.target.value })}
          />
        </div>
        <div>
          <label className="text-sm font-medium text-black/80">End</label>
          <Input
            type="time"
            value={form.endTime}
            onChange={(e) => setForm({ ...form, endTime: e.target.value })}
          />
        </div>
        <div>
          <label className="text-sm font-medium text-black/80">Credits</label>
          <Input
            type="number"
            min="1"
            max="6"
            value={form.creditHours}
            onChange={(e) => setForm({ ...form, creditHours: parseInt(e.target.value) || 3 })}
          />
        </div>
      </div>
      <div>
        <label className="text-sm font-medium text-black/80 block mb-1.5">Color</label>
        <div className="flex gap-2 flex-wrap">
          {CLASS_COLORS.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => setForm({ ...form, color: c })}
              className={`w-7 h-7 rounded-full transition-all ${form.color === c ? "ring-2 ring-offset-2 ring-[#FFB400] scale-110" : "hover:scale-105"}`}
              style={{ background: c }}
            />
          ))}
        </div>
      </div>
      <div className="flex gap-2">
        <Button
          type="submit"
          className="flex-1 rounded-full bg-[#7FB800] hover:bg-[#4CA80B] text-black font-semibold"
          style={{ fontFamily: "var(--font-fredoka), ui-rounded, system-ui, sans-serif" }}
        >
          {existing ? "Save Changes" : "Add Class"}
        </Button>
        <Button type="button" variant="outline" onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
