import assert from "node:assert/strict";
import test from "node:test";
import { fetchNotionTable } from "../src/lib/year/notionSource.ts";
import { defaultMap, reviewNotion, csvTable } from "../src/lib/year/notion.js";

test("request assignment columns on every Notion 2026-12-01 page, even after a sparse first row", async () => {
  const properties = {
    Name: { type: "title" },
    Category: { type: "select" },
    Course: { type: "select" },
    "Date Span": { type: "date" },
    Due: { type: "date" },
    "Last edited": { type: "last_edited_time" },
    Points: { type: "number" },
    Status: { type: "status" },
    URL: { type: "url" },
  };
  const title = (name) => ({ type: "title", title: [{ plain_text: name }] });
  const due = "2026-11-11T04:59:00.000Z";
  const values = {
    Name: title("Quiz 9"),
    Course: { type: "select", select: { name: "MATH 310" } },
    "Date Span": { type: "date", date: { start: "2026-10-10", end: "2026-11-07" } },
    Due: { type: "date", date: { start: due, end: null } },
    URL: { type: "url", url: "https://example.org/9" },
    Points: { type: "number", number: 10 },
    Status: { type: "status", status: { name: "To Do" } },
  };
  const base = "https://api.notion.com/v1/data_sources/source";
  let count = 0;
  const table = await fetchNotionTable("source", "test", async (url, opts) => {
    assert.equal(opts.cache, "no-store");
    assert.equal(opts.headers["Notion-Version"], "2026-12-01");
    assert.equal(opts.redirect, "error");
    if (!count++) {
      assert.equal(url, base);
      assert.equal(opts.method, "GET");
      return Response.json({ properties });
    }
    assert.equal(opts.method, "POST");
    const query = new URL(url);
    assert.equal(query.origin + query.pathname, base + "/query");
    const fields = query.searchParams.getAll("filter_properties");
    assert.deepEqual(fields, [
      "Name",
      "Category",
      "Course",
      "Date Span",
      "Due",
      "Points",
      "Status",
      "URL",
    ]);
    const { start_cursor } = JSON.parse(opts.body);
    if (count === 2) {
      assert.equal(start_cursor, undefined);
      return Response.json({
        results: [{ id: "a", properties: { Name: title("No deadline") } }],
        has_more: true,
        next_cursor: "more",
      });
    }
    assert.equal(start_cursor, "more");
    return Response.json({
      results: [
        { id: "b", properties: values },
        { id: "gone", properties: values, in_trash: true },
      ],
      has_more: false,
    });
  });
  assert.equal(count, 3);
  const map = defaultMap(table.headers, table.types);
  assert.equal(table.headers[map.due], "Due");
  const { changes, skippedRows } = reviewNotion(table, map, [], [{ id: "math", code: "MATH 310" }]);
  assert.equal(skippedRows.length, 1);
  assert.equal(skippedRows[0].reason, "Missing or invalid due date");
  assert.equal(changes.length, 1);
  const [{ entry, status, points }] = changes;
  assert.equal(entry.title, "Quiz 9");
  assert.equal(entry.course, "math");
  assert.equal(entry.link, values.URL.url);
  assert.equal(entry.notionId, "b");
  assert.equal(status, "To Do");
  assert.equal(points, "10");
  assert.equal(new Date(entry.date + "T" + entry.time).toISOString(), due);
  const again = reviewNotion(table, map, [{ ...entry, id: "saved", done: true }], []);
  assert.equal(again.changes.length, 0);
  assert.equal(again.skippedRows[1].reason, "Already in Leadora");
  assert.deepEqual(again.skippedRows[1].due, changes[0].due);
});

test("blank Due uses only the end of a range, never a lone unlock date or Last edited", () => {
  const t = csvTable(
    "Name,Date Span,Due,Last edited\nA,2026-10-10 → 2026-11-10,,2026-12-31\nB,2026-10-11,,2026-12-31\nC,2026-10-10 → 2026-11-10,2026-11-13,2026-12-31"
  );
  const map = defaultMap(t.headers);
  const { changes, skipped } = reviewNotion(t, map, [], []);
  assert.equal(skipped, 1);
  assert.deepEqual(
    changes.map((x) => x.entry.date),
    ["2026-11-10", "2026-11-13"]
  );
  assert.equal(changes[0].fromSpan, true);
  assert.equal(changes[1].fromSpan, false);
  assert.equal(defaultMap(["Name", "Last edited"]).due, -1);
  assert.equal(defaultMap(["Name", "My custom title"], ["rich_text", "title"]).title, 1);
});

test("report connection errors without returning Notion response bodies or partial rows", async () => {
  for (const status of [401, 404, 429]) {
    const result = await fetchNotionTable("source", "test", async (_url, opts) =>
      opts.method === "GET" && status === 429
        ? Response.json({ properties: { Name: { type: "title" } } })
        : new Response("private details", { status })
    );
    assert.ok(result.error);
    assert.doesNotMatch(result.error, /private details/);
    assert.equal(result.rows, undefined);
  }
});
