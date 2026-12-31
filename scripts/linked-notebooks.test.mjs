import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { identifyPlanner, pdfTemplates } from "../src/lib/planner-2027.ts";
import { nativeTemplates, notebookImage } from "../src/lib/notebook-designs.ts";
import {
  requestedNotebook,
  sourceNumber,
  sourcePositions,
  resolveLinks,
} from "../src/lib/notebook-navigation.ts";

const index = JSON.parse(
  readFileSync(new URL("../public/planner/index.json", import.meta.url))
).planners;
const editions = [
  ["bloom-2027", "2027 Bloom In Balance.pdf", 441, 595 / 841, 2],
  ["comprehensive-2027", "2027 Comprehensive Digital Planner jvW .pdf", 470, 1500 / 2014, 3],
  ["honey-2027", "2027 Sweet Honey Bee Planner.pdf", 450, 700 / 940, 2],
];

test("the shelf is the default even with a page number, while explicit links still open books", () => {
  const pick = (query) => requestedNotebook(new URLSearchParams(query));
  assert.equal(pick(""), null);
  assert.equal(pick("page=14"), null);
  assert.equal(pick("planner=example&page=14"), "example");
  assert.equal(pick("library=1&planner=example"), null);
});

test("PDF matching accepts the original and linked file names and rejects unrelated or mismatched editions", () => {
  for (const [id, name, n, aspect] of editions) {
    assert.equal(identifyPlanner(name, n, aspect), id);
    assert.equal(
      identifyPlanner(
        name.replace(/( jvW )?\.pdf/, "-Linked.pdf").replaceAll(" ", "-"),
        n,
        Number(aspect.toFixed(5))
      ),
      id
    );
    assert.equal(identifyPlanner("My notebook.pdf", n, aspect), undefined);
    assert.equal(identifyPlanner(name, n - 1, aspect), undefined);
    assert.equal(identifyPlanner(name, n, 1 / aspect), undefined);
    assert.equal(identifyPlanner(name.replace("2027", "2026"), n, aspect), undefined);
  }
});

test("insertions, moves, copies and deletions respect the printed destination, not its old position", () => {
  const sheet = (n, slot = n) => ({ slot, background: { kind: "source", sourcePage: n } });
  const inserted = { slot: 7, background: { kind: "template", templateId: "grid" } };
  const links = [{ page: 2 }, { page: 1 }, { page: 4 }];
  const sheets = [inserted, sheet(1, 5), sheet(2), sheet(1)];
  assert.equal(sourceNumber(inserted), undefined);
  assert.equal(sourceNumber(sheets[1]), 1);
  assert.deepEqual(resolveLinks(links, sourcePositions(sheets)), [{ page: 3 }, { page: 4 }]);
  assert.deepEqual(resolveLinks(links, sourcePositions(sheets.slice(0, 3))), [
    { page: 3 },
    { page: 2 },
  ]);
});

for (const [id, template] of Object.entries({ ...pdfTemplates, ...nativeTemplates })) {
  const entry = index.find((p) => p.template === id);
  const edition = editions.find((e) => e[0] === id);
  const count = entry?.pages ?? edition[2];
  test(id + " has bounded links and valid labels on every page", () => {
    const targets = new Set([1]);
    for (let page = 1; page <= count; page++) {
      const links = template.hotspots(page);
      assert.ok(links.length > 0);
      assert.doesNotMatch(template.label(page), /^Page |undefined/);
      if (entry) assert.match(notebookImage(entry.template, page), /^data:image\/svg\+xml/);
      for (const h of links) {
        targets.add(h.page);
        assert.ok(h.x >= 0 && h.y >= 0 && h.w > 0 && h.h > 0 && h.x + h.w <= 1 && h.y + h.h <= 1);
        assert.ok(Number.isInteger(h.page) && h.page >= 1 && h.page <= count);
        assert.equal(h.label, template.label(h.page));
      }
    }
    if (entry) assert.equal(targets.size, count);
  });
  if (template.undated) continue;
  test(
    id + " routes each day of 2027 to a unique, correctly labelled page from its month and week",
    () => {
      const months = template.hotspots(edition?.[4] ?? 1);
      const all = new Set();
      for (let i = 0; i < 365; i++) {
        const date = new Date(2027, 0, i + 1, 12);
        const name = date.toLocaleString("en-US", { month: "long" });
        const month = months.find((h) => h.label === name + " 2027");
        assert.ok(month, name);
        const page = template.today(date);
        assert.equal(template.label(page), name + " " + date.getDate() + ", 2027");
        const links = template.hotspots(month.page);
        assert.ok(
          links.some((h) => h.page === page),
          template.label(page)
        );
        if (edition) assert.ok(months.some((h) => h.page === page));
        const week = 1 + Math.floor((i + 4) / 7);
        const weeklyPage =
          id === "lavender-days-2027"
            ? 13 + week
            : id === "honey-2027"
              ? template.hotspots(page).find((h) => h.label.includes("Week"))?.page
              : links.find((h) => h.label === "Week " + week)?.page;
        assert.ok(weeklyPage, template.label(page));
        assert.ok(links.some((h) => h.page === weeklyPage));
        assert.ok(
          template.hotspots(weeklyPage).some((h) => h.page === page),
          template.label(page)
        );
        all.add(page);
      }
      assert.equal(all.size, 365);
    }
  );
}

test("links land under representative printed buttons and dates, including the sixth row in May", () => {
  function tap(id, page, x, y, width = 510, height = 685) {
    const t = pdfTemplates[id];
    return t
      .hotspots(page)
      .find(
        (h) =>
          h.x <= x / width && h.x + h.w >= x / width && h.y <= y / height && h.y + h.h >= y / height
      )?.label;
  }
  assert.equal(tap("bloom-2027", 8, 406, 155, 510, 721), "January 1, 2027");
  assert.equal(tap("bloom-2027", 2, 444, 39, 510, 721), "Quarter 4");
  assert.equal(tap("honey-2027", 4, 310, 210), "January 1, 2027");
  assert.equal(tap("honey-2027", 148, 95, 486), "May 31, 2027");
  assert.equal(tap("comprehensive-2027", 2, 190, 616), "Dotted");
  assert.equal(tap("comprehensive-2027", 7, 450, 358), "January 31, 2027");
  assert.equal(tap("comprehensive-2027", 72, 270, 571), "Week 1");
});
