import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { applyShopping, emptyShopping, ShoppingConflict, shoppingLimit } from "@/lib/year/shopping";

const reply = (data: unknown, status = 200) =>
  Response.json(data, { status, headers: { "Cache-Control": "private, no-store" } });
const conflict = () =>
  reply({ error: "Another device changed this item. Check the latest values." }, 409);
const denied = () => reply({ error: "Sign in again to access your shopping lists." }, 401);

async function owner(request: Request) {
  const userId = (await getServerSession(authOptions))?.user?.id;
  return userId && request.headers.get("X-Leadora-Account") === userId
    ? { userId, scope: "raShopping", key: "v1" }
    : null;
}

export async function GET(request: Request) {
  const id = await owner(request);
  if (!id) return denied();
  const row = await prisma.userData.findUnique({ where: { userId_scope_key: id } });
  return reply(row ? JSON.parse(row.value) : emptyShopping());
}

export async function PATCH(request: Request) {
  const id = await owner(request);
  if (!id) return denied();
  const large = () => reply({ error: "Shopping lists exceed 512 KiB. Try a smaller import." }, 413);
  if (Number(request.headers.get("content-length")) > shoppingLimit) return large();
  const body = await request.text();
  if (Buffer.byteLength(body) > shoppingLimit) return large();
  for (let attempt = 0; attempt < 3; attempt++) {
    const row = await prisma.userData.findUnique({ where: { userId_scope_key: id } });
    let next;
    try {
      next = applyShopping(row ? JSON.parse(row.value) : emptyShopping(), JSON.parse(body));
    } catch (e) {
      if (e instanceof ShoppingConflict) return conflict();
      return reply({ error: "Check your list size, values and product links." }, 400);
    }
    const value = JSON.stringify(next);
    if (Buffer.byteLength(value) > shoppingLimit) return large();
    if (row?.value === value) return reply(next);
    // Compare and swap the snapshot we read. Reapply against newer rows
    // on a race, including simultaneous first uploads.
    if (row) {
      const saved = await prisma.userData.updateMany({
        where: { ...id, value: row.value },
        data: { value },
      });
      if (saved.count) return reply(next);
    } else {
      try {
        await prisma.userData.create({ data: { ...id, value } });
        return reply(next);
      } catch (error) {
        if (!(error instanceof Error && "code" in error && error.code === "P2002")) throw error;
      }
    }
  }
  return conflict();
}
