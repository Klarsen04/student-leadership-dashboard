import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";

const reply = (data: unknown, status = 200) =>
  Response.json(data, { status, headers: { "Cache-Control": "private, no-store" } });
type Property = {
  type: string;
  title?: { plain_text: string }[];
  rich_text?: { plain_text: string }[];
  date?: { start: string; end?: string };
  url?: string;
  select?: { name: string };
  multi_select?: { name: string }[];
};
function cell(v: Property) {
  switch (v.type) {
    case "title":
    case "rich_text":
      return (v[v.type] || [])
        .map((x) => x.plain_text)
        .join("")
        .slice(0, 1000);
    case "date":
      return v.date?.end || v.date?.start || "";
    case "url":
      return v.url || "";
    case "select":
      return v.select?.name || "";
    case "multi_select":
      return v.multi_select?.map((x) => x.name).join(", ") || "";
    default:
      return "";
  }
}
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
    const rows: { pageId: string; cells: string[] }[] = [];
    let headers: string[] = [];
    let cursor: string | undefined;
    for (let batch = 0; batch < 15; batch++) {
      const response = await fetch("https://api.notion.com/v1/data_sources/" + source + "/query", {
        method: "POST",
        cache: "no-store",
        redirect: "error",
        signal: AbortSignal.timeout(12000),
        headers: {
          "Notion-Version": "2026-12-01",
          "Content-Type": "application/json",
          Authorization: "Bearer " + token,
        },
        body: JSON.stringify({ page_size: 100, start_cursor: cursor }),
      });
      if (!response.ok)
        return reply(
          {
            error:
              response.status === 429
                ? "Notion is busy. Try again shortly."
                : "Check the connection, data source ID and read access to the assignments database.",
          },
          502
        );
      const data = await response.json();
      for (const page of data.results) {
        const props: Record<string, Property> = page.properties;
        if (!props || page.in_trash || page.archived) continue;
        if (!headers.length)
          headers = Object.keys(props).filter((name) =>
            ["title", "rich_text", "date", "url", "select", "multi_select"].includes(
              props[name].type
            )
          );
        rows.push({ pageId: page.id, cells: headers.map((h) => (props[h] ? cell(props[h]) : "")) });
      }
      if (!data.has_more) return reply({ headers, rows });
      cursor = data.next_cursor;
      if (!cursor) break;
      await new Promise((resolve) => setTimeout(resolve, 350));
    }
    return reply({ error: "Use a CSV view with up to 1,500 rows." }, 422);
  } catch {
    return reply({ error: "Couldn’t read Notion. Try again or use a CSV export." }, 502);
  }
}
