import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { fetchNotionTable } from "@/lib/year/notionSource";

const reply = (data: unknown, status = 200) =>
  Response.json(data, { status, headers: { "Cache-Control": "private, no-store" } });
export async function POST(req: Request) {
  const id = (await getServerSession(authOptions))?.user?.id;
  if (!id) return reply({}, 401);
  if (req.headers.get("X-Leadora") !== "assignments") return reply({}, 400);
  const token = process.env.NOTION_TOKEN,
    source = process.env.NOTION_DATA_SOURCE_ID;
  // A personal deployment must never expose its database to every registered account.
  if (!token || !source || id !== process.env.NOTION_OWNER_USER_ID)
    return reply({ setup: true, id });
  if (!/^[\da-f]{32}$/i.test(source.replaceAll("-", "")))
    return reply({ error: "Check the Notion data source ID." }, 400);
  try {
    const result = await fetchNotionTable(source, token);
    if ("error" in result) return reply({ error: result.error }, result.status);
    return reply(result);
  } catch {
    return reply({ error: "Couldn’t read Notion. Try again or use a CSV export." }, 502);
  }
}
