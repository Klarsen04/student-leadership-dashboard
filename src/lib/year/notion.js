// Read a Notion table export, including quoted commas, newlines, and escaped quotes.
export function csvTable(text) {
  const rows = [];
  let row = [],
    field = "",
    quoted = false;
  const s = text.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
  for (let i = 0; i <= s.length; i++) {
    const c = s[i] ?? "\n";
    if (c === '"') {
      if (quoted && s[i + 1] === '"') {
        field += '"';
        i++;
      } else quoted = !quoted;
    } else if (!quoted && (c === "," || c === "\n")) {
      row.push(field.trim());
      field = "";
      if (c === "\n") {
        if (row.some(Boolean)) rows.push(row);
        row = [];
      }
    } else field += c;
  }
  if (quoted || rows.length < 2)
    throw Error("Choose a Notion CSV with a header and at least one assignment.");
  const [headers, ...records] = rows;
  if (headers.length > 150 || records.length > 1500)
    throw Error("Export a smaller view of your assignments.");
  return { headers, rows: records.map((cells) => ({ cells })) };
}
const column = (name) => name.trim().replace(/\s+/g, " ").toLowerCase();
const rangeSeparator = /\s*(?:→|->| – )\s*/;
export function defaultMap(headers, types = []) {
  function find(...labels) {
    for (const label of labels) {
      const index = headers.findIndex((h) => column(h) === label);
      if (index >= 0) return index;
    }
    return -1;
  }
  return {
    title: types.includes("title")
      ? types.indexOf("title")
      : find("assignment", "name", "title", "assignment name", "task"),
    due: find("due date", "due", "deadline", "due at", "date span", "date"),
    course: find("course", "course code", "class", "subject"),
    link: find("url", "canvas url", "link", "assignment url", "canvas link"),
  };
}
const pad = (n) => String(n).padStart(2, "0");
export function notionDue(value) {
  const raw = String(value || "")
    .split(rangeSeparator)
    .pop()
    .trim()
    .replace(/^@/, "");
  if (!/\b20\d\d\b/.test(raw)) return null;
  const input = raw.replace(/(\d{4})[, ]+(?:at\s+)?(\d{1,2}:)/i, "$1 $2");
  const iso = input.match(/^(\d{4})-(\d{2})-(\d{2})/);
  const us = input.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  const english = input.match(/^([A-Za-z]+) (\d{1,2}),? (20\d{2})/);
  if (english) {
    const d = new Date(input);
    if (d.getDate() !== Number(english[2])) return null;
  }
  const parts = iso ? [iso[1], iso[2], iso[3]] : us ? [us[3], us[1], us[2]] : null;
  if (parts) {
    const [y, m, d] = parts.map(Number);
    const check = new Date(y, m - 1, d);
    if (check.getMonth() !== m - 1 || check.getDate() !== d) return null;
  }
  const time = /\d{1,2}:\d{2}/.test(input);
  const date = new Date(iso && !time ? input + "T12:00:00" : input);
  if (!Number.isFinite(+date)) return null;
  return {
    date: [date.getFullYear(), pad(date.getMonth() + 1), pad(date.getDate())].join("-"),
    time: time ? pad(date.getHours()) + ":" + pad(date.getMinutes()) : "",
  };
}
const normalize = (s) =>
  String(s || "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ");
export function reviewNotion(table, map, items, courses) {
  const seen = new Set(),
    claimed = new Set();
  const skippedRows = [];
  const headers = table.headers.map(column);
  const span = headers.indexOf("date span");
  const points = headers.indexOf("points");
  const status = headers.indexOf("status");
  const useSpan = ["due", "due date", "deadline", "due at"].includes(headers[map.due]);
  const changes = [];
  for (const { cells, pageId } of table.rows) {
    const title = cells[map.title]?.trim();
    const value = cells[map.due]?.trim();
    // A single start in Date Span can be an unlock date. Only fall back to a real range end.
    const fromSpan = !value && useSpan && rangeSeparator.test(cells[span] || "");
    const due = notionDue(fromSpan ? cells[span] : value);
    const subject = cells[map.course]?.trim() || "";
    const raw = cells[map.link] || "";
    const url = /^https?:\/\//i.test(raw) && raw.length <= 1000 ? raw : "";
    const preview = {
      title,
      due,
      subject,
      url,
      fromSpan,
      points: cells[points],
      status: cells[status],
    };
    if (!due || !title || title.length > 500) {
      skippedRows.push({
        ...preview,
        reason: !due ? "Missing or invalid due date" : "Missing or invalid title",
      });
      continue;
    }
    const course = courses.find((c) =>
      [c.code, c.title].some((t) => subject && normalize(t) === normalize(subject))
    )?.id;
    const key =
      pageId || url || [normalize(title), normalize(subject), due.date, due.time].join("|");
    if (seen.has(key)) {
      skippedRows.push({ ...preview, reason: "Repeated row" });
      continue;
    }
    seen.add(key);
    const existing = items.find(
      (x) =>
        x.kind === "Assignment" &&
        ((pageId && x.notionId === pageId) || (url && x.link === url && (!pageId || !x.notionId)))
    );
    if (
      existing &&
      !existing.source &&
      (existing.title !== title || existing.date !== due.date || (existing.time || "") !== due.time)
    ) {
      if (claimed.has(existing.id)) {
        skippedRows.push({ ...preview, reason: "Repeated row" });
        continue;
      }
      claimed.add(existing.id);
      changes.push({
        ...preview,
        before: existing,
        entry: {
          ...existing,
          title,
          ...due,
          notionId: pageId || existing.notionId,
          link: url || existing.link,
        },
      });
      continue;
    }
    if (
      existing ||
      items.some(
        (x) =>
          ["Task", "Assignment"].includes(x.kind) &&
          x.date === due.date &&
          normalize(x.title) === normalize(title) &&
          (!x.course || !course || x.course === course)
      )
    ) {
      skippedRows.push({ ...preview, reason: "Already in Leadora" });
      continue;
    }
    changes.push({
      ...preview,
      entry: {
        title,
        ...due,
        kind: "Assignment",
        notionId: pageId,
        link: url,
        course: course || "",
        detail: subject ? ("Course · " + subject).slice(0, 500) : "",
        priority: "Medium",
        done: false,
      },
    });
  }
  return { changes, skipped: skippedRows.length, skippedRows };
}
