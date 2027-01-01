// Original vector stationery. The drawing and the navigation use the same
// rectangles so they stay aligned on the shelf, at any zoom and in copies.
import type { Hotspot } from "./planner";
import type { PlannerTemplate } from "./planner-templates";

const themes = {
  "cornell-notebook": {
    title: "Cornell Notes",
    section: "Lecture",
    ink: "#4c416f",
    accent: "#daccf3",
    soft: "#f2eef9",
    tabs: [
      ["Notes", "Cues", "Lecture notes", "Summary"],
      ["Recall", "Question", "Answer from memory", "Missing details"],
      ["Examples", "Concept", "Worked example", "Where this applies"],
      ["Reflection", "Unclear points", "What I learned", "Ask next time"],
    ],
  },
  "assignment-notebook": {
    title: "Assignment Studio",
    section: "Project",
    ink: "#77433e",
    accent: "#f3cabb",
    soft: "#fff0e8",
    tabs: [
      ["Brief", "Deliverables", "Instructions", "Definition of done"],
      ["Plan", "Milestones", "Steps & due dates", "Next action"],
      ["Sources", "Citation", "Evidence & ideas", "How I will use this"],
      ["Checklist", "Rubric", "Final checks", "Submission receipt"],
    ],
  },
  "proof-notebook": {
    title: "Problem Sets",
    section: "Set",
    ink: "#385765",
    accent: "#c2e2ef",
    soft: "#edf8fa",
    tabs: [
      ["Problem", "Inputs", "Question & constraints", "Expected result"],
      ["Approach", "Assumptions", "Algorithm or proof", "Complexity"],
      ["Trace", "Step", "Working & intermediate values", "Edge cases"],
      ["Corrections", "Mistake", "Corrected solution", "Lesson learned"],
    ],
  },
  "research-notebook": {
    title: "Research Log",
    section: "Paper",
    ink: "#46644a",
    accent: "#cce6bd",
    soft: "#f2f8ee",
    tabs: [
      ["Citation", "Author & date", "Publication details", "Link or identifier"],
      ["Reading", "Page", "Evidence & quotations", "Core argument"],
      ["Critique", "Limitations", "Observations & questions", "Connections"],
      ["Synthesis", "Themes", "Ideas for my draft", "Further reading"],
    ],
  },
  "exam-notebook": {
    title: "Exam Review",
    section: "Topic",
    ink: "#785826",
    accent: "#f6d58c",
    soft: "#fff5de",
    tabs: [
      ["Scope", "Objective", "Key concepts", "What I need to learn"],
      ["Active recall", "Prompt", "Answer from memory", "Check against notes"],
      ["Practice", "Problem", "Timed practice", "Confidence"],
      ["Error log", "Missed step", "Correction", "Review again on"],
    ],
  },
  "lavender-days-2027": {
    title: "Lavender Days",
    section: "Month",
    ink: "#584575",
    accent: "#dfd2f6",
    soft: "#f5effc",
    tabs: [],
  },
  "lecture-notebook": {
    title: "Lecture notes",
    section: "Course",
    ink: "#305f62",
    accent: "#bde3d6",
    soft: "#e8f5ef",
    tabs: [
      ["Lecture", "Key questions", "Class notes", "In my own words"],
      ["Reading", "Source & pages", "Main ideas", "Connections to class"],
      ["Assignments", "Due dates", "Tasks & milestones", "Next step"],
      ["Exam prep", "Exam topics", "Practice questions", "What to review again"],
    ],
  },
  "ra-notebook": {
    title: "RA duty book",
    section: "Shift",
    ink: "#71435c",
    accent: "#f3c9da",
    soft: "#ffeff5",
    tabs: [
      ["Duty log", "Time & place", "Rounds & observations", "Handoff"],
      ["Programs", "Date & supplies", "Activity plan", "Attendance & feedback"],
      ["Check-ins", "When", "Conversation prompts", "Resources to share"],
      ["Follow-up", "By when", "Action items", "Next shift"],
    ],
  },
  "kitchen-notebook": {
    title: "In my kitchen",
    section: "Week",
    ink: "#784433",
    accent: "#f7c7a7",
    soft: "#fff0de",
    tabs: [
      ["Menu", "Day", "Breakfast, lunch & dinner", "Prep ahead"],
      ["Groceries", "Already have", "Shopping list", "Budget & total"],
      ["Recipe", "Ingredients", "Method", "Appliance, time & portions"],
      ["Leftovers", "Use by", "What to freeze or reheat", "Ideas for next week"],
    ],
  },
  "travel-notebook": {
    title: "Travel journal",
    section: "Trip",
    ink: "#344e77",
    accent: "#c3d9f9",
    soft: "#eaf3fe",
    tabs: [
      ["Itinerary", "Date & time", "Stops & activities", "Booking reminders"],
      ["Savings", "Target & dates", "Deposits & balance", "Next savings goal"],
      ["Packing", "Carry-on", "Packing list", "Before I leave"],
      ["Memories", "Places", "What I want to remember", "Next adventure"],
    ],
  },
};
type Theme = (typeof themes)[keyof typeof themes];
const calendar = themes["lavender-days-2027"];
const months =
  "January February March April May June July August September October November December".split(
    " "
  );
const weekdays = "Monday Tuesday Wednesday Thursday Friday Saturday Sunday".split(" ");
const sequence = (count: number) => Array.from({ length: count }, (_, i) => i);
const format = (n: number) => String(n).padStart(2, "0");
const monthStarts = months.map((_, m) => (Date.UTC(2027, m, 1) - Date.UTC(2027, 0, 1)) / 86400000);
const monthFor = (day: number) => monthStarts.filter((n) => n <= day).length - 1;
const dateTitle = (day: number) =>
  months[monthFor(day)] + " " + (day - monthStarts[monthFor(day)] + 1);
const weekOf = (day: number) => Math.floor((day + 4) / 7);
const weekTitle = (week: number) =>
  dateTitle(Math.max(0, week * 7 - 4)) + " to " + dateTitle(Math.min(364, week * 7 + 2));
const sectionTitle = (theme: Theme, section: number) => theme.section + " " + format(section + 1);
function title(theme: Theme, page: number) {
  if (page === 1) return theme === calendar ? "2027 at a glance" : theme.title;
  if (theme !== calendar)
    return sectionTitle(theme, Math.floor((page - 2) / 4)) + " · " + theme.tabs[(page - 2) % 4][0];
  if (page <= 13) return months[page - 2] + " 2027";
  if (page <= 66) return weekTitle(page - 14);
  return dateTitle(page - 67) + ", 2027";
}

function layout(theme: Theme, page: number, draw: boolean) {
  const { ink, accent, soft } = theme;
  const links: Hotspot[] = [];
  let svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1000" height="1300" viewBox="0 0 1000 1300" font-family="Arial, sans-serif" fill="${ink}">`;
  function box(x: number, y: number, w: number, h: number, color: string, r = 16) {
    if (draw)
      svg += `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${color}"/>`;
  }
  function text(
    x: number,
    y: number,
    value: string,
    size = 24,
    center = false,
    serif = false,
    color = ink
  ) {
    if (draw)
      svg += `<text x="${x}" y="${y}" text-anchor="${center ? "middle" : "start"}" font-family="${serif ? "Georgia, serif" : "Arial, sans-serif"}" font-size="${size}" fill="${color}">${value.replaceAll("&", "&amp;")}</text>`;
  }
  function hit(
    p: number,
    x: number,
    y: number,
    w: number,
    h: number,
    kind: Hotspot["kind"] = "chrome"
  ) {
    links.push({
      x: x / 1000,
      y: y / 1300,
      w: w / 1000,
      h: h / 1300,
      page: p,
      label: title(theme, p),
      kind,
    });
  }
  function tab(p: number, name: string, x: number, y: number, w: number, h: number) {
    box(x, y, w, h, page === p ? ink : accent, h / 2);
    text(x + w / 2, y + h / 2 + 8, name, 22, true, false, page === p ? "white" : ink);
    hit(p, x, y, w, h);
  }
  function bouquet() {
    if (!draw) return;
    svg +=
      '<g transform="translate(833 140)"><path d="M-7 62 Q-6 0 -86 -34 M-7 62 Q-3 5 12 -63 M-7 62 Q22 31 79 -9" fill="none" stroke="#708b74" stroke-width="5"/><path d="M-8 47Q-88 52 -94 10Q-39 3 -8 47 M0 52Q63 23 80 60Q44 85 0 52 M8 4Q43 0 49 -46Q12 -44 8 4" fill="#a6bba1"/>';
    for (const [x, y, c] of [
      [-80, -35, accent],
      [8, -70, "#ecac9d"],
      [81, -9, accent],
    ]) {
      svg += `<g transform="translate(${x} ${y})" fill="${c}">`;
      for (let a = 0; a < 360; a += 60)
        svg += `<ellipse cy="-20" rx="15" ry="22" transform="rotate(${a})"/>`;
      svg += '<circle r="13" fill="#efb849"/></g>';
    }
    svg += "</g>";
  }
  function ruled(
    x: number,
    y: number,
    w: number,
    h: number,
    name: string,
    rows: number,
    menu = false
  ) {
    box(x, y, w, h, soft);
    text(x + 24, y + 43, name, 27, false, true);
    for (let i = 0; i < rows; i++) {
      const top = y + 68 + ((h - 84) * i) / rows;
      box(x + 22, top + (h - 84) / rows - 4, w - 44, 1.5, accent);
      if (menu) text(x + 22, top + 32, weekdays[i], 23);
    }
  }
  box(0, 0, 1000, 1300, accent, 0);
  box(16, 16, 968, 1268, "#fffdf7", 28);
  bouquet();
  if (page === 1) {
    text(
      64,
      85,
      theme === calendar ? "L E A D O R A    /    2 0 2 7" : "L E A D O R A    /    I N D E X",
      21
    );
    text(60, 164, theme.title, 72, false, true);
    text(
      64,
      217,
      theme === calendar
        ? "Choose a month, then a week or a day."
        : "Choose a " + theme.section.toLowerCase() + " or jump straight to a section.",
      25
    );
    for (const i of sequence(12)) {
      const x = 55 + (i % 3) * 302,
        y = 265 + Math.floor(i / 3) * 242;
      box(x, y, 286, 222, soft);
      if (theme === calendar) {
        text(x + 24, y + 67, format(i + 1), 24);
        text(x + 24, y + 132, months[i], 40, false, true);
        box(x + 24, y + 168, 235, 3, accent);
        text(x + 245, y + 64, "↗", 28, true);
        hit(i + 2, x, y, 286, 222);
      } else {
        const start = 2 + i * 4;
        text(x + 20, y + 40, sectionTitle(theme, i), 30, false, true);
        hit(start, x, y, 286, 53);
        theme.tabs.forEach(([name], j) => {
          text(x + 21, y + 83 + 39 * j, name, 22);
          text(x + 254, y + 83 + 39 * j, "›", 26, true);
          hit(start + j, x, y + 53 + j * 39, 286, 39);
        });
      }
    }
  } else if (theme === calendar) {
    const day = page - 67;
    const week = page <= 13 ? weekOf(monthStarts[page - 2]) : page <= 66 ? page - 14 : weekOf(day);
    const m = page <= 13 ? page - 2 : monthFor(Math.max(0, day >= 0 ? day : week * 7 - 4));
    tab(1, "2027", 55, 52, 125, 54);
    tab(m + 2, months[m], 195, 52, 180, 54);
    tab(14 + week, "Week " + (week + 1), 390, 52, 155, 54);
    text(56, 191, title(theme, page), 52, false, true);
    months.forEach((month, i) => tab(2 + i, month.slice(0, 3), 54 + 75 * i, 234, 68, 55));
    if (page <= 13) {
      weekdays.forEach((w, i) => text(180 + i * 117, 365, w.slice(0, 3), 24, true));
      const start = monthStarts[m],
        offset = (start + 4) % 7;
      const count = (monthStarts[m + 1] ?? 365) - start;
      for (let row = 0; row < Math.ceil((count + offset) / 7); row++) {
        const y = 390 + row * 114;
        tab(14 + week + row, "W" + (week + row + 1), 33, y + 25, 81, 55);
        for (let col = 0; col < 7; col++) {
          const d = row * 7 + col - offset,
            x = 123 + col * 117;
          if (d < 0 || d >= count) continue;
          box(x, y, 110, 107, col >= 5 ? "#faeadf" : soft);
          text(x + 15, y + 38, String(d + 1), 28);
          hit(67 + start + d, x, y, 110, 107, "content");
        }
      }
      ruled(55, 1088, 887, 152, "This month", 2);
    } else if (page <= 66) {
      weekdays.forEach((w, i) => {
        const ordinal = week * 7 - 4 + i,
          y = 328 + i * 130;
        if (ordinal < 0 || ordinal >= 365) return;
        box(55, y, 890, 120, soft);
        text(79, y + 49, w, 28, false, true);
        text(79, y + 88, dateTitle(ordinal), 22);
        hit(67 + ordinal, 55, y, 225, 120);
        for (let j = 0; j < 2; j++) box(300, y + 48 + 45 * j, 619, 2, accent);
      });
    } else {
      ruled(55, 330, 430, 910, "My schedule", 17);
      ruled(505, 330, 440, 262, "Three priorities", 3);
      ruled(505, 612, 440, 318, "Tasks", 5);
      ruled(505, 950, 440, 290, "Notes & reflections", 4);
    }
  } else {
    const section = Math.floor((page - 2) / 4),
      view = (page - 2) % 4;
    const [name, left, right, bottom] = theme.tabs[view];
    tab(1, "Index", 55, 55, 126, 55);
    text(212, 93, sectionTitle(theme, section), 28);
    text(56, 192, name, 58, false, true);
    theme.tabs.forEach(([name], i) => tab(section * 4 + i + 2, name, 55 + i * 225, 235, 216, 62));
    const menu = name === "Menu";
    ruled(55, 330, 301, 650, left, menu ? 7 : 12, menu);
    ruled(373, 330, 569, 650, right, menu ? 7 : 12);
    ruled(55, 1000, 887, 235, bottom, 3);
  }
  return { links, svg: svg + "</svg>" };
}

export function notebookImage(id: string, page: number) {
  if (!Object.hasOwn(themes, id)) return;
  const theme = themes[id as keyof typeof themes];
  if (page < 1 || page > (theme === calendar ? 431 : 49)) return;
  return "data:image/svg+xml;charset=utf-8," + encodeURIComponent(layout(theme, page, true).svg);
}

export const nativeTemplates: Record<string, PlannerTemplate> = Object.fromEntries(
  Object.entries(themes).map(([id, theme]) => {
    const template: PlannerTemplate = {
      undated: theme !== calendar,
      label: (page) => title(theme, page),
      writeArea: { x: 0.03, y: 0.24, w: 0.94, h: 0.73 },
      today: (now) =>
        theme === calendar && now.getFullYear() === 2027
          ? 67 + monthStarts[now.getMonth()] + now.getDate() - 1
          : 1,
      hotspots: (page) => layout(theme, page, false).links,
    };
    return [id, template];
  })
);
