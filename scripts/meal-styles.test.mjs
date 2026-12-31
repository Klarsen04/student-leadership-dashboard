import test from "node:test";
import assert from "node:assert/strict";
import {
  defaults,
  blankWeek,
  byId,
  styles,
  choices,
  shopping,
  generate,
} from "../src/lib/meals.js";

test("each meal style fills a week with matching dishes", () => {
  for (const style of Object.keys(styles)) {
    const p = { ...defaults, style };
    const ids = generate(p, blankWeek);
    assert.equal(ids.filter(Boolean).length, 21, style);
    ids.forEach((id, i) => {
      const r = byId.get(id);
      assert.ok(choices(p, i).includes(r));
      if (style === "freezer")
        assert.ok(Object.keys(r.ingredients).some((n) => n.startsWith("frozen ")));
      if (["quick", "budget"].includes(style)) assert.ok(r.minutes <= 15);
      if (style === "budget") assert.doesNotMatch(r.title, /ribs|steak/i);
      if (style === "variety") assert.ok(!r.ghana);
      if (style === "ghana") assert.ok(r.ghana);
    });
    if (style === "mixed") {
      assert.ok(ids.some((id) => !byId.get(id).ghana));
      assert.ok(ids.some((id) => byId.get(id).ghana));
    }
  }
});

test("saved Ghanaian-only preference, appliances, pantry and exclusions still apply", () => {
  const legacy = { ...defaults, ghana: true };
  delete legacy.style;
  assert.ok(generate(legacy, blankWeek).every((id) => byId.get(id).ghana));
  const steak = byId.get("steak-fried");
  const p = { ...defaults, strict: true, devices: [2], pantry: Object.keys(steak.ingredients) };
  assert.ok(choices(p, 1).includes(steak));
  assert.ok(!choices({ ...p, devices: [0] }, 1).includes(steak));
  assert.ok(!choices({ ...p, pantry: ["ready rice"] }, 1).includes(steak));
  assert.ok(!choices({ ...p, avoid: ["sirloin steak"] }, 1).includes(steak));
});

test("fried rice and wraps combine grocery quantities and skip pantry items", () => {
  const items = shopping(
    { ...defaults, pantry: ["ready rice"] },
    { ...blankWeek, plan: ["steak-fried", "steak-wrap", "chicken-fried"], portions: 2 }
  );
  assert.deepEqual(
    items.find((x) => x.name === "sirloin steak"),
    { name: "sirloin steak", quantity: 16, unit: "ounce" }
  );
  assert.equal(items.find((x) => x.name === "fully cooked chicken").quantity, 6);
  assert.ok(!items.some((x) => x.name === "ready rice"));
});
