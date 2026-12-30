import type { Prisma } from "@prisma/client";

type Calendar = { id: string; name: string; tags?: Array<string | { name: string }> };
const tagName = (tag: string | { name: string }) => (typeof tag === "string" ? tag : tag.name);

// Categories in existing events and class schedules are names, not foreign keys.
// Reconcile every date and only the signed-in account in the same transaction
// that accepts the new list. Removing a category must never delete its events.
export async function reconcileCalendars(
  tx: Prisma.TransactionClient,
  userId: string,
  previous: string | undefined,
  value: string
) {
  const before: Calendar[] = previous
    ? JSON.parse(previous)
    : [{ id: "default", name: "Personal" }];
  const next: Calendar[] = JSON.parse(value);
  const home = next.find((c) => c.id === "default");
  if (!home || !Array.isArray(before)) return;
  const moves = new Map<string, string>();
  for (const old of before) {
    const newer = next.find((c) => c.id === old.id);
    const destination = newer?.name ?? home.name;
    if (newer) {
      const tags = new Set((newer.tags || []).map(tagName));
      const removed = (old.tags || []).map(tagName).filter((t) => !tags.has(t));
      if (removed.length)
        await tx.event.updateMany({
          where: { userId, category: old.name, role: { in: removed } },
          data: { role: "" },
        });
    }
    if (old.name !== destination) moves.set(old.name, destination);
  }
  if (!moves.size) return;
  // Group by stable IDs first, so swapping two names can't move a row twice.
  const events = await tx.event.findMany({
    where: { userId, category: { in: [...moves.keys()] } },
    select: { id: true, category: true },
  });
  for (const [from, to] of moves) {
    const ids = events.filter((e) => e.category === from).map((e) => e.id);
    for (let i = 0; i < ids.length; i += 400)
      await tx.event.updateMany({
        where: { userId, id: { in: ids.slice(i, i + 400) } },
        data: { category: to },
      });
  }
  for (const key of ["leadership-os-classes", "leadership-os-time-budget"]) {
    const where = { userId_scope_key: { userId, scope: "setting", key } };
    const doc = await tx.userData.findUnique({ where });
    if (!doc || doc.deletedAt) continue;
    const rows = JSON.parse(doc.value);
    if (!Array.isArray(rows)) continue;
    const updated = rows.map((row) => {
      const name = row.calendar || "Personal";
      return moves.has(name) ? { ...row, calendar: moves.get(name) } : row;
    });
    if (JSON.stringify(updated) !== doc.value)
      await tx.userData.update({ where, data: { value: JSON.stringify(updated) } });
  }
}
