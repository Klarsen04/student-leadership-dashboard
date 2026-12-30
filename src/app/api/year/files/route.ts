import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { z } from "zod";
export async function GET(request: Request) {
  const userId = (await getServerSession(authOptions))?.user?.id;
  const id = new URL(request.url).searchParams.get("id");
  if (!userId || !z.uuid().safeParse(id).success) return new Response(null, { status: 404 });
  const doc = await prisma.userData.findUnique({
    where: { userId_scope_key: { userId, scope: "year2027", key: "v1" } },
  });
  const info = doc && JSON.parse(doc.value).data.files.find((f: { id: string }) => f.id === id);
  if (!info) return new Response(null, { status: 404 });
  const chunks = await prisma.userData.findMany({
    where: { userId, scope: "yearFile", key: { startsWith: id + "." } },
    select: { value: true },
    orderBy: { key: "asc" },
  });
  if (!chunks.length) return new Response(null, { status: 404 });
  const buffer = Buffer.concat(chunks.map((x) => Buffer.from(x.value, "base64")));
  return new Response(new Uint8Array(buffer), {
    headers: {
      "Content-Type": "application/octet-stream",
      "Content-Disposition":
        "attachment; filename*=UTF-8''" + encodeURIComponent(info.title).replace(/'/g, "%27"),
      "Cache-Control": "no-store, private",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
