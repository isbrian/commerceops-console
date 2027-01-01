#!/usr/bin/env node
/**
 * Measure route-level First Load JS (gzip level 9) from Next.js production server HTML.
 * Uses only Node.js built-in modules.
 *
 * Usage:
 *   node scripts/measure-first-load-js.mjs [--detail]
 *
 * Exit codes:
 *   0 - All routes within Modern Gzip budget
 *   1 - One or more routes exceed budget (or runtime error)
 *   2 - Mixed .next/static/chunks detected (both turbopack- and webpack- runtimes present)
 */
import { spawn } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import zlib from "node:zlib";

const DETAIL = process.argv.includes("--detail");
const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const WORKSPACE_ROOT = path.resolve(SCRIPT_DIR, "..");

const TARGETS = [
  {
    name: "admin",
    appDir: path.join(WORKSPACE_ROOT, "apps/admin"),
    port: 3100,
    budgetKb: 220,
    routes: [
      "/",
      "/orders",
      "/picking",
      "/products",
      "/products/prod-tee",
      "/products/new",
      "/design-system",
    ],
  },
  {
    name: "storefront",
    appDir: path.join(WORKSPACE_ROOT, "apps/storefront"),
    port: 3101,
    budgetKb: 155,
    routes: ["/", "/products/prod-tee"],
  },
];

function checkCleanBuildChunks(target) {
  const chunksDir = path.join(target.appDir, ".next/static/chunks");
  if (!fs.existsSync(chunksDir)) {
    throw new Error(`Missing build output directory: ${chunksDir}. Run pnpm build first.`);
  }
  const files = fs.readdirSync(chunksDir);
  const hasTurbopack = files.some((f) => f.startsWith("turbopack-") && f.endsWith(".js"));
  const hasWebpack = files.some((f) => f.startsWith("webpack-") && f.endsWith(".js"));
  if (hasTurbopack && hasWebpack) {
    console.error(
      `[ERROR] ${target.name} 的 .next/static/chunks 同時存在 turbopack- 與 webpack- runtime，` +
        `量測結果可能混雜舊產物。\n` +
        `請先清空後強制重建：\n` +
        `  rm -rf apps/admin/.next apps/storefront/.next\n` +
        `  pnpm exec turbo run build --force`,
    );
    process.exit(2);
  }
}

function fetchHtml(url) {
  return new Promise((resolve, reject) => {
    const req = http.get(url, (res) => {
      let body = "";
      res.setEncoding("utf8");
      res.on("data", (chunk) => {
        body += chunk;
      });
      res.on("end", () => {
        resolve({ status: res.statusCode ?? 0, body });
      });
    });
    req.on("error", reject);
    req.setTimeout(10_000, () => {
      req.destroy(new Error(`Timeout fetching ${url}`));
    });
  });
}

async function waitForServer(port, timeoutMs = 30_000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetchHtml(`http://127.0.0.1:${port}/`);
      if (res.status >= 200 && res.status < 500) return;
    } catch {
      // retry until server listens
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`Server on port ${port} did not become ready within ${timeoutMs}ms`);
}

function extractStaticScripts(html) {
  const byPath = new Map();
  const scriptRegex = /<script\b([^>]*)>/gi;
  let match;
  while ((match = scriptRegex.exec(html)) !== null) {
    const attrs = match[1];
    const srcMatch = /\bsrc="([^"]+)"/i.exec(attrs);
    if (!srcMatch) continue;
    const src = srcMatch[1];
    if (!src.startsWith("/_next/static/")) continue;
    const cleanPath = decodeURIComponent(src.split("?")[0]);
    if (!byPath.has(cleanPath)) {
      byPath.set(cleanPath, {
        path: cleanPath,
        noModule: /\bnomodule\b/i.test(attrs),
        async: /\basync\b/i.test(attrs),
        defer: /\bdefer\b/i.test(attrs),
      });
    }
  }
  return [...byPath.values()];
}

function measureApp(target) {
  return new Promise((resolve, reject) => {
    const nextBin = path.resolve(target.appDir, "node_modules/.bin/next");
    const proc = spawn(nextBin, ["start", "-H", "127.0.0.1", "-p", String(target.port)], {
      cwd: target.appDir,
      stdio: ["ignore", "pipe", "pipe"],
      env: { ...process.env, NODE_ENV: "production" },
    });

    let stderr = "";
    proc.stderr.on("data", (d) => {
      stderr += d.toString();
    });

    const cleanup = () => {
      if (!proc.killed) {
        proc.kill("SIGTERM");
      }
    };

    (async () => {
      try {
        await waitForServer(target.port);
        const results = [];
        for (const route of target.routes) {
          const url = `http://127.0.0.1:${target.port}${route}`;
          const { status, body } = await fetchHtml(url);
          if (status !== 200) {
            throw new Error(`${target.name} ${route} returned HTTP ${status}`);
          }
          const scripts = extractStaticScripts(body);
          let totalRaw = 0;
          let totalGzip = 0;
          let modernGzip = 0;
          const chunks = [];
          for (const script of scripts) {
            const rel = script.path.replace(/^\/_next\/static\//, "");
            const filePath = path.join(target.appDir, ".next/static", rel);
            if (!fs.existsSync(filePath)) {
              throw new Error(`Missing static script file: ${filePath}`);
            }
            const buf = fs.readFileSync(filePath);
            const gzipLen = zlib.gzipSync(buf, { level: 9 }).length;
            totalRaw += buf.length;
            totalGzip += gzipLen;
            if (!script.noModule) {
              modernGzip += gzipLen;
            }
            chunks.push({
              ...script,
              rawBytes: buf.length,
              gzipBytes: gzipLen,
            });
          }
          const gzipKb = totalGzip / 1024;
          const modernGzipKb = modernGzip / 1024;
          results.push({
            route,
            scriptCount: scripts.length,
            rawKb: (totalRaw / 1024).toFixed(1),
            gzipKb: gzipKb.toFixed(1),
            modernGzipKb: modernGzipKb.toFixed(1),
            withinBudget: modernGzipKb <= target.budgetKb,
            chunks,
          });
        }
        cleanup();
        resolve({ ...target, results });
      } catch (err) {
        cleanup();
        reject(new Error(`${err.message}${stderr ? `\nstderr: ${stderr}` : ""}`));
      }
    })();
  });
}

async function main() {
  for (const target of TARGETS) {
    checkCleanBuildChunks(target);
  }

  console.log(`Node ${process.version} · zlib ${process.versions.zlib}`);

  let hasOverBudget = false;
  for (const target of TARGETS) {
    const report = await measureApp(target);
    console.log(`\n=== ${report.name} (budget <= ${report.budgetKb} kB Modern Gzip, level 9) ===`);
    console.log(
      "Route".padEnd(24) +
        "Scripts".padEnd(9) +
        "Modern Gzip".padEnd(14) +
        "All Gzip (ref)".padEnd(16) +
        "Raw (kB)".padEnd(11) +
        "Budget",
    );
    console.log("-".repeat(82));
    for (const r of report.results) {
      const status = r.withinBudget ? "PASS" : "FAIL";
      if (!r.withinBudget) hasOverBudget = true;
      console.log(
        r.route.padEnd(24) +
          String(r.scriptCount).padEnd(9) +
          `${r.modernGzipKb} kB`.padEnd(14) +
          `${r.gzipKb} kB`.padEnd(16) +
          r.rawKb.padEnd(11) +
          status,
      );
      if (DETAIL) {
        for (const c of r.chunks) {
          const flags = [
            c.noModule ? "noModule" : null,
            c.async ? "async" : null,
            c.defer ? "defer" : null,
          ]
            .filter(Boolean)
            .join(",");
          console.log(
            `    ${(c.gzipBytes / 1024).toFixed(1).padStart(6)} kB gzip  ${(c.rawBytes / 1024).toFixed(1).padStart(6)} kB raw  [${flags || "-"}]  ${c.path}`,
          );
        }
      }
    }
  }

  if (hasOverBudget) {
    process.exitCode = 1;
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
