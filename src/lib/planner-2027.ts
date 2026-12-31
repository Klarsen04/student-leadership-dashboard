// Navigation for flattened 2027 editions. Only the page geometry is shipped.
// The PDF itself stays in the owner's browser.
import type { Hotspot } from "./planner";
import type { PlannerTemplate } from "./planner-templates";

const editions = {
  "bloom-2027": { name: /bloom in balance/, pages: 441, aspect: 595 / 841 },
  "comprehensive-2027": { name: /comprehensive digital planner/, pages: 470, aspect: 1500 / 2014 },
  "honey-2027": { name: /sweet honey bee/, pages: 450, aspect: 700 / 940 },
};
type Edition = keyof typeof editions;

export function identifyPlanner(name: string, pages: number, aspect: number) {
  const title = name.toLowerCase().replace(/[^a-z0-9]+/g, " ");
  if (!/\b2027\b/.test(title)) return;
  return (Object.keys(editions) as Edition[]).find((key) => {
    const spec = editions[key];
    return spec.pages === pages && Math.abs(aspect - spec.aspect) < 0.0001 && spec.name.test(title);
  });
}

const months =
  "January February March April May June July August September October November December".split(
    " "
  );
const starts = months.map((_, m) => (Date.UTC(2027, m, 1) - Date.UTC(2027, 0, 1)) / 86400000);
const days = (m: number) => (starts[m + 1] ?? 365) - starts[m];
// Monday first. Jan 1 falls on Friday in the partial first week.
const weekOf = (ordinal: number) => Math.floor((ordinal + 4) / 7);
const lead = (m: number) => (starts[m] + 4) % 7;
const quarters = [7, 114, 222, 331];
const bloomMonths = [8, 45, 78, 115, 151, 187, 223, 260, 296, 332, 369, 404];
const bloomDays = [14, 50, 83, 121, 156, 192, 229, 265, 301, 338, 374, 410];
const bloomWeeks = bloomMonths.flatMap((p, m) =>
  Array.from({ length: bloomDays[m] - p - 1 }, (_, i) => p + i + 1)
);
const groups = [
  {
    page: 437,
    name: "Trackers",
    entries: [
      "Habit tracker",
      "Mood tracker",
      "Sleep tracker",
      "Hydration tracker",
      "Steps tracker",
    ],
  },
  {
    page: 443,
    name: "Finance",
    entries: ["Income tracker", "Expense tracker", "Bill tracker", "Finance overview"],
  },
  {
    page: 448,
    name: "Productivity",
    entries: ["Goal planner", "Time log", "10 minute planner", "Wheel of life"],
  },
  {
    page: 453,
    name: "Fitness",
    entries: [
      "Workout tracker",
      "Body measurements",
      "Cardio tracker",
      "Regular fitness",
      "31 day challenge",
    ],
  },
  {
    page: 459,
    name: "Others",
    entries: ["To do", "Monthly overview", "Book tracker", "Projects", "Checklist"],
  },
  { page: 465, name: "Notes", entries: ["Grid", "Lined", "Dotted", "Vertical", "Blank"] },
];

function createTemplate(key: Edition): PlannerTemplate {
  const bloom = key === "bloom-2027";
  const bee = key === "honey-2027";
  const monthly = months.map((_, m) =>
    bloom ? bloomMonths[m] : bee ? 4 + starts[m] + m * 6 : 7 + m
  );
  const daily = months.flatMap((_, m) =>
    Array.from(
      { length: days(m) },
      (_, i) => (bloom ? bloomDays[m] : bee ? monthly[m] + 6 : 72 + starts[m]) + i
    )
  );
  // Honey Bee prints five weekly sheets per month. The sixth row of May
  // and August belongs to the same week as the next month's first row.
  const weekly = (m: number, row: number) => {
    const w = weekOf(starts[m]) + row;
    if (bee) return row === 5 ? monthly[m + 1] + 1 : monthly[m] + 1 + row;
    return bloom ? bloomWeeks[w] : 19 + w;
  };
  const labels: Record<number, string> = {};
  const labelList = (p: number, list: string[]) =>
    list.forEach((s, i) => {
      labels[p + i] = s;
    });
  if (bloom) {
    labelList(1, [
      "Cover",
      "2027 Calendar",
      "Year at a glance",
      "Yearly focus",
      "Vision board",
      "Mood tracker",
    ]);
    quarters.forEach((p, i) => {
      labels[p] = "Quarter " + (i + 1);
    });
    labels[441] = "Year-end reflection";
  } else if (bee) {
    labelList(1, ["Cover", "2027 Calendar", "Vision board"]);
    labelList(441, [
      "Project planner",
      "Habit tracker",
      "Reading log",
      "Book review",
      "Body measurements",
      "Fitness goals",
      "Mood tracker",
      "Lined notes",
      "Grid notes",
      "Dotted notes",
    ]);
  } else {
    labelList(1, ["Cover", "Index", "2027 Calendar", "Long & short goals", "Key dates", "Finance"]);
    groups.forEach((g) => labelList(g.page, [g.name, ...g.entries]));
  }
  const weeks = new Map<number, number>();
  const dates = new Map<number, { m: number; day: number }>();
  months.forEach((name, m) => {
    labels[monthly[m]] = name + " 2027";
    const count = bee ? 5 : Math.ceil((days(m) + lead(m)) / 7);
    for (let row = 0; row < count; row++) {
      const p = weekly(m, row);
      const week = weekOf(starts[m]) + row;
      labels[p] = bee ? name + " · Week " + (row + 1) : "Week " + (week + 1);
      if (!bee || lead(m) + days(m) > row * 7) weeks.set(p, week);
    }
    for (let day = 1; day <= days(m); day++) {
      const p = daily[starts[m] + day - 1];
      dates.set(p, { m, day });
      labels[p] = name + " " + day + ", 2027";
    }
  });
  const label = (page: number) => labels[page] ?? "Page " + page;
  return {
    label,
    today(now) {
      return now.getFullYear() === 2027
        ? daily[starts[now.getMonth()] + now.getDate() - 1]
        : bee || bloom
          ? 2
          : 3;
    },
    writeArea: bloom
      ? { x: 0.025, y: 0.075, w: 0.91, h: 0.9 }
      : { x: 0.05, y: 0.05, w: 0.882, h: 0.92 },
    hotspots(page) {
      // Coordinates measured on 510-unit-wide renders. Never depend on screen size.
      const height = 510 / editions[key].aspect;
      const links: Hotspot[] = [];
      function link(
        target: number,
        x: number,
        y: number,
        w: number,
        h: number,
        kind: Hotspot["kind"] = "chrome"
      ) {
        if (!target) return;
        links.push({
          page: target,
          label: label(target),
          x: x / 510,
          y: y / height,
          w: w / 510,
          h: h / height,
          kind,
        });
      }
      function calendar(
        m: number,
        x: number,
        y: number,
        dx: number,
        dy: number,
        weekWidth: number
      ) {
        for (let i = 0; i < days(m); i++) {
          const cell = lead(m) + i;
          link(
            daily[starts[m] + i],
            x + (cell % 7) * dx,
            y + Math.floor(cell / 7) * dy,
            dx,
            dy,
            "content"
          );
        }
        if (weekWidth)
          for (let r = 0; r < Math.ceil((lead(m) + days(m)) / 7); r++) {
            link(weekly(m, r), x - weekWidth, y + r * dy, weekWidth, dy, "content");
          }
      }
      const m = monthly.indexOf(page);
      const date = dates.get(page);
      const week = weeks.get(page);
      const dayOfWeek = (i: number) => (week === undefined ? 0 : daily[week * 7 - 4 + i]);
      if (page === 1) {
        if (bloom || bee) {
          link(2, 0, 0, 510, height, "content");
          return links;
        }
        link(2, 0, 33, 470, height - 33, "content");
      }
      if (bloom) {
        [2, 3, 4, 5, 6, 441].forEach((p, i) => link(p, 35 + 23.5 * i, 24, 23, 30));
        quarters.forEach((p, i) => link(p, 356 + 25.5 * i, 24, 25, 30));
        monthly.forEach((p, i) => link(p, 481, 26 + 55.35 * i, 26, 55));
        if (page === 2)
          months.forEach((_, i) => {
            const x = 50 + (i % 3) * 147;
            const y = [108, 252, 398, 553][Math.floor(i / 3)];
            link(monthly[i], x - 16, y - 7, 132, 45);
            calendar(i, x, y + 40, 16.2, 15.65, 16);
          });
        if (page === 3)
          monthly.forEach((p, i) =>
            link(p, 39 + (i % 3) * 139, 99 + Math.floor(i / 3) * 146, 134, 28)
          );
        const q = quarters.indexOf(page);
        if (q >= 0)
          for (let i = 0; i < 3; i++) link(monthly[q * 3 + i], 53 + i * 133, 236, 132, 24);
        if (m >= 0) calendar(m, 333, 147, 16.25, 15.65, 16);
        if (week !== undefined) {
          for (let i = 0; i < 7; i++) link(dayOfWeek(i), 36, 93 + 85 * i, 108, 23, "content");
          link(monthly[starts.filter((s) => s <= week * 7).length - 1], 349, 55, 111, 32);
        }
        if (date) {
          link(monthly[date.m], 35, 54, 145, 32);
          link(weekly(date.m, Math.floor((lead(date.m) + date.day - 1) / 7)), 350, 54, 109, 32);
        }
      } else if (bee) {
        [2, 441, 442, 443, 445, 447].forEach((p, i) => link(p, 52 + i * 65, 0, 65, 33));
        monthly.forEach((p, i) => link(p, 476, 54 + i * 49.6, 27, 49.5));
        if (page === 2) {
          link(3, 187, 70, 136, 52);
          months.forEach((_, i) => {
            const x = 69 + (i % 3) * 131.6;
            const y = [150, 280, 411, 541][Math.floor(i / 3)];
            link(monthly[i], x, y - 13, 109, 42);
            calendar(i, x, y + 32, 15.6, 13.4, 0);
          });
        }
        if (page === 3) link(2, 160, 70, 190, 50);
        if (m >= 0) link(448, 291, 529, 154, 25, "content");
        if (m >= 0) {
          calendar(m, 69, 188, 54.3, 54.45, 30);
          link(2, 166, 74, 185, 49);
        }
        if (week !== undefined)
          for (let i = 0; i < 7; i++) link(dayOfWeek(i), 262, 195 + 62.7 * i, 32, 62.6, "content");
        const month = monthly.findIndex((p) => page > p && page <= p + 5);
        if (month >= 0) link(monthly[month], 174, 112, 150, 37);
        if (date) {
          link(monthly[date.m], 174, 112, 150, 37);
          link(weekly(date.m, Math.floor((lead(date.m) + date.day - 1) / 7)), 421, 33, 44, 39);
        }
        if (page === 443 || page === 444 || page === 445 || page === 446)
          link(page % 2 ? page + 1 : page - 1, 147, 70, 220, 53);
        if (page >= 448) link(page === 450 ? 448 : page + 1, 165, 70, 180, 53);
      } else {
        [437, 443, 448, 453, 459].forEach((p, i) => link(p, 289 + 33.2 * i, 1, 32, 31));
        [1, 2, ...monthly].forEach((p, i) => link(p, 476, 42 + 44.05 * i, 29, 44));
        if (page === 2) {
          [3, 4, 5, 6].forEach((p, i) =>
            link(p, [77, 166, 283, 374][i], 111, i === 1 ? 93 : 68, 29)
          );
          monthly.forEach((p, i) =>
            link(p, 74 + (i % 6) * 62.8, 204 + 30 * Math.floor(i / 6), 62, 27)
          );
          [453, 443, 448, 459].forEach((p, i) => {
            link(p, 55 + 106.5 * i, 281, 86, 26);
            const group = groups.find((g) => g.page === p)!;
            group.entries.forEach((_, j) => link(p + j + 1, 55 + 106.5 * i, 311 + 30 * j, 86, 24));
          });
          link(437, 55, 473, 406, 23);
          link(465, 55, 562, 406, 23);
          [466, 468, 467, 469, 470].forEach((p, i) => {
            link(438 + i, 54 + 84.4 * i, 518, 72, 22);
            link(p, 106 + 67.3 * i, 597, 35, 39);
          });
          link(3, 55, 68, 406, 22);
        }
        if (page === 3)
          months.forEach((_, i) => {
            const x = 68 + (i % 3) * 139.5;
            const y = [57, 195, 329, 464][Math.floor(i / 3)];
            link(monthly[i], x - 15, y, 118, 31);
            calendar(i, x, y + 31, 14.8, 14.8, 15);
          });
        if (page === 5)
          monthly.forEach((p, i) =>
            link(p, 54 + (i % 3) * 134, 74 + Math.floor(i / 3) * 150, 123, 26)
          );
        if (page === 6) monthly.forEach((p, i) => link(p, 52, 289 + 27.8 * i, 63, 26));
        if (m >= 0) calendar(m, 72.5, 72, 54.9, 69.25, 17);
        if (week !== undefined) {
          for (let i = 0; i < 7; i++) link(dayOfWeek(i), 55, 57 + 84.8 * i, 110, 28, "content");
          if (week < 52) link(page + 1, 361, 452, 94, 21);
          link(465, 330, 553, 64, 27);
        }
        if (date) {
          link(monthly[date.m], 262, 531, 117, 31);
          calendar(date.m, 276, 562, 14.75, 14.8, 15);
        }
        for (const g of groups) {
          if (page === g.page)
            g.entries.forEach((_, i) =>
              link(page + i + 1, 123, (g.entries.length === 4 ? 188 : 154) + 64 * i, 265, 52)
            );
          if (page > g.page && page <= g.page + g.entries.length) link(g.page, 22, 6, 109, 27);
        }
      }
      return links;
    },
  };
}

export const pdfTemplates = {
  "bloom-2027": createTemplate("bloom-2027"),
  "comprehensive-2027": createTemplate("comprehensive-2027"),
  "honey-2027": createTemplate("honey-2027"),
};
