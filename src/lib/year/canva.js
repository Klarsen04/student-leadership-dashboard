import { isCanvaFlyer, planLimit } from "./raPlans.js";

// A shortened share link is not a design ID. Never follow uploaded URLs.
export function designId(url) {
  if (!isCanvaFlyer(url)) return null;
  const { hostname, pathname } = new URL(url);
  if (hostname === "canva.link") return null;
  return pathname.match(/^\/design\/([\w-]{1,128})(?:\/|$)/)?.[1] || null;
}

export async function withFlyer(file, index, url) {
  const doc = JSON.parse(await file.text());
  const plan = doc.plans[index];
  if (plan?.type !== "Program") throw new Error("Choose a program to link.");
  if (url) {
    if (!designId(url))
      throw new Error(
        "Open the design in Canva and paste the full /design/ address from your browser."
      );
    plan.flyer = url;
  } else {
    delete plan.flyer;
  }
  const result = new File([JSON.stringify(doc)], file.name, { type: "application/json" });
  if (result.size > planLimit)
    throw new Error("Adding this link would exceed the 6 MiB gallery limit.");
  return result;
}

export function canvaThumbnail(value) {
  try {
    const url = new URL(value);
    return url.protocol === "https:" &&
      !url.username &&
      !url.password &&
      !url.port &&
      url.hostname.endsWith(".canva.com")
      ? url.href
      : null;
  } catch {
    return null;
  }
}
