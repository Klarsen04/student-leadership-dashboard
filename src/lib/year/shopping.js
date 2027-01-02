// Only the shopping rows travel to the account. Gallery pictures, Canva links
// and calendar records stay in their own feature.
export const shoppingLimit = 512 * 1024;
export const emptyShopping = () => ({ limits: { boards: 15000, programs: 35000 }, lists: [] });

function check(value) {
  if (!value) throw new Error("Check the shopping file, item values and product links.");
}

function label(value, max = 200) {
  check(typeof value === "string" && value.trim() && value.length <= max);
  return value.trim().replace(/\s+/g, " ");
}

function integer(value, max) {
  check(Number.isSafeInteger(value) && value >= 0 && value <= max);
  return value;
}

function productLink(raw) {
  check(typeof raw === "string" && raw.length <= 1500 && /^https:\/\//i.test(raw));
  const url = new URL(raw);
  check(
    !url.username &&
      !url.password &&
      !url.port &&
      /(^|\.)(target\.com|dollartree\.com|amazon\.com|amzn\.to)$/.test(url.hostname)
  );
  return url.href;
}

function normalizeList(list) {
  check(["boards", "programs"].includes(list.group));
  check(Array.isArray(list.items) && list.items.length && list.items.length <= 150);
  return {
    name: label(list.name),
    group: list.group,
    included: false,
    note: list.note ? label(list.note, 2000) : "",
    borrow: list.borrow ? label(list.borrow, 2000) : "",
    items: list.items.map((i) => ({
      name: label(i.name),
      pack: label(i.pack),
      url: productLink(i.url),
      store: label(i.store, 80),
      qty: integer(i.qty, 999),
      cents: integer(i.cents, 9999999),
      status: "need",
    })),
  };
}

function fromGallery(doc) {
  check(doc.format === "leadora-ra-v1" && Array.isArray(doc.plans));
  const rows = (items) =>
    items.map((i) => {
      check(typeof i.unitUSD === "number");
      return { ...i, name: i.product, cents: Math.round(i.unitUSD * 100) };
    });
  return doc.plans.flatMap((p) => {
    const s = p.shopping;
    if (!s?.items?.length) return [];
    const name = p.title.split(" · ").at(-1);
    const list = {
      name,
      group: p.type === "Program" ? "programs" : "boards",
      items: rows(s.items),
      note: s.note,
      borrow: s.checkOffice,
    };
    if (!s.optionalRetailMenuInstead?.length) return [list];
    return [
      list,
      {
        name: "Watch party • retail option",
        group: list.group,
        items: rows(s.optionalRetailMenuInstead),
      },
    ];
  });
}

function fromCalculator(raw) {
  // Capture JSON literals only. Never evaluate the imported page or load its resources.
  const match = raw.match(
    /\bconst\s+products\s*=\s*(\{[^\n]+?\})\s*,\s*plans\s*=\s*(\[[^\n]+?\])\s*,\s*\$\s*=/
  );
  check(match);
  const catalog = JSON.parse(match[1]);
  const plans = JSON.parse(match[2]);
  // The original HTML has no category field. Its two summary lists tell
  // us which codes are exclusive to programs (paper and tape are shared).
  const boardCodes = new Set(
    plans.filter((p) => /^Boards •/i.test(p.name)).flatMap((p) => Object.keys(p.items))
  );
  const programCodes = new Set(
    plans
      .filter((p) => /^Events •/i.test(p.name))
      .flatMap((p) => Object.keys(p.items))
      .filter((code) => !boardCodes.has(code))
  );
  return plans.map((p) => ({
    ...p,
    name: p.name.split(/\s+\/\s+/)[0],
    group:
      /^Events •/i.test(p.name) || Object.keys(p.items).some((k) => programCodes.has(k))
        ? "programs"
        : "boards",
    items: Object.entries(p.items).map(([code, qty]) => ({ ...catalog[code], qty })),
  }));
}

export function readShopping(raw) {
  if (raw.length > 6 * 1024 * 1024) throw new Error("Choose a file up to 6 MiB.");
  const lists = raw.trimStart().startsWith("{")
    ? fromGallery(JSON.parse(raw))
    : fromCalculator(raw);
  if (!lists.length)
    throw new Error(
      "No shopping lists found. Import the shopping calculator HTML or a gallery with materials."
    );
  return lists.map(normalizeList);
}

export function totals(lists, limit = 0) {
  let spent = 0,
    need = 0,
    owned = 0;
  for (const list of lists)
    for (const item of list.items) {
      const cost = item.qty * item.cents;
      if (item.status === "bought") spent += cost;
      else if (item.status === "have") owned += cost;
      else need += cost;
    }
  return { spent, need, owned, left: limit - spent - need };
}

export function budget(data, group) {
  const lists = data.lists
    .filter((l) => l.group === group)
    .map((l) => (l.included ? l : { ...l, items: l.items.filter((i) => i.status === "bought") }));
  return totals(lists, data.limits[group]);
}

export class ShoppingConflict extends Error {}

// Lists and rows are append-only. Edits compare just the field the user saw
// so another device can update a different row at the same time.
export function applyShopping(data, change) {
  const next = structuredClone(data);
  const { field, value, previous } = change;
  if (field === "import") {
    check(Array.isArray(value) && value.length && value.length <= 80);
    for (const input of value) {
      const list = normalizeList(input);
      list.items.push({
        name: "Other costs",
        pack: "Catering, tax or delivery",
        qty: 1,
        cents: 0,
        status: "need",
      });
      if (!next.lists.some((l) => l.name.toLowerCase() === list.name.toLowerCase()))
        next.lists.push(list);
    }
    check(next.lists.length <= 80);
    return next;
  }
  let target;
  let key = field;
  if (field === "limit") {
    check(["boards", "programs"].includes(change.group));
    target = next.limits;
    key = change.group;
    integer(value, 9999999);
  } else {
    const list = next.lists[integer(change.list, next.lists.length - 1)];
    if (change.name !== list.name) throw new ShoppingConflict("The list has changed.");
    if (field === "included") {
      check(typeof value === "boolean");
      target = list;
    } else {
      target = list.items[integer(change.row, list.items.length - 1)];
      if (field === "status") check(["need", "have", "bought"].includes(value));
      else if (field === "qty") integer(value, 999);
      else if (field === "cents") integer(value, 9999999);
      else throw new Error("Unknown shopping edit.");
    }
  }
  if (target[key] !== previous && target[key] !== value)
    throw new ShoppingConflict("That value changed on another device.");
  target[key] = value;
  return next;
}
