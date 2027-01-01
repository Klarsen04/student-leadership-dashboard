import test from "node:test";
import assert from "node:assert/strict";
import {
  draftKey,
  draftSource,
  readDraft,
  snapshot,
  expireDrafts,
} from "../src/lib/year/drafts.js";

function storage(value) {
  const rows = new Map([["key", value]]);
  return { getItem: (k) => rows.get(k), removeItem: (k) => rows.delete(k) };
}

test("scope drafts by owner, form and record, never by shared device alone", () => {
  const k = draftKey("one", "Assignment");
  assert.notEqual(k, draftKey("two", "Assignment"));
  assert.notEqual(k, draftKey("one", "RA duty"));
  assert.notEqual(k, draftKey("one", "Assignment", "existing"));
  assert.equal(draftKey(null, "Assignment"), null);
  assert.equal(draftKey("one", "Syllabus"), null);
});

test("restore incomplete fields, dates, recurrence, and notes but exclude uploads", () => {
  const form = new FormData();
  form.set("title", "");
  form.set("date", "2027-01-12");
  form.set("time", "23:30");
  form.set("until", "2027-01-13");
  form.set("end", "01:15");
  form.set("detail", "Bring keys");
  form.set("repeat", "Weekly");
  form.set("file", new Blob(["file content"]));
  const draft = snapshot(form, [2, 4], "");
  const loaded = readDraft(storage(JSON.stringify(draft)), "key");
  assert.deepEqual(loaded, draft);
  assert.equal(loaded.values.end, "01:15");
  assert.equal(loaded.values.title, "");
  assert.equal(loaded.values.file, undefined);
  assert.equal(loaded.done, false);
});

test("reject damaged drafts, remove old copies, detect newer saved fields", () => {
  const existing = { id: "work", title: "Paper", done: false };
  const key = draftSource(existing);
  assert.notEqual(key, draftSource({ ...existing, done: true }));
  assert.equal(key, draftSource({ ...existing, original: {} }));
  const old = storage(JSON.stringify({ saved: Date.now() - 8 * 86400000 }));
  assert.equal(readDraft(old, "key"), null);
  assert.equal(old.getItem("key"), undefined);
  for (const text of ["{", "false", '{"saved":1e99}', '{"values":{"file":1}}'])
    assert.equal(readDraft(storage(text), "key"), null);
});

test("clean up forgotten edits without reading a different account's drafts", () => {
  const mine = draftKey("one", "RA duty", "removed");
  const another = draftKey("two", "Assignment");
  const open = draftKey("one", "Assignment");
  const recent = snapshot(new FormData(), [], "");
  const expired = JSON.stringify({ ...recent, saved: Date.now() - 8 * 86400000 });
  const rows = new Map([
    [mine, expired],
    [another, expired],
    [open, JSON.stringify(recent)],
  ]);
  expireDrafts(
    {
      length: rows.size,
      key: (i) => [...rows.keys()][i],
      removeItem: (key) => rows.delete(key),
      getItem: (key) => {
        assert.notEqual(key, another);
        return rows.get(key);
      },
    },
    "one"
  );
  assert.deepEqual([...rows.keys()], [another, open]);
});

test("RA flyers survive draft restore without invalidating pre-flyer drafts", () => {
  const item = { id: "shift", title: "Program" };
  assert.equal(draftSource(item), JSON.stringify(["Program", ...Array(13).fill(""), false]));
  const form = new FormData();
  const flyer = "https://canva.link/example";
  form.set("flyer", flyer);
  const draft = snapshot(form, [], draftSource(item));
  assert.equal(readDraft(storage(JSON.stringify(draft)), "key").values.flyer, flyer);
  assert.notEqual(draft.source, draftSource({ ...item, flyer }));
});
