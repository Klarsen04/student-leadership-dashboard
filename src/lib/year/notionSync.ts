import { randomUUID } from "node:crypto";
import { prisma } from "@/lib/prisma";
import { syncFields, readStatus, statusChoices, decideStatus } from "./notion";
import { fetchNotionTable, writeNotionStatus } from "./notionSource";
import { remoteDeadline, validZone } from "./autoStudy";
import { replanStudy, setStudyDeadline, writeStudyPlanner } from "./replanStudy";
import { queueScope, readPlanner, type Pending, type StoredItem } from "./notionQueue";

// Serialize remote operations across tabs, devices and serverless instances.
// An expired lease can be reclaimed after an interrupted request.
export async function syncStatuses(
  userId: string,
  source: string,
  token: string,
  zone?: string | null
) {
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
    return await reconcile(userId, source, token, lease, now, zone);
  } finally {
    await prisma.userData.deleteMany({ where: lease });
  }
}

type Result = {
  id: string;
  pageId: string;
  status: NonNullable<StoredItem["notionStatus"]>;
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
  start: number,
  zone?: string | null
) {
  const initial = await readPlanner(prisma, userId);
  const links = initial?.doc.data.items.filter((x) => x.kind === "Assignment" && x.notionId) || [];
  if (!links.length) return { updates: [] };
  const scope = { userId, scope: queueScope };
  const [outbox, tasks] = await Promise.all([
    prisma.userData.findMany({ where: scope }),
    prisma.task.findMany({
      where: { userId, id: { in: links.map((x) => x.id) } },
      select: { id: true, status: true, dueDate: true },
    }),
  ]);
  const pending = new Map(outbox.map((x) => [x.key, x.value]));
  const live = new Map(tasks.map((x) => [x.id, x.status]));
  const dates = new Map(tasks.map((x) => [x.id, x.dueDate?.toISOString()]));
  const moves = new Map<string, { pageId: string; next: string; baseline?: string }>();
  const table = await fetchNotionTable(source, token, fetch, syncFields);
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
    const next = remoteDeadline(row.cells[1], row.cells[2], item.notionDue, dates.get(item.id));
    if (next) moves.set(item.id, { pageId, next, baseline: item.notionDue });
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
      status: plan.status as Result["status"],
      label,
      queued,
      pull: plan.action === "conflict" || (plan.action === "pull" && !plan.preserve),
      sent: plan.action === "push",
    });
  }

  if (!results.length && !discard.length && !moves.size)
    return { updates: [], warning, retryAfter };
  // Network calls stay outside the transaction. Re-read the planner and queue
  // so another save during a slow request cannot lose notes or a newer edit.
  const outcome = await prisma.$transaction(
    async (tx) => {
      if (!(await tx.userData.count({ where: lease }))) return { updates: [], datesChanged: false };
      const current = await readPlanner(tx, userId);
      if (!current) return { updates: [], datesChanged: false };
      const latest = new Map(
        (await tx.userData.findMany({ where: scope })).map((x) => [x.key, x.value])
      );
      const items = new Map(current.doc.data.items.map((x) => [x.id, x]));
      const completed = discard.filter((id) => latest.get(id) === pending.get(id));
      const applied = [];
      const targets = new Set<string>();
      const studyZone = current.doc.data.studyZone || (zone && validZone(zone) ? zone : undefined);
      if (studyZone)
        for (const [id, move] of moves) {
          const item = items.get(id);
          const due = dates.get(id);
          if (
            !item ||
            !due ||
            item.kind !== "Assignment" ||
            item.notionId !== move.pageId ||
            item.notionDue !== move.baseline ||
            item.startISO !== due
          )
            continue;
          const date = new Date(move.next);
          if (move.next !== due) {
            const updated = await tx.task.updateMany({
              where: { userId, id, dueDate: new Date(due) },
              data: { dueDate: date },
            });
            if (!updated.count) continue;
          }
          current.doc.data.studyZone = studyZone;
          item.autoStudy = true;
          item.notionDue = move.next;
          setStudyDeadline(item, date, studyZone);
          targets.add(id);
        }
      const datesChanged = targets.size > 0;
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
            if (item.autoStudy && (live.get(item.id) === "done") !== item.done)
              targets.add(item.id);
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
      if (results.length || targets.size) {
        const study = await replanStudy(tx, userId, current.doc, targets);
        if (study.missed)
          warning ||= "Some study sessions couldn’t fit. Check your availability in Study.";
        await writeStudyPlanner(tx, userId, current);
      }
      return { updates: applied, datesChanged };
    },
    { timeout: 12000 }
  );
  return { ...outcome, warning, retryAfter };
}
