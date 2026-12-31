import { randomUUID } from "node:crypto";
import { prisma } from "@/lib/prisma";
import { defaultMap, readStatus, statusChoices, decideStatus } from "./notion";
import { fetchNotionTable, writeNotionStatus } from "./notionSource";
import { plannerKey, queueScope, readPlanner, type Pending } from "./notionQueue";

// Serialize remote operations across tabs, devices and serverless instances.
// An expired lease can be reclaimed after an interrupted request.
export async function syncStatuses(userId: string, source: string, token: string) {
  const initial = await readPlanner(prisma, userId);
  if (!initial?.doc.data.items.some((x) => x.kind === "Assignment" && x.notionId))
    return { updates: [] };
  const owner = { userId, scope: "notion-sync", key: "lease" };
  const lease = { ...owner, value: randomUUID() };
  const now = Date.now();
  const busy = { retryAfter: 3 };
  const held = await prisma.userData.findUnique({ where: { userId_scope_key: owner } });
  if (held) {
    if (held.updatedAt.getTime() > now - 60000) return busy;
    const acquired = await prisma.userData.updateMany({
      where: { ...owner, value: held.value },
      data: { value: lease.value },
    });
    if (!acquired.count) return busy;
  } else {
    try {
      await prisma.userData.create({ data: lease });
    } catch (error) {
      if ((error as { code?: string }).code === "P2002") return busy;
      throw error;
    }
  }
  try {
    return await reconcile(userId, source, token, lease, now);
  } finally {
    await prisma.userData.deleteMany({ where: lease });
  }
}

type Result = {
  id: string;
  pageId: string;
  status: string;
  label: string;
  pull: boolean;
  sent: boolean;
  queued?: string;
};
async function reconcile(
  userId: string,
  source: string,
  token: string,
  lease: { userId: string; scope: string; key: string; value: string },
  start: number
) {
  const initial = await readPlanner(prisma, userId);
  const links = initial?.doc.data.items.filter((x) => x.kind === "Assignment" && x.notionId) || [];
  if (!links.length) return { updates: [] };
  const scope = { userId, scope: queueScope };
  const [outbox, tasks] = await Promise.all([
    prisma.userData.findMany({ where: scope }),
    prisma.task.findMany({
      where: { userId, id: { in: links.map((x) => x.id) } },
      select: { id: true, status: true },
    }),
  ]);
  const pending = new Map(outbox.map((x) => [x.key, x.value]));
  const live = new Map(tasks.map((x) => [x.id, x.status]));
  const table = await fetchNotionTable(
    source,
    token,
    fetch,
    (names, types) => defaultMap(names, types).status
  );
  if ("error" in table) return { error: table.error };
  const [column] = table.headers,
    [type] = table.types,
    [options] = table.statuses;
  const choices = statusChoices(type, options);
  const rows = new Map(table.rows.map((r) => [r.pageId, r]));
  const byPage = new Map<string, number>();
  for (const link of links) byPage.set(link.notionId!, (byPage.get(link.notionId!) || 0) + 1);
  const results: Result[] = [];
  let warning = "",
    retryAfter = 0,
    writes = 0,
    stopWrites = false;
  const discard: string[] = [];
  for (const item of links) {
    const pageId = item.notionId!;
    const queued = pending.get(item.id);
    const edit: Pending | undefined = queued ? JSON.parse(queued) : undefined;
    const row = rows.get(pageId);
    if (!live.has(item.id) || !row || byPage.get(pageId) !== 1) {
      if (edit)
        warning ||=
          "A queued status needs a unique, accessible assignment in your connected Notion database.";
      continue;
    }
    let label = row.cells[0];
    const remote = readStatus(label, options);
    const plan = decideStatus(item, remote, edit, choices, source, type);
    if (plan.action === "skip") continue;
    if (plan.action === "discard") {
      discard.push(item.id);
      continue;
    }
    if (plan.action === "unsupported") {
      warning ||= "Saved in Leadora. Add a matching status option to Notion to finish syncing.";
      continue;
    }
    if (plan.action === "conflict")
      warning ||=
        "An assignment changed in both places. Leadora kept the Notion status. You can change it again here.";
    if (plan.action === "push") {
      if (stopWrites) continue;
      if (writes >= 5 || Date.now() - start > 25000) {
        retryAfter ||= 2;
        continue;
      }
      if (writes++) await new Promise((resolve) => setTimeout(resolve, 360));
      if (!(await prisma.userData.count({ where: { ...scope, key: item.id, value: queued } })))
        continue;
      const reply = await writeNotionStatus(token, row.pageId, column, type, plan.option!);
      if (!reply.ok) {
        warning = reply.error;
        retryAfter = reply.retryAfter || 0;
        stopWrites = true;
        continue;
      }
      label = plan.option!;
    }
    results.push({
      id: item.id,
      pageId,
      status: plan.status!,
      label,
      queued,
      pull: plan.action === "conflict" || (plan.action === "pull" && !plan.preserve),
      sent: plan.action === "push",
    });
  }

  if (!results.length && !discard.length) return { updates: [], warning, retryAfter };
  // Network calls stay outside the transaction. Re-read the planner and queue
  // so another save during a slow request cannot lose notes or a newer edit.
  const updates = await prisma.$transaction(
    async (tx) => {
      if (!(await tx.userData.count({ where: lease }))) return [];
      const current = await readPlanner(tx, userId);
      if (!current) return [];
      const latest = new Map(
        (await tx.userData.findMany({ where: scope })).map((x) => [x.key, x.value])
      );
      const items = new Map(current.doc.data.items.map((x) => [x.id, x]));
      const completed = discard.filter((id) => latest.get(id) === pending.get(id));
      const applied = [];
      const groups = new Map<string, string[]>();
      for (const result of results) {
        const item = items.get(result.id);
        if (!item || item.kind !== "Assignment" || item.notionId !== result.pageId) continue;
        const newer = latest.get(item.id) !== result.queued;
        if (newer && !result.sent) continue;
        if (result.queued && !newer) completed.push(item.id);
        item.notionStatus = result.status;
        item.notionDone = result.status === "done";
        if (!newer) {
          const status = result.status === "missed" ? "todo" : result.status;
          item.done = result.pull ? item.notionDone : live.get(item.id) === "done";
          if (result.pull) {
            const ids = groups.get(status) || [];
            ids.push(item.id);
            groups.set(status, ids);
          }
          applied.push({ pageId: result.pageId, label: result.label });
        }
      }
      if (completed.length)
        await tx.userData.deleteMany({ where: { ...scope, key: { in: completed } } });
      for (const [status, ids] of groups)
        await tx.task.updateMany({ where: { userId, id: { in: ids } }, data: { status } });
      if (results.length) {
        current.doc.revision = randomUUID();
        const saved = await tx.userData.updateMany({
          where: { ...plannerKey(userId), updatedAt: current.updatedAt },
          data: { value: JSON.stringify(current.doc) },
        });
        if (!saved.count) throw Error("Planner changed");
      }
      return applied;
    },
    { timeout: 12000 }
  );
  return { updates, warning, retryAfter };
}
