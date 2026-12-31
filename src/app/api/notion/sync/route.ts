import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { notionOwner } from "@/lib/year/notionQueue";
import { syncStatuses } from "@/lib/year/notionSync";

const reply = (data: unknown, status = 200) =>
  Response.json(data, { status, headers: { "Cache-Control": "private, no-store" } });

export async function POST(request: Request) {
  const userId = (await getServerSession(authOptions))?.user?.id;
  if (!userId) return reply({}, 401);
  if (request.headers.get("X-Leadora") !== "status-sync") return reply({}, 400);
  if (!notionOwner(userId)) return reply({}, 403);
  const source = process.env.NOTION_DATA_SOURCE_ID!;
  if (!/^[a-f0-9]{32}$/i.test(source.replaceAll("-", "")))
    return reply({ error: "Check your Notion data source ID." }, 400);
  try {
    return reply(
      await syncStatuses(
        userId,
        source,
        process.env.NOTION_TOKEN!,
        request.headers.get("X-Study-Zone")
      )
    );
  } catch {
    return reply(
      { error: "Notion sync is delayed. Leadora will retry saved changes automatically." },
      503
    );
  }
}
