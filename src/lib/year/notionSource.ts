type Property = {
  type: string;
  title?: { plain_text: string }[];
  rich_text?: { plain_text: string }[];
  date?: { start: string; end?: string };
  url?: string;
  status?: { name: string };
  checkbox?: boolean;
  number?: number | null;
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
      if (!v.date) return "";
      return v.date.end ? v.date.start + " → " + v.date.end : v.date.start;
    case "checkbox":
      return v.checkbox === true ? "Done" : v.checkbox === false ? "To do" : "";
    case "status":
      return v.status?.name || "";
    case "number":
      return String(v.number ?? "");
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

type Column = {
  type: string;
  status?: {
    options: { id: string; name: string }[];
    groups: { name: string; option_ids: string[] }[];
  };
};

// Use group membership even if the user renamed "Done" to "Turned in".
function statusOptions(column: Column) {
  if (!column.status) return [];
  const { groups, options } = column.status;
  return options.flatMap((option) => {
    const group = groups.find((g) => g.option_ids.includes(option.id))?.name;
    if (!group || !["To-do", "In progress", "Complete"].includes(group)) return [];
    return [{ name: option.name, done: group === "Complete", inProgress: group === "In progress" }];
  });
}

const supported = new Set([
  "title",
  "rich_text",
  "date",
  "url",
  "select",
  "multi_select",
  "checkbox",
  "status",
]);
function failure(status: number) {
  if (status === 429 || status === 529)
    return { status: 503, error: "Notion is busy. Try again shortly." };
  if (status === 401)
    return {
      status: 502,
      error: "Notion didn’t accept the connection token. Check it in the hosting settings.",
    };
  return {
    status: 502,
    error:
      "Check the data source ID and share the assignments database with the read-only Notion connection.",
  };
}

// Server only. Notion 2026-12-01 returns just the title unless filter_properties
// is supplied on every query. Discover columns before reading even the first row.
export async function fetchNotionTable(source: string, token: string, request = fetch) {
  const base = "https://api.notion.com/v1/data_sources/" + source;
  const read = (url: string, body?: object) =>
    request(url, {
      method: body ? "POST" : "GET",
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(12000),
      headers: {
        "Notion-Version": "2026-12-01",
        "Content-Type": "application/json",
        Authorization: "Bearer " + token,
      },
      body: body ? JSON.stringify(body) : undefined,
    });
  const schema = await read(base);
  if (!schema.ok) return failure(schema.status);
  const { properties }: { properties: Record<string, Column> } = await schema.json();
  const headers = Object.keys(properties).filter(
    (name) =>
      supported.has(properties[name].type) ||
      (properties[name].type === "number" && /^points$/i.test(name.trim()))
  );
  const types = headers.map((name) => properties[name].type);
  const statuses = headers.map((name) => statusOptions(properties[name]));
  const query = new URL(base + "/query");
  for (const name of headers) query.searchParams.append("filter_properties", name);

  const rows: { pageId: string; pageUrl?: string; cells: string[] }[] = [];
  let cursor: string | undefined;
  for (let batch = 0; batch < 15; batch++) {
    const response = await read(query.href, {
      result_type: "page",
      page_size: 100,
      start_cursor: cursor,
    });
    if (!response.ok) return failure(response.status);
    const data = await response.json();
    for (const page of data.results) {
      const props: Record<string, Property> = page.properties;
      if (!props || page.in_trash || page.archived) continue;
      const pageUrl = /^https:\/\/(?:[a-z0-9-]+\.)*notion\.(so|site)\//i.test(page.url)
        ? page.url
        : undefined;
      rows.push({
        pageId: page.id,
        pageUrl,
        cells: headers.map((h) => (props[h] ? cell(props[h]) : "")),
      });
    }
    if (!data.has_more) return { headers, types, statuses, rows };
    cursor = data.next_cursor;
    if (!cursor) break;
    await new Promise((resolve) => setTimeout(resolve, 350));
  }
  return { status: 422, error: "Use a CSV view with up to 1,500 rows." };
}
