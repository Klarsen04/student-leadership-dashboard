import type { EngineEvent } from "@/components/calendar/engines/types";
import { calendarFile } from "./year/planner";
import { dayKey, eventItem } from "./schedule";

function download(name: string, blob: Blob) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}

// All formats use the same visible period, active filters and class occurrences.
export async function exportSchedule(
  format: "pdf" | "image" | "ical" | "share",
  events: EngineEvent[],
  date: Date,
  view: string,
  title: string
) {
  const file = "Leadora-" + dayKey(date);
  if (format === "share") {
    await navigator.clipboard.writeText(
      location.origin + "/calendar?view=" + view + "&date=" + dayKey(date)
    );
    return "Date link copied. Each person sees their own schedule.";
  }
  const rows = [...events]
    .sort((a, b) => a.startTime.localeCompare(b.startTime))
    .map((e) => {
      const item = eventItem(e);
      if (!e.id.startsWith("task_")) return item;
      return { ...item, id: e.id.slice(5), kind: "Task" as const, until: item.date, end: "" };
    });
  if (!rows.length) throw Error("There’s nothing to export for this period.");
  if (format === "ical") {
    download(
      file + ".ics",
      new Blob([calendarFile(rows)], { type: "text/calendar;charset=utf-8" })
    );
    return "Calendar file created";
  }
  const lines = rows.map((row) =>
    [
      row.date,
      row.time || "All day",
      row.end && "→ " + (row.until !== row.date ? row.until + " " : "") + row.end,
      row.title,
      row.detail,
    ]
      .filter(Boolean)
      .join("   ")
  );
  if (format === "pdf") {
    const sheet = document.createElement("section");
    sheet.id = "leadora-print";
    const style = document.createElement("style");
    style.textContent =
      "@media screen {#leadora-print{display:none}} @media print {body > :not(#leadora-print){display:none!important} #leadora-print{display:block;color:#221c2b;background:white;padding:1cm} #leadora-print p{break-inside:avoid;border-bottom:1px solid #ddd;padding:10px;overflow-wrap:anywhere}}";
    sheet.append(style);
    [title, ...lines].forEach((line, i) => {
      const el = document.createElement(i ? "p" : "h1");
      el.textContent = line;
      sheet.append(el);
    });
    document.body.append(sheet);
    try {
      window.print();
    } finally {
      sheet.remove();
    }
    return "Choose Save as PDF in the print dialog";
  }
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  if (!ctx) throw Error("This browser can’t create an image.");
  const font = "23px system-ui";
  ctx.font = font;
  const wrapped = lines.map((text) => {
    const parts: string[] = [];
    let line = "";
    for (const char of text) {
      if (ctx.measureText(line + char).width > 1290 || char === "\n") {
        parts.push(line);
        line = "";
      }
      if (char !== "\n") line += char;
    }
    parts.push(line);
    return parts;
  });
  const height = 150 + wrapped.reduce((sum, lines) => sum + lines.length * 34 + 26, 0);
  if (height > 11000) throw Error("Choose a shorter period or use PDF for this many entries.");
  canvas.width = 1400;
  canvas.height = height;
  ctx.fillStyle = "#fffaf4";
  ctx.fillRect(0, 0, 1400, height);
  ctx.fillStyle = "#503978";
  ctx.font = "bold 36px system-ui";
  ctx.fillText(title, 42, 72);
  ctx.font = font;
  let y = 105;
  for (const group of wrapped) {
    ctx.fillStyle = "#e1d7f1";
    ctx.fillRect(40, y, 1320, 2);
    y += 12;
    ctx.fillStyle = "#302642";
    for (const line of group) {
      y += 34;
      ctx.fillText(line, 42, y);
    }
    y += 14;
  }
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve));
  if (!blob) throw Error("Could not create the image.");
  download(file + ".png", blob);
  return "Image created";
}
