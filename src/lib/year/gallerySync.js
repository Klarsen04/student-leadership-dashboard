import { planLimit, readPlans } from "./raPlans.js";

// Keep each request and response comfortably below the hosting body limit.
export const partSize = 2 * 1024 * 1024;
const endpoint = "/api/year/gallery";

async function request(owner, query = "", options = {}) {
  if (!owner) throw new Error("Sign in to sync your gallery.");
  const response = await fetch(endpoint + query, {
    cache: "no-store",
    ...options,
    headers: { "X-Leadora-Account": owner, ...options.headers },
  });
  if (!response.ok) {
    const problem = await response.json().catch(() => null);
    throw new Error(problem?.error || "Gallery unavailable. Check your connection and try again.");
  }
  return response;
}

export async function accountGallery(owner, knownRevision) {
  const meta = await (await request(owner)).json();
  if (meta.revision === knownRevision) return undefined;
  if (!meta.parts) return { revision: meta.revision, gallery: null };
  const parts = await Promise.all(
    Array.from({ length: meta.parts }, async (_, index) => {
      const response = await request(owner, "?revision=" + meta.revision + "&part=" + index);
      return response.arrayBuffer();
    })
  );
  const file = new File(parts, meta.name, { type: "application/json" });
  if (file.size !== meta.size) throw new Error("Incomplete gallery. Please reload.");
  return { revision: meta.revision, gallery: await previewFile(file) };
}

export async function previewFile(file) {
  if (file.size > planLimit) throw new Error("Choose a plan file up to 6 MiB.");
  const plans = readPlans(await file.text());
  return { file, plans, id: crypto.randomUUID() };
}

export async function saveGallery(owner, revision, file) {
  const parts = Math.ceil(file.size / partSize);
  let result;
  for (let part = 0; part < parts; part++) {
    const query = new URLSearchParams({
      part: String(part),
      parts: String(parts),
      revision,
      upload: result?.upload || "",
    });
    const response = await request(owner, "?" + query, {
      method: "PUT",
      headers: {
        "Content-Type": "application/octet-stream",
        "X-Gallery-Name": encodeURIComponent(file.name.slice(0, 180)),
      },
      body: file.slice(part * partSize, (part + 1) * partSize),
    });
    result = await response.json();
  }
  if (!result?.revision) throw new Error("Gallery save incomplete. Please retry.");
  return result.revision;
}

export async function removeGallery(owner, revision) {
  const response = await request(owner, "?revision=" + revision, { method: "DELETE" });
  return (await response.json()).revision;
}
