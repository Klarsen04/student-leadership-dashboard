import assert from "node:assert/strict";
import test from "node:test";
import { canvaThumbnail, designId, withFlyer } from "../src/lib/year/canva.js";
import { planLimit, readPlans } from "../src/lib/year/raPlans.js";

const link = "https://www.canva.com/design/DA_123-abc/share/edit?utm_source=test";
const board = { type: "Board", title: "Garden", detail: "Board and door", preview: "YWJj" };
const program = {
  type: "Program",
  title: "Party",
  detail: "Games",
  alternate: true,
  dates: [],
  preview: "ZGVm",
};
const original = {
  format: "leadora-ra-v1",
  plans: [board, program, { ...program, title: "Party" }],
};
const file = new File([JSON.stringify(original)], "gallery.json");

test("use the design ID from Canva editor and view links only", () => {
  assert.equal(designId(link), "DA_123-abc");
  assert.equal(designId("https://canva.com/design/DA1/view"), "DA1");
  for (const url of [
    undefined,
    "https://canva.link/share",
    "https://www.canva.com/d/share",
    "https://www.canva.com.example.org/design/abc",
    "https://example.org/design/abc",
    "https://www.canva.com/design/a%2Fb",
    "http://www.canva.com/design/test",
  ]) {
    assert.equal(designId(url), null);
  }
});

test("only accept secure Canva thumbnails and keep the signed query intact", () => {
  const thumbnail = "https://document-export.canva.com/example/thumbnail/0001.png?sample=a%2Bb&v=2";
  assert.equal(canvaThumbnail(thumbnail), thumbnail);
  for (const value of [
    null,
    "data:image/png;base64,YWJj",
    "https://notcanva.com/test",
    "https://document-export.canva.com.other.example/test",
    "http://images.canva.com/test",
    "https://name@example.canva.com/test",
    "https://images.canva.com:1234/test",
  ]) {
    assert.equal(canvaThumbnail(value), null);
  }
});

test("linking and unlinking target the requested card even when titles match", async () => {
  const saved = await withFlyer(file, 2, link);
  assert.equal(saved.name, file.name);
  const copy = JSON.parse(await saved.text());
  assert.deepEqual(copy.plans, [board, program, { ...program, flyer: link }]);
  assert.equal(readPlans(await saved.text())[2].flyer, link);
  assert.deepEqual(JSON.parse(await (await withFlyer(saved, 2, "")).text()), original);
});

test("reject board changes and short links without changing the imported gallery", async () => {
  await assert.rejects(withFlyer(file, 0, link), /program/);
  await assert.rejects(withFlyer(file, 1, "https://canva.link/share"), /address/);
  assert.deepEqual(JSON.parse(await file.text()), original);
});

test("a gallery at the size limit keeps its original preview if a link would overflow", async () => {
  const doc = {
    format: "leadora-ra-v1",
    plans: Array.from({ length: 12 }, () => ({ ...program, preview: "YWJj".repeat(130000) })),
  };
  const remaining = planLimit - JSON.stringify(doc).length;
  doc.plans[0].preview += "YWJj".repeat(Math.floor(remaining / 4));
  const full = new File([JSON.stringify(doc)], "large.json");
  assert.ok(full.size <= planLimit && full.size > planLimit - 4);
  await assert.rejects(withFlyer(full, 0, link), /6 MiB/);
  const restored = readPlans(await full.text());
  assert.equal(restored[0].image.length, doc.plans[0].preview.length);
  assert.equal(restored[0].flyer, undefined);
});

test("a linked proposal keeps its dates and supplies the new URL to future calendar additions", async () => {
  const date = { program: true, date: "2027-02-08", time: "17:00", end: "18:00" };
  const doc = { ...original, plans: [{ ...program, dates: [date] }] };
  const scheduled = new File([JSON.stringify(doc)], "scheduled.json");
  const linked = await withFlyer(scheduled, 0, link);
  const [plan] = readPlans(await linked.text());
  assert.deepEqual(JSON.parse(await linked.text()).plans[0].dates, [date]);
  assert.equal(plan.items[0].flyer, link);
  assert.equal(plan.items[0].time, date.time);
});
