#!/usr/bin/env node
/**
 * 檢查 README.md、AGENTS.md 與 docs/**\/*.md 的相對 Markdown 連結是否全部存在，
 * 並列出所有外部網址清單供人工核對。僅使用 Node 標準庫，不新增依賴。
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, "..");

function collectMarkdownFiles(dir) {
  const results = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectMarkdownFiles(full));
    } else if (entry.isFile() && entry.name.endsWith(".md")) {
      results.push(full);
    }
  }
  return results;
}

const files = [
  path.join(ROOT_DIR, "README.md"),
  path.join(ROOT_DIR, "AGENTS.md"),
  ...collectMarkdownFiles(path.join(ROOT_DIR, "docs")),
].sort();

// ponytail: stdlib: 正則擷取 Markdown 連結與排除 fenced code block | upgrade if: 需要完整 AST 解析
// 同時支援一般連結 [text](url)、圖片 ![alt](url) 與徽章外層 [![alt](img)](url)
const LINK_RE = /(?:\[[^\]]*\]|\])\(([^)\s]+)(?:\s+"[^"]*")?\)/g;

const broken = [];
const externalUrls = new Set();
let relativeCount = 0;

for (const file of files) {
  const relFile = path.relative(ROOT_DIR, file);
  const content = fs.readFileSync(file, "utf8");
  const lines = content.split("\n");
  let inFence = false;

  lines.forEach((line, idx) => {
    if (/^\s*```/.test(line)) {
      inFence = !inFence;
      return;
    }
    if (inFence) return;

    for (const match of line.matchAll(LINK_RE)) {
      const target = match[1];
      if (/^https?:\/\//.test(target)) {
        externalUrls.add(target);
        continue;
      }
      if (target.startsWith("#") || target.startsWith("mailto:")) {
        continue;
      }

      relativeCount += 1;
      const cleanPath = decodeURIComponent(target.split("#")[0].split("?")[0]);
      const resolved = path.resolve(path.dirname(file), cleanPath);
      if (!fs.existsSync(resolved)) {
        broken.push({ file: relFile, line: idx + 1, target });
      }
    }
  });
}

console.log(`Checked ${files.length} markdown files, ${relativeCount} relative links.`);
console.log(`\nExternal URLs (${externalUrls.size}):`);
for (const url of [...externalUrls].sort()) {
  console.log(`  - ${url}`);
}

if (broken.length > 0) {
  console.error(`\nBroken relative links (${broken.length}):`);
  for (const item of broken) {
    console.error(`  - ${item.file}:${item.line} -> ${item.target}`);
  }
  process.exit(1);
}

console.log("\nAll relative links exist (0 broken).");
