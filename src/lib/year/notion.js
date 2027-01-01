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
  const completion = find(
    "done",
    "completed",
    "complete",
    "is complete",
    "is done",
    "finished",
    "status",
    "completion",
    "state"
  );
  return {
    status: completion >= 0 ? completion : types.indexOf("status"),
    title: types.includes("title")
      ? types.indexOf("title")
      : find("assignment", "name", "title", "assignment name", "task"),
    due: find("due date", "due", "deadline", "due at", "date span", "date"),
    course: find("course", "course name", "class", "subject", "course code"),
    link: find("url", "canvas url", "link", "assignment url", "canvas link"),
  };
}
// The first selected field is also the only outbound write target.
export function syncFields(names, types) {
  const { status, due } = defaultMap(names, types);
  if (status < 0) return [];
  if (due < 0 || types[due] !== "date") return [status];
  const span = names.findIndex((n, i) => column(n) === "date span" && types[i] === "date");
  return span >= 0 &&
    span !== due &&
    ["due", "due date", "due at", "deadline"].includes(column(names[due]))
    ? [status, due, span]
    : [status, due];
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

export function readStatus(value, options) {
  const label = normalize(value);
  // Missed can belong to Notion's Complete group but still needs attention.
  if (label === "missed") return "missed";
  if (["doing", "in progress", "in-progress"].includes(label)) return "in_progress";
  if (["to do", "todo", "to-do"].includes(label)) return "todo";
  const option = options?.find((x) => x.name === value);
  if (typeof option?.done === "boolean")
    return option.done ? "done" : option.inProgress ? "in_progress" : "todo";
  if (
    [
      "done",
      "complete",
      "completed",
      "finished",
      "yes",
      "true",
      "checked",
      "1",
      "✓",
      "✅",
    ].includes(label)
  )
    return "done";
  if (["open", "not started", "incomplete", "no", "false", "unchecked", "0"].includes(label))
    return "todo";
  return undefined;
}

// Compare snapshots so editing a title or deadline can't undo a local board move.
export function taskStatusForSave(item, previous, liveStatus) {
  if (item.done) return "done";
  if (item.notionStatus && item.notionStatus !== previous?.notionStatus)
    return item.notionStatus === "in_progress" ? "in_progress" : "todo";
  return liveStatus === "in_progress" ? "in_progress" : "todo";
}

const courseKey = (name) => normalize(name).replace(/[\s_-]+/g, " ");
function courseTerm(subject) {
  const input = courseKey(subject);
  const after = input.match(/\b(20\d{2}) ?(fa(?:ll)?|sp(?:ring)?|su(?:mmer)?|wi(?:nter)?)\b/);
  const before = input.match(/\b(fa(?:ll)?|sp(?:ring)?|su(?:mmer)?|wi(?:nter)?) ?(20\d{2})\b/);
  if (!after && !before) return "";
  const season = { fa: "Fall", sp: "Spring", su: "Summer", wi: "Winter" }[
    (after ? after[2] : before[1]).slice(0, 2)
  ];
  return season + " " + (after ? after[1] : before[2]);
}

// Learn only unambiguous links from assignments still attached to a saved course.
export function courseResolver(courses, items) {
  const aliases = new Map();
  for (const x of items) {
    if (x.kind !== "Assignment" || !x.course || !x.notionCourse) continue;
    const k = courseKey(x.notionCourse);
    if (!aliases.has(k)) aliases.set(k, new Set());
    aliases.get(k).add(x.course);
  }
  return (subject) => {
    if (!subject) return;
    const k = courseKey(subject);
    const term = courseTerm(subject);
    const eligible = courses.filter(
      (c) => !term || !c.term || (courseTerm(c.term) || c.term) === term
    );
    const prior = eligible.filter((c) => aliases.get(k)?.has(c.id));
    if (prior.length) return prior.length === 1 ? prior[0] : undefined;
    // Match a whole department + number anywhere, even after a professor's title.
    // Reject cross-listings, number prefixes and multiple matching sections.
    const words = k.replace(/[^a-z0-9]+/g, " ").trim();
    const codes = new Set(
      Array.from(words.matchAll(/\b([a-z]{2,10}) ?(\d{2,4}[a-z]?)\b/g), (m) => m[1] + m[2])
    );
    const byCode = eligible.filter((c) =>
      [c.code, c.title].some((v) => codes.has(courseKey(v).replaceAll(" ", "")))
    );
    if (byCode.length) return byCode.length === 1 ? byCode[0] : undefined;
    const exact = eligible.filter((c) => [c.code, c.title].some((v) => courseKey(v) === k));
    if (exact.length === 1) return exact[0];
  };
}

export function courseRepairs(items, subject, id) {
  return items.filter(
    (x) =>
      x.kind === "Assignment" &&
      !x.source &&
      x.notionCourse &&
      courseKey(x.notionCourse) === courseKey(subject) &&
      x.course !== id
  );
}

function importInstant({ date, time }) {
  if (!time) return new Date(date).toISOString();
  const instant = new Date(date + "T" + time).toISOString();
  return instant.replace("T00:00:00.000Z", "T00:00:00.001Z");
}

export function reviewNotion(table, map, items, courses, syncStatuses = true) {
  const seen = new Set(),
    claimed = new Set();
  const skippedRows = [],
    changes = [],
    sync = [];
  const headers = table.headers.map(column);
  const defaultDue = defaultMap(table.headers, table.types).due;
  const span = headers.indexOf("date span"),
    points = headers.indexOf("points"),
    category = headers.indexOf("category");
  const useSpan = ["due", "due date", "deadline", "due at"].includes(headers[map.due]);
  const resolve = courseResolver(courses, items);
  const byPage = new Map(),
    byUrl = new Map(),
    byName = new Map();
  for (const item of items) {
    if (!["Task", "Assignment"].includes(item.kind)) continue;
    const key = item.date + "|" + normalize(item.title);
    if (!byName.has(key)) byName.set(key, []);
    byName.get(key).push(item);
    if (item.kind !== "Assignment" || item.source) continue;
    if (item.notionId) byPage.set(item.notionId, item);
    if (item.link) byUrl.set(item.link, item);
  }
  for (const [index, { cells, pageId, pageUrl }] of table.rows.entries()) {
    const title = cells[map.title]?.trim();
    const value = cells[map.due]?.trim();
    const fromSpan = !value && useSpan && rangeSeparator.test(cells[span] || "");
    const due = notionDue(fromSpan ? cells[span] : value);
    const subject = (cells[map.course]?.trim() || "").slice(0, 500);
    const raw = cells[map.link] || "";
    const url = /^https?:\/\//i.test(raw) && raw.length <= 1000 ? raw : "";
    const status = cells[map.status] || "";
    const remoteStatus = readStatus(status, table.statuses?.[map.status]);
    const remoteDone = remoteStatus === undefined ? undefined : remoteStatus === "done";
    const row = {
      index,
      pageId,
      pageUrl,
      title,
      due,
      subject,
      url,
      fromSpan,
      points: cells[points],
      category: cells[category],
      status,
      remoteDone,
      remoteStatus,
    };
    const linked = pageId && byPage.get(pageId);
    const viaUrl = url && byUrl.get(url);
    const before = linked || (viaUrl && (!pageId || !viaUrl.notionId) ? viaUrl : undefined);
    const key =
      pageId || url || [normalize(title), normalize(subject), due?.date, due?.time].join("|");
    if (seen.has(key) || (before && claimed.has(before.id))) {
      skippedRows.push({ ...row, reason: "Repeated row" });
      continue;
    }
    seen.add(key);
    if (before) claimed.add(before.id);

    // Only a stable Notion ID allows automatic changes. Never take a new
    // deadline, change a local course choice or create an assignment on refresh.
    const course = resolve(subject);
    const missingCourse = subject && !before?.course && !before?.notionCourse;
    const changedCourse =
      subject && before?.notionCourse && normalize(subject) !== normalize(before.notionCourse);
    // An old preview must never roll back a newer status from automatic sync.
    const statusChanged =
      (!linked || syncStatuses) &&
      remoteStatus !== undefined &&
      (before?.notionStatus !== remoteStatus || before?.notionDone !== remoteDone);
    // Older imports tracked only completion. Preserve local checks when first
    // establishing a To Do snapshot, unless Notion explicitly reopened the task.
    const keepLocalCheck =
      remoteStatus === "todo" &&
      (!before?.notionStatus || before.notionStatus === "todo") &&
      !before?.notionDone;
    const done = statusChanged && !keepLocalCheck ? remoteDone : !!before?.done;
    const statusFields = statusChanged
      ? { notionStatus: remoteStatus, notionDone: remoteDone, done }
      : {};
    const metadata = {
      ...statusFields,
      autoStudy: true,
      // Only follow the default Notion date field. Custom mappings remain reviewable.
      ...(pageId && due
        ? { notionDue: map.due === defaultDue ? importInstant(due) : "manual" }
        : {}),
      ...(subject ? { notionCourse: subject } : {}),
    };
    if (linked && (missingCourse || statusChanged)) {
      sync.push({
        before,
        subject: missingCourse ? subject : "",
        entry: {
          ...before,
          ...statusFields,
          ...(missingCourse ? { notionCourse: subject, course: course?.id || "" } : {}),
        },
      });
    }
    if (!due || !title || title.length > 500) {
      skippedRows.push({
        ...row,
        before,
        reason: !due ? "Missing or invalid due date" : "Missing or invalid title",
      });
      continue;
    }
    if (before) {
      const assign = missingCourse || changedCourse;
      if (
        (pageId &&
          before.notionDue &&
          before.notionDue !== "manual" &&
          before.notionDue !== metadata.notionDue) ||
        before.title !== title ||
        before.date !== due.date ||
        (before.time || "") !== due.time ||
        assign ||
        (!linked && statusChanged) ||
        done !== !!before.done ||
        (url && url !== before.link) ||
        (pageId && !before.notionId)
      ) {
        changes.push({
          ...row,
          before,
          entry: {
            ...before,
            title,
            ...due,
            ...metadata,
            course: assign ? course?.id || "" : before.course,
            notionId: pageId || before.notionId,
            link: url || before.link,
          },
        });
      } else skippedRows.push({ ...row, before, reason: "Already in Leadora" });
      continue;
    }
    const matches = byName.get(due.date + "|" + normalize(title));
    if (
      matches?.some((x) => {
        if (x.notionId && pageId && x.notionId !== pageId) return false;
        if (x.link && url && x.link !== url) return false;
        if (subject && x.notionCourse) return courseKey(x.notionCourse) === courseKey(subject);
        return !x.course || !course || x.course === course.id;
      })
    ) {
      skippedRows.push({ ...row, reason: "Already in Leadora" });
      continue;
    }
    changes.push({
      ...row,
      entry: {
        title,
        ...due,
        kind: "Assignment",
        notionId: pageId,
        link: url,
        course: course?.id || "",
        detail: subject ? "Course · " + subject : "",
        priority: "Medium",
        done: false,
        ...metadata,
      },
    });
  }
  return { changes, skipped: skippedRows.length, skippedRows, sync };
}

// Create courses only for the rows being saved, reusing them across the batch.
export function applyNotion(data, rows, uid, choices) {
  const resolve = courseResolver(data.courses, data.items);
  const courses = [...data.courses],
    created = new Map(),
    updates = new Map(),
    fresh = [];
  for (const { before, entry, subject } of rows) {
    const next = { ...entry };
    const selected = choices?.get(subject);
    if (selected && courses.some((c) => c.id === selected)) next.course = selected;
    if (selected === "unfiled" || selected === "create") next.course = "";
    if (
      subject &&
      !next.course &&
      next.notionCourse === subject &&
      (before?.notionCourse !== subject || selected === "create")
    ) {
      let course = created.get(courseKey(subject)) || (selected !== "unfiled" && resolve(subject));
      if (!course && (!choices || selected === "create")) {
        course = {
          id: uid(),
          title: subject,
          term: courseTerm(subject),
          code: "",
          color: ["purple", "blue", "green", "peach", "pink"][courses.length % 5],
        };
        courses.push(course);
        created.set(courseKey(subject), course);
      }
      next.course = course?.id || "";
    }
    if (before) {
      if (
        subject &&
        before.notionCourse &&
        before.detail === "Course · " + before.notionCourse &&
        next.notionCourse === subject
      )
        next.detail = "Course · " + subject;
      updates.set(before.id, next);
    } else fresh.push({ ...next, id: uid() });
  }
  return { courses, items: [...data.items.map((x) => updates.get(x.id) || x), ...fresh] };
}

// Only use existing options. A new select name could modify the schema.
export function statusChoices(type, options = []) {
  if (type === "checkbox") return { todo: "To do", done: "Done" };
  if (!["status", "select"].includes(type)) return {};
  const choices = {};
  const preferred = { todo: "to do", in_progress: "doing", missed: "missed", done: "done" };
  for (const option of options) {
    const state = readStatus(option.name, options);
    if (state && (!choices[state] || normalize(option.name) === preferred[state]))
      choices[state] = option.name;
  }
  return choices;
}

// Only an explicit local edit can cause an outbound write. Never infer one
// from a difference between the task and an old import.
export function decideStatus(item, remote, pending, choices, source, type) {
  if (pending && (pending.source !== source || pending.pageId !== item.notionId))
    return { action: "discard" };
  if (!pending) {
    if (!remote || (item.notionStatus === remote && item.notionDone === (remote === "done")))
      return { action: "skip" };
    const preserve = remote === "todo" && !item.notionStatus && !item.notionDone;
    return { action: "pull", status: remote, preserve };
  }
  // Checkboxes represent completion only. Keep a local Doing task in progress.
  const target = type === "checkbox" && pending.status === "in_progress" ? "todo" : pending.status;
  if (remote === target) return { action: "ack", status: target };
  if (remote && item.notionStatus && remote !== item.notionStatus)
    return { action: "conflict", status: remote };
  const option = choices[target];
  if (!option) return { action: "unsupported" };
  return { action: "push", status: target, option };
}
