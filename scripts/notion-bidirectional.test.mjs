import assert from "node:assert/strict";
import test from "node:test";
import {
  decideStatus,
  defaultMap,
  readStatus,
  reviewNotion,
  statusChoices,
} from "../src/lib/year/notion.js";
import { fetchNotionTable, writeNotionStatus } from "../src/lib/year/notionSource.ts";

const pageId = "33333333-1111-4000-8000-123456789000";
const options = [
  { name: "Missed", done: true },
  { name: "To Do", done: false },
  { name: "Doing", done: false, inProgress: true },
  { name: "Done", done: true },
];
const item = {
  id: "local",
  kind: "Assignment",
  notionId: pageId,
  notionStatus: "todo",
  notionDone: false,
};
const choices = statusChoices("status", options);
const decide = (remote, status, overrides = {}) =>
  decideStatus(
    item,
    remote,
    status && { source: "db", pageId, status, ...overrides },
    choices,
    "db",
    "status"
  );

test("only explicit local edits write, exactly once, to an existing option", () => {
  assert.equal(decide("todo").action, "skip");
  assert.equal(decide("done").action, "pull");
  assert.equal(decide("missed").action, "pull");
  for (const [status, option] of [
    ["in_progress", "Doing"],
    ["done", "Done"],
    ["missed", "Missed"],
  ]) {
    assert.deepEqual(decide("todo", status), { action: "push", status, option });
    assert.equal(decide(status, status).action, "ack");
  }
  assert.equal(decide("done", "in_progress").action, "conflict");
  assert.equal(decide("todo", "done", { source: "another" }).action, "discard");
  assert.equal(decide("todo", "done", { pageId: "another" }).action, "discard");
  assert.equal(decide("todo", "unknown").action, "unsupported");
});
test("status, select and checkbox mappings distinguish Missed and Done", () => {
  assert.equal(readStatus("Missed", options), "missed");
  assert.deepEqual(choices, {
    todo: "To Do",
    in_progress: "Doing",
    missed: "Missed",
    done: "Done",
  });
  assert.deepEqual(statusChoices("select", [{ name: "Doing" }, { name: "Done" }]), {
    in_progress: "Doing",
    done: "Done",
  });
  assert.deepEqual(statusChoices("checkbox"), { todo: "To do", done: "Done" });
  assert.deepEqual(statusChoices("rich_text", options), {});
  const custom = [
    { name: "Working", inProgress: true, done: false },
    { name: "Submitted", done: true },
  ];
  assert.deepEqual(statusChoices("status", custom), { in_progress: "Working", done: "Submitted" });
  assert.equal(statusChoices("status", [...custom, ...options]).in_progress, "Doing");
});
test("a stale preview cannot undo status on live linked assignments", () => {
  const table = {
    headers: ["Name", "Due", "Status"],
    rows: [{ pageId, cells: ["Quiz", "2027-02-14", "Done"] }],
  };
  const before = { ...item, done: false, title: "Quiz", date: "2027-02-14" };
  const plan = reviewNotion(table, defaultMap(table.headers), [before], [], false);
  assert.equal(plan.sync.length, 0);
  assert.equal(plan.changes.length, 0);
  assert.equal(
    reviewNotion(table, defaultMap(table.headers), [], [], false).changes[0].entry.done,
    true
  );
});
test("automatic checks only query the mapped property, including custom status groups", async () => {
  const result = await fetchNotionTable(
    "db",
    "fake",
    async (url, opts) => {
      if (opts.method === "GET")
        return Response.json({
          properties: {
            Name: { type: "title" },
            Due: { type: "date" },
            Stage: {
              type: "status",
              status: {
                groups: [{ name: "In progress", option_ids: ["in"] }],
                options: [{ name: "Writing", id: "in" }],
              },
            },
          },
        });
      assert.deepEqual(new URL(url).searchParams.getAll("filter_properties"), ["Stage"]);
      return Response.json({
        results: [
          { id: pageId, properties: { Stage: { type: "status", status: { name: "Writing" } } } },
        ],
        has_more: false,
      });
    },
    (names, types) => defaultMap(names, types).status
  );
  assert.deepEqual(result.headers, ["Stage"]);
  assert.equal(readStatus(result.rows[0].cells[0], result.statuses[0]), "in_progress");
});
test("patch only status and sanitize errors, including read-only connections and rate limits", async () => {
  for (const [type, label, field] of [
    ["status", "Doing", { status: { name: "Doing" } }],
    ["select", "Missed", { select: { name: "Missed" } }],
    ["checkbox", "Done", { checkbox: true }],
    ["checkbox", "To do", { checkbox: false }],
  ]) {
    const result = await writeNotionStatus(
      "fake",
      pageId,
      "Stage",
      type,
      label,
      async (url, opts) => {
        assert.equal(url, "https://api.notion.com/v1/pages/" + pageId);
        assert.equal(opts.method, "PATCH");
        assert.equal(opts.redirect, "error");
        assert.deepEqual(JSON.parse(opts.body), { properties: { Stage: field } });
        return Response.json({});
      }
    );
    assert.ok(result.ok);
  }
  const denied = await writeNotionStatus("fake", pageId, "Stage", "status", "Done", async () =>
    Response.json({ message: "private details" }, { status: 403 })
  );
  assert.match(denied.error, /Update content/);
  assert.doesNotMatch(denied.error, /private details/);
  const busy = await writeNotionStatus(
    "fake",
    pageId,
    "Stage",
    "status",
    "Done",
    async () => new Response(null, { status: 429, headers: { "Retry-After": "34" } })
  );
  assert.equal(busy.retryAfter, 34);
  for (const [id, type] of [
    ["../bad", "status"],
    [pageId, "title"],
  ])
    await assert.rejects(
      () => writeNotionStatus("fake", id, "Stage", type, "Done", () => assert.fail()),
      /Invalid Notion target/
    );
});
