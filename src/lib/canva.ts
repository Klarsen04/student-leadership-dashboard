import { createHash, randomBytes } from "node:crypto";
import { decode, encode } from "next-auth/jwt";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { designSummary, previewIssue } from "./year/canva";

const base = "https://api.canva.com/rest/v1/";
const key = "connection";
const scope = "canvaOAuth";
const credentials = z.object({
  access_token: z.string().min(1),
  refresh_token: z.string().min(1),
  expires_in: z.number().positive(),
});
const secret = () => process.env.NEXTAUTH_SECRET!;
const redirect = () => new URL("/api/year/canva", process.env.NEXTAUTH_URL!).href;
const vault = (userId: string) => ({ secret: secret(), salt: "canva:tokens:" + userId });
const flow = () => ({ secret: secret(), salt: "canva:authorization" });
const where = (userId: string) => ({ userId, scope, key });

export function configured() {
  return !!(
    process.env.CANVA_CLIENT_ID &&
    process.env.CANVA_CLIENT_SECRET &&
    process.env.NEXTAUTH_URL &&
    secret()
  );
}

export async function authorize(userId: string) {
  const verifier = randomBytes(64).toString("base64url");
  const state = randomBytes(32).toString("base64url");
  const cookie = await encode({ ...flow(), token: { userId, verifier, state }, maxAge: 600 });
  const query = new URLSearchParams({
    client_id: process.env.CANVA_CLIENT_ID!,
    redirect_uri: redirect(),
    scope: "design:meta:read",
    response_type: "code",
    code_challenge_method: "s256",
    code_challenge: createHash("sha256").update(verifier).digest("base64url"),
    state,
  });
  return { cookie, url: "https://www.canva.com/api/oauth/authorize?" + query };
}

async function oauth(path: string, params: Record<string, string>) {
  const auth = Buffer.from(process.env.CANVA_CLIENT_ID + ":" + process.env.CANVA_CLIENT_SECRET);
  return fetch(base + "oauth/" + path, {
    method: "POST",
    headers: {
      Authorization: "Basic " + auth.toString("base64"),
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: new URLSearchParams(params),
    redirect: "error",
    cache: "no-store",
    signal: AbortSignal.timeout(8000),
  });
}

export class Reconnect extends Error {}

async function exchange(userId: string, params: Record<string, string>) {
  const response = await oauth("token", params);
  if (response.status === 400 || response.status === 401) throw new Reconnect();
  if (!response.ok) throw Error();
  const { access_token, refresh_token, expires_in } = credentials.parse(await response.json());
  const token = {
    access: access_token,
    refresh: refresh_token,
    until: Date.now() + expires_in * 1000,
  };
  const value = await encode({ ...vault(userId), token, maxAge: 365 * 86400 });
  return { value: JSON.stringify({ encrypted: value }), access: token.access };
}

export async function connect(userId: string, cookie: string, params: URLSearchParams) {
  const pending = await decode({ ...flow(), token: cookie });
  const code = params.get("code");
  if (
    !pending ||
    pending.userId !== userId ||
    !code ||
    pending.state !== params.get("state") ||
    typeof pending.verifier !== "string"
  )
    throw Error();
  const { value } = await exchange(userId, {
    grant_type: "authorization_code",
    code,
    code_verifier: pending.verifier,
    redirect_uri: redirect(),
  });
  const id = where(userId);
  await prisma.userData.upsert({
    where: { userId_scope_key: id },
    create: { ...id, value },
    update: { value },
  });
}

async function read(userId: string, value: string) {
  const { encrypted, leaseUntil = 0 } = JSON.parse(value);
  const token = await decode({ ...vault(userId), token: encrypted }).catch(() => null);
  if (
    !token ||
    typeof token.access !== "string" ||
    typeof token.refresh !== "string" ||
    typeof token.until !== "number"
  )
    throw new Reconnect();
  return {
    access: token.access,
    refresh: token.refresh,
    until: token.until,
    encrypted,
    leaseUntil,
  };
}

export async function disconnect(userId: string) {
  const row = await prisma.userData.findFirst({ where: where(userId) });
  if (!row) return true;
  const removed = await prisma.userData.deleteMany({ where: { id: row.id, value: row.value } });
  if (!removed.count) throw Error();
  try {
    const token = await read(userId, row.value);
    return (await oauth("revoke", { token: token.refresh })).ok;
  } catch {
    return false;
  }
}

async function accessToken(userId: string) {
  const row = await prisma.userData.findFirst({ where: where(userId) });
  if (!row) return null;
  const token = await read(userId, row.value);
  if (token.until > Date.now() + 60000) return token.access;

  // Canva refresh tokens are single-use. Claim a short lease across server
  // instances and only finish if this connection hasn't been replaced.
  const now = Date.now();
  if (token.leaseUntil > now) throw Error();
  const leased = JSON.stringify({ encrypted: token.encrypted, leaseUntil: now + 20000 });
  const target = { id: row.id, value: leased };
  const claim = await prisma.userData.updateMany({
    where: { id: row.id, value: row.value },
    data: { value: leased },
  });
  if (!claim.count) throw Error();
  try {
    const next = await exchange(userId, {
      grant_type: "refresh_token",
      refresh_token: token.refresh,
    });
    const saved = await prisma.userData.updateMany({
      where: target,
      data: { value: next.value },
    });
    if (!saved.count) throw Error();
    return next.access;
  } catch (error) {
    await prisma.userData.updateMany({ where: target, data: { value: row.value } });
    throw error;
  }
}

async function designs(token: string, path: string, signal: AbortSignal) {
  const response = await fetch(base + "designs" + path, {
    headers: { Authorization: "Bearer " + token, "Cache-Control": "no-cache" },
    cache: "no-store",
    redirect: "error",
    signal,
  });
  if (response.status === 401) throw new Reconnect();
  return response;
}

export async function recentDesigns(userId: string, query: string) {
  const token = await accessToken(userId);
  if (!token) throw new Reconnect();
  const params = new URLSearchParams({ sort_by: "modified_descending", limit: "12" });
  if (query) params.set("query", query);
  const response = await designs(token, "?" + params, AbortSignal.timeout(9000));
  if (!response.ok) throw Error();
  const { items } = await response.json();
  return { items: items.map(designSummary).filter(Boolean) };
}

export async function previews(userId: string, ids: string[]) {
  const token = await accessToken(userId);
  if (!token) return { status: "disconnected" };
  const images: Record<string, string> = Object.create(null);
  const details: Record<string, { title?: string; updated?: number | null; issue?: string }> =
    Object.create(null);
  const unique = [...new Set(ids)];
  const signal = AbortSignal.timeout(9000);
  for (let i = 0; i < unique.length; i += 5) {
    await Promise.all(
      unique.slice(i, i + 5).map(async (id) => {
        try {
          const response = await designs(token, "/" + id, signal);
          if (!response.ok) {
            details[id] = { issue: previewIssue(response.status) };
            return;
          }
          const summary = designSummary((await response.json()).design);
          if (!summary || summary.id !== id) throw Error();
          const { title, updated, image } = summary;
          if (image) images[id] = image;
          details[id] = { title, updated, issue: image ? undefined : previewIssue(200) };
        } catch (error) {
          if (error instanceof Reconnect) throw error;
          details[id] = { issue: previewIssue(0) };
        }
      })
    );
  }
  return { status: "connected", images, details };
}
