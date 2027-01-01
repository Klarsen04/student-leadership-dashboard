import { randomUUID } from "node:crypto";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { partSize } from "@/lib/year/gallerySync";
import { planLimit, readPlans } from "@/lib/year/raPlans";
import type { Prisma } from "@prisma/client";

const scope = "raGallery";
const metaKey = "current";
const json = (data: unknown, status = 200) =>
  Response.json(data, { status, headers: { "Cache-Control": "private, no-store" } });
const conflict = () =>
  json({ error: "Gallery changed on another device. Reload before saving." }, 409);
type Db = Prisma.TransactionClient;
type Meta = { revision: string; parts: number; size?: number; name?: string };
const where = (userId: string, key: string) => ({ userId_scope_key: { userId, scope, key } });

async function owner(request: Request) {
  const id = (await getServerSession(authOptions))?.user?.id;
  return id && request.headers.get("X-Leadora-Account") === id ? id : null;
}

async function current(db: Db, userId: string): Promise<Meta> {
  const row = await db.userData.findUnique({ where: where(userId, metaKey) });
  return row ? JSON.parse(row.value) : { revision: "empty", parts: 0 };
}

// Part keys include a server-generated revision so a concurrent replacement
// can never mix two sets of images. Bound individual database values too.
async function readPart(db: Db, userId: string, revision: string, index: number) {
  const rows = await db.userData.findMany({
    where: { userId, scope, key: { startsWith: revision + "." + index + "." } },
    select: { value: true },
    orderBy: { key: "asc" },
  });
  return Buffer.concat(rows.map((row) => Buffer.from(row.value, "base64")));
}

export async function GET(request: Request) {
  const userId = await owner(request);
  if (!userId) return json({ error: "Sign in again to open the gallery." }, 401);
  const params = new URL(request.url).searchParams;
  const meta = await current(prisma, userId);
  if (!params.has("part")) return json(meta);
  const part = Number(params.get("part"));
  if (
    params.get("revision") !== meta.revision ||
    !Number.isInteger(part) ||
    part < 0 ||
    part >= meta.parts
  )
    return conflict();
  const bytes = await readPart(prisma, userId, meta.revision, part);
  if (!bytes.length) return conflict();
  return new Response(new Uint8Array(bytes), {
    headers: {
      "Content-Type": "application/octet-stream",
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

async function publish(db: Db, userId: string, meta: Meta) {
  const value = JSON.stringify(meta);
  await db.userData.upsert({
    where: where(userId, metaKey),
    create: { userId, scope, key: metaKey, value },
    update: { value },
  });
  await db.userData.deleteMany({
    where: {
      userId,
      scope,
      key: { not: metaKey },
      NOT: { key: { startsWith: meta.revision + "." } },
    },
  });
  return json(meta);
}

async function write(request: Request, remove: boolean) {
  const userId = await owner(request);
  if (!userId) return json({ error: "Sign in again to change your gallery." }, 401);
  const params = new URL(request.url).searchParams;
  const index = Number(params.get("part"));
  const parts = Number(params.get("parts"));
  let name = "";
  try {
    name = decodeURIComponent(request.headers.get("X-Gallery-Name") || "");
  } catch {
    return json({ error: "Invalid filename." }, 400);
  }
  if (
    !remove &&
    (!name ||
      name.length > 180 ||
      !Number.isInteger(index) ||
      index < 0 ||
      !Number.isInteger(parts) ||
      parts < 1 ||
      index >= parts ||
      parts > Math.ceil(planLimit / partSize))
  )
    return json({ error: "Invalid gallery upload." }, 400);
  if (Number(request.headers.get("content-length")) > partSize)
    return json({ error: "Gallery part too large." }, 413);
  const bytes = remove ? Buffer.alloc(0) : Buffer.from(await request.arrayBuffer());
  if (
    !remove &&
    (!bytes.length || bytes.length > partSize || (index < parts - 1 && bytes.length !== partSize))
  )
    return json({ error: "Incomplete gallery upload." }, 400);

  return prisma
    .$transaction(
      async (db) => {
        const active = await current(db, userId);
        if (active.revision !== params.get("revision")) return conflict();
        if (remove) return publish(db, userId, { revision: randomUUID(), parts: 0 });

        // Keep at most one unfinished upload per account. A retry starts at part
        // zero and clears any partial upload without touching the visible gallery.
        let upload: string = randomUUID();
        if (index === 0) {
          await db.userData.deleteMany({
            where: {
              userId,
              scope,
              key: { not: metaKey },
              NOT: { key: { startsWith: active.revision + "." } },
            },
          });
        } else {
          const pending = await db.userData.findUnique({ where: where(userId, "pending") });
          if (!pending) return conflict();
          const state = JSON.parse(pending.value);
          if (
            state.upload !== params.get("upload") ||
            state.next !== index ||
            state.parts !== parts ||
            state.name !== name
          )
            return conflict();
          upload = state.upload;
        }
        const chunks = [];
        for (let at = 0; at < bytes.length; at += 512 * 1024) {
          chunks.push({
            userId,
            scope,
            key: upload + "." + index + "." + chunks.length,
            value: bytes.subarray(at, at + 512 * 1024).toString("base64"),
          });
        }
        await db.userData.createMany({ data: chunks });
        if (index + 1 < parts) {
          const value = JSON.stringify({ upload, next: index + 1, parts, name });
          await db.userData.upsert({
            where: where(userId, "pending"),
            create: { userId, scope, key: "pending", value },
            update: { value },
          });
          return json({ upload });
        }
        const previous = [];
        for (let i = 0; i < index; i++) previous.push(await readPart(db, userId, upload, i));
        const file = Buffer.concat([...previous, bytes]);
        try {
          if (file.length !== index * partSize + bytes.length || file.length > planLimit)
            throw Error();
          readPlans(new TextDecoder("utf-8", { fatal: true }).decode(file));
        } catch {
          throw new InvalidGallery();
        }
        return publish(db, userId, { revision: upload, parts, name, size: file.length });
      },
      { timeout: 15000 }
    )
    .catch((error) => {
      if (error instanceof InvalidGallery) return json({ error: "Invalid RA gallery file." }, 400);
      if (error?.code === "P2002" || error?.code === "P2034") return conflict();
      return json({ error: "Could not save the gallery. Please retry." }, 500);
    });
}

class InvalidGallery extends Error {}
export const PUT = (request: Request) => write(request, false);
export const DELETE = (request: Request) => write(request, true);
