import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { z } from "zod";
import { authOptions } from "@/lib/auth";
import {
  authorize,
  configured,
  connect,
  disconnect,
  previews,
  recentDesigns,
  Reconnect,
} from "@/lib/canva";

const cookieName = "leadora-canva-flow";
const cookie = () => ({
  path: "/api/year/canva",
  httpOnly: true,
  sameSite: "lax" as const,
  secure: process.env.NEXTAUTH_URL?.startsWith("https:"),
});
const headers = { "Cache-Control": "private, no-store", "Referrer-Policy": "no-referrer" };
const json = (body: unknown, status = 200) => NextResponse.json(body, { status, headers });
const input = z.discriminatedUnion("action", [
  z.object({ action: z.literal("connect") }),
  z.object({ action: z.literal("disconnect") }),
  z.object({ action: z.literal("recent"), query: z.string().trim().max(255) }),
  z.object({
    action: z.literal("previews"),
    ids: z.array(z.string().regex(/^[\w-]{1,128}$/)).max(40),
  }),
]);

export async function POST(request: NextRequest) {
  const owner = (await getServerSession(authOptions))?.user?.id;
  if (!owner || request.headers.get("X-Leadora-Account") !== owner) return json({}, 401);
  const body = input.safeParse(await request.json().catch(() => null));
  if (!body.success) return json({}, 400);
  try {
    if (body.data.action === "disconnect") {
      return json({ status: "disconnected", revoked: await disconnect(owner) });
    }
    if (!configured()) return json({ status: "unconfigured" });
    if (body.data.action === "connect") {
      const { url, cookie: flow } = await authorize(owner);
      const response = json({ url });
      response.cookies.set(cookieName, flow, { ...cookie(), maxAge: 600 });
      return response;
    }
    if (body.data.action === "recent") return json(await recentDesigns(owner, body.data.query));
    return json(await previews(owner, body.data.ids));
  } catch (error) {
    return error instanceof Reconnect ? json({ status: "reconnect" }) : json({}, 503);
  }
}

export async function GET(request: NextRequest) {
  if (!configured()) return json({}, 404);
  const owner = (await getServerSession(authOptions))?.user?.id;
  const flow = request.cookies.get(cookieName)?.value;
  const back = new URL("/year?section=RA%20duties", process.env.NEXTAUTH_URL!);
  try {
    if (!owner || !flow) throw Error();
    await connect(owner, flow, request.nextUrl.searchParams);
    back.searchParams.set("canva", "connected");
  } catch {
    back.searchParams.set("canva", "failed");
  }
  const response = NextResponse.redirect(back, { status: 303, headers });
  response.cookies.set(cookieName, "", { ...cookie(), maxAge: 0 });
  return response;
}
