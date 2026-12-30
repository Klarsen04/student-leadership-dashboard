// Load all pages so a full semester does not hide later assignments.
export async function allTasks() {
  const items = [];
  for (let page = 1; ; page++) {
    const response = await fetch("/api/tasks?limit=100&page=" + page);
    if (!response.ok) throw new Error("Could not load tasks");
    const { tasks, total } = await response.json();
    items.push(...tasks);
    if (items.length >= total || !tasks.length) return items;
  }
}
