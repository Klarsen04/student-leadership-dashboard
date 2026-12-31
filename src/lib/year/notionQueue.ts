import { randomUUID } from "node:crypto";
import type { Item } from "./planner";
import type { Prisma } from "@prisma/client";

export const queueScope = "notion-status";
export const plannerKey = (userId: string) => ({ userId, scope: "year2027", key: "v1" });
export type Link = {
  id: string;
  kind: string;
  notionId?: string;
  notionStatus?: string;
  notionDone?: boolean;
  done?: boolean;
};
export type StoredItem = Item & { startISO: string; endISO: string };
export type Planner = { revision: string; data: { items: StoredItem[]; studyZone?: string } };
export type Pending = { pageId: string; source: string; status: string; change: string };

export function notionOwner(userId: string) {
  return !!(
    process.env.NOTION_TOKEN &&
    process.env.NOTION_DATA_SOURCE_ID &&
    userId === process.env.NOTION_OWNER_USER_ID
  );
}

export async function readPlanner(tx: Prisma.TransactionClient, userId: string) {
  const row = await tx.userData.findUnique({ where: { userId_scope_key: plannerKey(userId) } });
  if (!row) return null;
  return { doc: JSON.parse(row.value) as Planner, updatedAt: row.updatedAt };
}

// Record only explicit local changes, in the same transaction as the task.
export async function queueStatus(
  tx: Prisma.TransactionClient,
  userId: string,
  item: Link,
  status: string
) {
  if (!notionOwner(userId) || item.kind !== "Assignment" || !item.notionId) return;
  const identity = { userId, scope: queueScope, key: item.id };
  const pending: Pending = {
    pageId: item.notionId,
    source: process.env.NOTION_DATA_SOURCE_ID!,
    status,
    change: randomUUID(),
  };
  const value = JSON.stringify(pending);
  await tx.userData.upsert({
    where: { userId_scope_key: identity },
    create: { ...identity, value },
    update: { value },
  });
}
