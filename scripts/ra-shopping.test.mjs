import test from "node:test";
import assert from "node:assert/strict";
import {
  readShopping,
  applyShopping,
  emptyShopping,
  budget,
  totals,
  ShoppingConflict,
} from "../src/lib/year/shopping.js";

const product = {
  name: "Paper",
  store: "Target",
  pack: "10 sheets",
  url: "https://www.target.com/p/paper",
  cents: 125,
};
const plans = [
  { name: "Display   /   Winter", items: { paper: 2 } },
  { name: "Boards • example", items: { paper: 1 } },
  { name: "Events • meal", items: { food: 1, paper: 1 } },
  { name: "Lunch", items: { food: 3 } },
];
const page =
  '<script>throw Error("never execute"); const products=' +
  JSON.stringify({ paper: product, food: { ...product, name: "Food" } }) +
  ", plans=" +
  JSON.stringify(plans) +
  ", $=window;</script>";
const source = {
  format: "leadora-ra-v1",
  plans: [
    {
      title: "Winter · Display",
      type: "Board",
      preview: "should not be sent",
      shopping: { items: [{ ...product, qty: 2, unitUSD: 1.25, product: "Paper" }] },
    },
  ],
};
const load = (data = emptyShopping(), value = readShopping(page)) =>
  applyShopping(data, { field: "import", value });
const change = (data, field, previous, value, row = 0) =>
  applyShopping(data, { field, previous, value, list: 0, row, name: "Display" });
test("calculator imports plain data only and separates budgets", () => {
  const d = load();
  assert.deepEqual(
    d.lists.map((l) => l.group),
    ["boards", "boards", "programs", "programs"]
  );
  assert.equal(d.lists[0].items[0].url, product.url);
  assert.equal(totals([d.lists[0]]).need, 250);
  assert.equal(budget(d, "boards").need, 0);
  assert.equal(budget(d, "programs").need, 0);
});
test("matching gallery and HTML imports preserve prior edits and omit artwork", () => {
  const d = change(
    load(emptyShopping(), readShopping(JSON.stringify(source))),
    "status",
    "need",
    "have"
  );
  assert.equal(JSON.stringify(d).includes("should not be sent"), false);
  const merged = load(d);
  assert.equal(merged.lists.length, 4);
  assert.equal(merged.lists[0].items[0].status, "have");
  assert.deepEqual(load(merged), merged);
});
test("optional retail shopping makes a separate program list", () => {
  const s = structuredClone(source);
  s.plans[0].type = "Program";
  s.plans[0].shopping.optionalRetailMenuInstead = s.plans[0].shopping.items;
  const lists = readShopping(JSON.stringify(s));
  assert.equal(lists.length, 2);
  assert.ok(lists.every((l) => l.group === "programs" && !l.included));
});
test("on-hand stock frees funds while paid items stay spent even in excluded lists", () => {
  const d = change(load(), "included", false, true);
  assert.equal(budget(d, "boards").left, 14750);
  const have = change(d, "status", "need", "have");
  assert.equal(budget(have, "boards").left, 15000);
  const paid = change(have, "status", "have", "bought");
  assert.deepEqual(budget(change(paid, "included", true, false), "boards"), {
    spent: 250,
    need: 0,
    owned: 0,
    left: 14750,
  });
  assert.equal(budget(paid, "programs").spent, 0);
  assert.equal(budget(d, "boards").need, 250);
});
test("cent totals, quantities, other costs and overage", () => {
  let d = change(load(), "included", false, true);
  d = change(d, "qty", 2, 3);
  d = change(d, "cents", 125, 199);
  d = change(d, "cents", 0, 4, 1);
  d = applyShopping(d, { field: "limit", group: "boards", previous: 15000, value: 600 });
  assert.equal(budget(d, "boards").left, -1);
  assert.equal(budget(change(d, "qty", 3, 0), "boards").need, 4);
});
test("same-value retries work and independent fields merge, stale edits are rejected", () => {
  const d = change(load(), "status", "need", "bought");
  assert.deepEqual(change(d, "status", "need", "bought"), d);
  assert.equal(change(d, "qty", 2, 1).lists[0].items[0].status, "bought");
  assert.throws(() => change(d, "status", "need", "have"), ShoppingConflict);
  assert.throws(
    () =>
      applyShopping(d, {
        list: 0,
        name: "Different",
        field: "included",
        value: true,
        previous: false,
      }),
    ShoppingConflict
  );
});
test("reject unsafe links, scripts, missing lists and invalid edits", () => {
  for (const url of [
    "javascript:void(0)",
    "http://www.target.com",
    "https://target.com.example.org/",
    "https://me@www.target.com/",
  ]) {
    const rows = readShopping(page);
    rows[0].items[0].url = url;
    assert.throws(() => load(emptyShopping(), rows));
  }
  for (const raw of [
    "<html>Hello</html>",
    page.replace('"cents":125', '"cents":alert(1)'),
    JSON.stringify({ format: "leadora-ra-v1", plans: [] }),
  ])
    assert.throws(() => readShopping(raw));
  const d = load();
  for (const qty of [-1, 1.5, 1000, "2"]) assert.throws(() => change(d, "qty", 2, qty));
  assert.throws(() => change(d, "status", "need", "wrong"));
  assert.throws(() => change(d, "name", "Paper", "x"));
});

test("program extras move from estimate to paid without changing the board budget", () => {
  const initial = load();
  const list = 3;
  const name = initial.lists[list].name;
  const row = initial.lists[list].items.length - 1;
  const edit = (doc, field, previous, value) =>
    applyShopping(doc, { list, name, row, field, previous, value });
  const adjusted = applyShopping(initial, {
    field: "limit",
    group: "boards",
    previous: 15000,
    value: 12000,
  });
  const active = edit(adjusted, "included", false, true);
  const quoted = edit(active, "cents", 0, 17580);
  const before = budget(quoted, "programs");
  assert.equal(before.need, 17580 + 3 * 125);
  const paid = edit(quoted, "status", "need", "bought");
  assert.equal(budget(paid, "programs").spent, 17580);
  assert.equal(budget(paid, "programs").left, before.left);
  assert.equal(budget(paid, "boards").left, 12000);
});
