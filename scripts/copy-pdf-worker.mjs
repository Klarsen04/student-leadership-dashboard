#!/usr/bin/env node
// Copies pdf.js's main module and worker into public/ so the browser can load
// them same-origin: the library imports pdf.js at runtime with webpackIgnore
// (webpack's ESM interop mangles pdf.js), and the CSP allows no external scripts.
//
// Generated rather than committed, so neither file can drift out of step with the
// installed pdfjs-dist — a mismatch between the main module and its worker makes
// pdf.js refuse to render.
//
// It runs as the first step of `npm run build` (and of `predev`), *not* as a
// `prebuild` hook: Vercel's build command calls `npm run build`, but a deploy that
// overrode it with `next build` skipped the hook silently, and importing a PDF in
// production died on a 404 for /pdf.min.mjs. Being part of the build command is what
// makes that impossible — and a missing source file now fails the build rather than
// warning into a log nobody reads.

import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const nm = path.join(repoRoot, "node_modules");

// Keep both halves on the same compatibility build for browsers without Uint8Array.toHex.
fs.mkdirSync(path.join(repoRoot, "public"), { recursive: true });
for (const name of ["pdf.min.mjs", "pdf.worker.min.mjs"]) {
  fs.copyFileSync(
    path.join(nm, "pdfjs-dist", "legacy", "build", name),
    path.join(repoRoot, "public", name)
  );
}
