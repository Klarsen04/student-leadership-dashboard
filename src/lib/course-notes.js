export const journalSetting = {
  key: "course-notes-v1",
  fallback: [],
  revive: (raw) =>
    Array.isArray(raw)
      ? raw.filter(
          (x) =>
            x &&
            typeof x.id === "string" &&
            typeof x.course === "string" &&
            typeof x.body === "string" &&
            typeof x.title === "string" &&
            typeof x.date === "string"
        )
      : null,
};
export const courseName = (c) => [c.code, c.title].filter(Boolean).join(" · ");
const normalized = (s) => (s || "").toLowerCase().replace(/[^a-z0-9]/g, "");
export function groupCourses(courses, items, notes, query = "") {
  const q = query.toLowerCase().trim();
  const groups = new Map(
    courses.map((c) => [c.id, { ...c, name: courseName(c), entries: [], notes: [] }])
  );
  for (const x of items) {
    if (!["Assignment", "Class"].includes(x.kind)) continue;
    let group = groups.get(x.course);
    if (!group && x.notionCourse) {
      const name = normalized(x.notionCourse);
      const matches = courses.filter((c) =>
        [c.code, c.title, courseName(c)].some((v) => normalized(v) === name)
      );
      if (matches.length === 1) group = groups.get(matches[0].id);
    }
    if (!group) {
      const key = x.notionCourse ? "notion:" + normalized(x.notionCourse) : "unfiled";
      if (!groups.has(key))
        groups.set(key, {
          id: key,
          name: x.notionCourse || "Unfiled work",
          // The Notion label can survive deleting its course in Academics.
          // Retain the stable key for notes without inventing an active course.
          archived: true,
          unlinked: true,
          entries: [],
          notes: [],
        });
      group = groups.get(key);
    }
    group.entries.push(x);
  }
  for (const n of notes) {
    if (!groups.has(n.course))
      groups.set(n.course, {
        id: n.course,
        name: n.courseName || "Former course",
        archived: true,
        entries: [],
        notes: [],
      });
    const group = groups.get(n.course);
    if (
      [group.name, n.title, n.body, n.kind, n.entryTitle, n.date]
        .join(" ")
        .toLowerCase()
        .includes(q)
    )
      group.notes.push(n);
  }
  for (const group of groups.values()) {
    group.notes.sort((a, b) => b.date.localeCompare(a.date));
    group.entries.sort((a, b) => a.date.localeCompare(b.date));
  }
  return [...groups.values()].filter(
    (g) => !q || g.notes.length || g.name.toLowerCase().includes(q)
  );
}
export const reviewPrompts = {
  Lecture: "Main ideas\n\nWorked example\n\nQuestions for next class\n\nIn my own words\n",
  Assignment: "Requirements\n\nNext steps\n\nSources\n\nSubmission checklist\n",
  Exam: "Topics to recall\n\nPractice problems\n\nMistakes to revisit\n",
  Reading: "Source and pages\n\nKey argument\n\nEvidence\n\nConnections to class\n",
};
export function saveCourseNote(notes, n) {
  const note = { ...n, title: n.title.trim(), body: n.body.trim() };
  if (!note.course || !note.date || !note.title || (!note.body && !note.book))
    throw Error("Choose a course, title and date. Enter notes or attach a handwritten page.");
  const updated = [note, ...notes.filter((x) => x.id !== note.id)];
  if (new TextEncoder().encode(JSON.stringify(updated)).length > 1450000)
    throw Error("Notes are full. Shorten this note or export and remove older notes.");
  return updated;
}
export function exportCourse(group) {
  return [
    group.name,
    ...group.notes.map((n) =>
      [
        n.date + " · " + n.kind + " · " + n.title,
        n.entryTitle,
        n.body,
        n.book ? "Notebook: " + n.bookName + " · page " + n.page : "",
      ]
        .filter(Boolean)
        .join("\n")
    ),
  ].join("\n\n");
}
