import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { z } from "zod";

const items = z
  .array(
    z.object({
      name: z.string().trim().min(1).max(80),
      quantity: z.number().positive().max(10000),
      unit: z.enum(["each", "teaspoon", "tablespoon", "cup", "slice", "ounce"]),
    })
  )
  .min(1)
  .max(100);

export async function POST(request: Request) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return Response.json({}, { status: 401 });
  if (request.headers.get("X-Leadora") !== "groceries") return Response.json({}, { status: 400 });
  const key = process.env.INSTACART_API_KEY;
  if (!key) return Response.json({ manual: true });
  const list = items.safeParse(await request.json().catch(() => null));
  if (!list.success)
    return Response.json(
      { error: "Check the items or shorten your list to 100." },
      { status: 400 }
    );
  try {
    const result = await fetch("https://connect.instacart.com/idp/v1/products/products_link", {
      method: "POST",
      headers: {
        Authorization: "Bearer " + key,
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify({
        title: "My weekly groceries",
        link_type: "shopping_list",
        line_items: list.data.map(({ name, quantity, unit }) => ({
          name,
          line_item_measurements: [{ quantity, unit }],
        })),
      }),
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(10000),
    });
    if (!result.ok) throw Error();
    const url = new URL((await result.json()).products_link_url);
    if (
      url.protocol !== "https:" ||
      !(url.hostname === "instacart.com" || url.hostname.endsWith(".instacart.com"))
    )
      throw Error();
    return Response.json({ url: url.href });
  } catch {
    return Response.json(
      { error: "Instacart couldn’t create the list. Copy it or try again." },
      { status: 502 }
    );
  }
}
