import test from "node:test";
import assert from "node:assert/strict";
import {
  accountGallery,
  appendDesigns,
  previewFile,
  removeGallery,
  saveGallery,
  partSize,
} from "../src/lib/year/gallerySync.js";
import { planLimit } from "../src/lib/year/raPlans.js";

const program = {
  type: "Program",
  title: "Games",
  alternate: true,
  detail: "Try a new game.",
  preview: "YWJj",
  flyer: "https://www.canva.com/d/example",
  dates: [],
};
const board = {
  type: "Board",
  title: "Garden",
  detail: "Board and door",
  preview: "ZGVm",
  dates: [{ date: "2027-04-01", label: "Setup" }],
};
const raw = JSON.stringify({ format: "leadora-ra-v1", plans: [program, board] });

test("an upload keeps previews, Canva URLs, alternatives and optional dates intact across devices", async (t) => {
  // Split a multi-byte character at the transport boundary.
  const prefix = raw.indexOf("Games");
  const content = " ".repeat(partSize - prefix - 1) + raw.replace("Games", "🎲");
  const file = new File([content], "Spring & summer.json");
  const parts = [];
  const meta = { name: file.name, revision: "saved", size: file.size, parts: 2 };
  t.mock.method(globalThis, "fetch", async (path, options) => {
    assert.equal(options.headers["X-Leadora-Account"], "owner");
    assert.equal(options.cache, "no-store");
    const query = new URL(path, "http://localhost").searchParams;
    if (options.method === "PUT") {
      assert.equal(query.get("revision"), "empty");
      assert.equal(query.get("upload"), parts.length ? "upload-id" : "");
      assert.equal(decodeURIComponent(options.headers["X-Gallery-Name"]), file.name);
      parts.push(await options.body.arrayBuffer());
      return Response.json(parts.length === 1 ? { upload: "upload-id" } : meta);
    }
    if (!query.has("part")) return Response.json(meta);
    assert.equal(query.get("revision"), "saved");
    return new Response(parts[Number(query.get("part"))]);
  });
  assert.equal(await saveGallery("owner", "empty", file), "saved");
  assert.equal(parts.length, 2);
  const loaded = await accountGallery("owner");
  assert.equal(await loaded.gallery.file.text(), content);
  assert.deepEqual(loaded.gallery.plans, (await previewFile(file)).plans);
  assert.equal(loaded.gallery.plans[0].items.length, 0);
  assert.equal(loaded.gallery.plans[0].title, "🎲");
  assert.equal(loaded.gallery.plans[0].flyer, program.flyer);
  assert.equal(loaded.gallery.plans[1].image, board.preview);
});

test("unchanged and removed galleries only request metadata", async (t) => {
  const fetch = t.mock.method(globalThis, "fetch", async () =>
    Response.json({ revision: "new", parts: 0 })
  );
  assert.equal(await accountGallery("owner", "new"), undefined);
  assert.deepEqual(await accountGallery("owner", "old"), { revision: "new", gallery: null });
  assert.equal(fetch.mock.callCount(), 2);
});

test("a failed upload stops immediately, with no automatic overwrite or deletion", async (t) => {
  const fetch = t.mock.method(globalThis, "fetch", async () =>
    Response.json({ error: "Reload" }, { status: 409 })
  );
  await assert.rejects(
    saveGallery("owner", "stale", new File(["a".repeat(partSize + 100)], "a")),
    /Reload/
  );
  assert.equal(fetch.mock.callCount(), 1);
  await assert.rejects(removeGallery("owner", "stale"), /Reload/);
  assert.equal(fetch.mock.calls[1].arguments[1].method, "DELETE");
  await assert.rejects(accountGallery(""), /Sign in/);
  assert.equal(fetch.mock.callCount(), 2);
});

test("invalid and oversized files are rejected before sync", async () => {
  await assert.rejects(previewFile(new File(["bad"], "oops.json")), /valid titles/);
  await assert.rejects(previewFile({ size: planLimit + 1 }), /6 MiB/);
});

test("never show an incomplete gallery as saved", async (t) => {
  t.mock.method(globalThis, "fetch", async (path) =>
    path.includes("?")
      ? new Response(raw)
      : Response.json({ revision: "new", name: "example.json", parts: 1, size: 10000 })
  );
  await assert.rejects(accountGallery("owner"), /Incomplete/);
});

test("a full 6 MiB gallery preserves all seven boards and five flyers across three parts", async (t) => {
  const plans = Array.from({ length: 12 }, (_, i) => ({
    ...(i < 7 ? board : program),
    title: "Design " + i,
    preview: "YWJj".repeat(125000),
  }));
  const content = JSON.stringify({ format: "leadora-ra-v1", plans }).padEnd(planLimit, " ");
  const file = new File([content], "full.json");
  const parts = [];
  const meta = { name: file.name, revision: "saved", size: planLimit, parts: 3 };
  t.mock.method(globalThis, "fetch", async (path, options) => {
    const query = new URL(path, "http://localhost").searchParams;
    if (options.method === "PUT") {
      assert.equal(query.get("parts"), "3");
      assert.equal(query.get("part"), String(parts.length));
      assert.equal(query.get("upload"), parts.length ? "pending" : "");
      assert.equal(options.body.size, partSize);
      parts.push(options.body);
      return Response.json(parts.length === 3 ? meta : { upload: "pending" });
    }
    if (!query.has("part")) return Response.json(meta);
    return new Response(parts[Number(query.get("part"))]);
  });
  assert.equal(file.size, planLimit);
  assert.equal(await saveGallery("owner", "old", file), "saved");
  const { gallery } = await accountGallery("owner", "old");
  assert.equal(gallery.plans.length, 12);
  assert.ok((await gallery.file.text()) === content);
});

function gallery(plans, fields = {}) {
  const content = JSON.stringify({ format: "leadora-ra-v1", plans, ...fields });
  return previewFile(new File([content], "designs.json"));
}

test("adding designs keeps saved Canva links, previews, dates and extra fields intact", async () => {
  const saved = { ...program, flyer: "https://www.canva.com/design/saved/edit" };
  const current = await gallery([saved, board], { versionNote: "keep me" });
  const option = { ...board, title: "Garden party", alternate: true, dates: [] };
  const otherType = { ...program, title: board.title };
  const incoming = await gallery([
    { ...program, title: "  GAMES ", preview: "ZGVm" },
    { ...board, detail: "older text", dates: [] },
    option,
    { ...option, title: "Garden   Party" },
    otherType,
  ]);
  const next = await appendDesigns(current, incoming);
  assert.deepEqual(JSON.parse(await next.file.text()), {
    format: "leadora-ra-v1",
    plans: [saved, board, option, otherType],
    versionNote: "keep me",
  });
  assert.equal(next.plans[2].items.length, 0);
  assert.equal(next.plans[2].alternate, true);
  assert.equal(await appendDesigns(next, incoming), next);
  assert.equal(current.plans.length, 2);
});

test("combined count and byte limits reject the whole addition without removing matches", async () => {
  const boards = Array.from({ length: 40 }, (_, i) => ({ ...board, title: "Design " + i }));
  const full = await gallery(boards);
  assert.equal(await appendDesigns(full, await gallery([boards[0]])), full);
  await assert.rejects(appendDesigns(full, await gallery([board])), /40/);
  const large = await gallery(
    boards.slice(0, 9).map((entry) => ({ ...entry, preview: "YWJj".repeat(174000) }))
  );
  await assert.rejects(
    appendDesigns(large, await gallery([{ ...board, preview: "YWJj".repeat(10000) }])),
    /6 MiB/
  );
  assert.equal(large.plans.length, 9);
});

test("retrying against another device's revision preserves its changes and saves only new designs", async (t) => {
  const original = await gallery([program]);
  const incoming = await gallery([program, board]);
  const remote = { ...program, flyer: "https://www.canva.com/design/new/edit" };
  const other = { ...board, title: "Another design" };
  const latest = await gallery([remote, other]);
  let file = latest.file;
  let revision = "remote";
  t.mock.method(globalThis, "fetch", async (path, options) => {
    const params = new URL(path, "http://localhost").searchParams;
    if (options.method === "PUT") {
      if (params.get("revision") !== revision) {
        return Response.json({ error: "Reload" }, { status: 409 });
      }
      file = new File([options.body], "merged.json");
      revision = "merged";
      return Response.json({ revision });
    }
    if (params.has("part")) return new Response(file);
    return Response.json({ revision, name: file.name, parts: 1, size: file.size });
  });
  const stale = await appendDesigns(original, incoming);
  await assert.rejects(saveGallery("owner", "old", stale.file), /Reload/);
  const updated = await accountGallery("owner", "old");
  const next = await appendDesigns(updated.gallery, incoming);
  await saveGallery("owner", updated.revision, next.file);
  const second = await accountGallery("owner", "remote");
  assert.deepEqual(JSON.parse(await second.gallery.file.text()).plans, [remote, other, board]);
});
