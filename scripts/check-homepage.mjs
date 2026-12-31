// Run against the actual deployment. A local Next server alone can mask
// differences between the headers seen by middleware and the renderer.
// Usage: node scripts/check-homepage.mjs https://leadora.dpdns.org/
import assert from "node:assert/strict";

const site = new URL(process.argv[2] || "http://localhost:3000");

async function check(path) {
  const response = await fetch(new URL(path, site), {
    cache: "no-store",
    signal: AbortSignal.timeout(20000),
  });
  assert.equal(response.status, 200, path + " should return a page");
  assert.equal(new URL(response.url).pathname, path, path + " unexpectedly redirected");
  const html = await response.text();
  if (path === "/") {
    assert.match(html, /<h1\b/, "Missing homepage heading");
    assert.match(html, /<a\s[^>]*href="\/login"/, "Missing sign-in link");
  }
  const policy = response.headers.get("content-security-policy") || "";
  const scripts = policy.match(/(?:^|;)\s*script-src\s+([^;]+)/i)?.[1] || "";
  const nonce = scripts.match(/'nonce-([^']+)'/)?.[1];
  assert.ok(nonce, path + " needs a per-request script nonce");
  assert.ok(!scripts.includes("'unsafe-inline'"), "Do not allow unsigned inline scripts");
  const inline = Array.from(html.matchAll(/<script\b([^>]*)>/gi), (match) => match[1]).filter(
    (attrs) => !/\ssrc\s*=/i.test(attrs)
  );
  assert.ok(inline.length, path + " is missing the Next.js bootstrap");
  const mismatches = inline.filter(
    (attrs) => attrs.match(/\snonce=["']([^"']+)["']/i)?.[1] !== nonce
  );
  assert.ok(
    !mismatches.length,
    path + " has " + mismatches.length + " unsigned or mismatched scripts"
  );
  console.log(path + " passed with " + inline.length + " matching inline scripts");
  return nonce;
}

const first = await check("/");
assert.ok((await check("/")) !== first, "A new document must receive a fresh nonce");
await check("/login");
await check("/download");
