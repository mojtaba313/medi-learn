import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { PrismaClient } from "@prisma/client";

const token = process.env.GITHUB_TOKEN;
const owner = process.env.GITHUB_OWNER;
const repo = process.env.GITHUB_REPO;
const branch = process.env.GITHUB_BRANCH || "main";
const bucket = (process.env.GITHUB_BUCKET_DIR || "med-learn").replace(/^\/+|\/+$/g, "");
const dryRun = process.argv.includes("--dry-run");

if (!token || !owner || !repo) {
  console.error("Set GITHUB_TOKEN, GITHUB_OWNER and GITHUB_REPO in .env first.");
  process.exit(1);
}

const headers = {
  Authorization: `Bearer ${token}`,
  Accept: "application/vnd.github+json",
  "X-GitHub-Api-Version": "2022-11-28",
  "User-Agent": "medilearn-content-storage",
};

function mimeFor(fileName) {
  const ext = path.extname(fileName).toLowerCase();
  if (ext === ".png") return "image/png";
  if (ext === ".jpg" || ext === ".jpeg") return "image/jpeg";
  if (ext === ".webp") return "image/webp";
  if (ext === ".gif") return "image/gif";
  if (ext === ".svg") return "image/svg+xml";
  if (ext === ".pdf") return "application/pdf";
  return "application/octet-stream";
}

function readLocal(key, fileName) {
  const candidates = [
    `server/assets/${key}`,
    `server/assets/modules/${key.replace(/^notes\//, "")}`,
    `server/assets/notes/${key.replace(/^notes\//, "")}`,
  ];
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) {
      return fs.readFileSync(candidate);
    }
  }
  for (const candidate of candidates) {
    try {
      return execFileSync("git", ["show", `HEAD:${candidate}`], {
        maxBuffer: 1024 * 1024 * 50,
        stdio: ["ignore", "pipe", "ignore"],
      });
    } catch {
      continue;
    }
  }
  throw new Error(`Local source not found for ${key} (${fileName})`);
}

function githubPath(key) {
  return `${bucket}/${key}`.replace(/\/+/g, "/");
}

function encodePath(value) {
  return value
    .split("/")
    .filter(Boolean)
    .map((part) => encodeURIComponent(part))
    .join("/");
}

async function githubGet(key) {
  const url = `https://api.github.com/repos/${owner}/${repo}/contents/${encodePath(githubPath(key))}?ref=${encodeURIComponent(branch)}`;
  const res = await fetch(url, { headers });
  if (res.status === 401) throw new Error("GitHub token is invalid or expired.");
  if (res.status === 403) throw new Error("GitHub token has no permission for this repository.");
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`GitHub read error ${res.status} for ${key}`);
  const data = await res.json();
  return data.sha ?? null;
}

async function githubPut(key, buffer, sha) {
  const url = `https://api.github.com/repos/${owner}/${repo}/contents/${encodePath(githubPath(key))}`;
  const res = await fetch(url, {
    method: "PUT",
    headers: { ...headers, "Content-Type": "application/json" },
    body: JSON.stringify({
      message: `content: sync ${key}`,
      content: buffer.toString("base64"),
      branch,
      ...(sha ? { sha } : {}),
    }),
  });
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`GitHub write error ${res.status} for ${key}: ${text.slice(0, 200)}`);
  }
}

async function main() {
  const repoRes = await fetch(`https://api.github.com/repos/${owner}/${repo}`, { headers });
  if (repoRes.status === 401) throw new Error("GitHub token is invalid or expired.");
  if (repoRes.status === 403) throw new Error("GitHub token has no permission for this repository.");
  if (repoRes.status === 404) throw new Error(`Repository ${owner}/${repo} was not found.`);

  const prisma = new PrismaClient();
  try {
    const assets = await prisma.noteAsset.findMany({
      orderBy: [{ noteId: "asc" }, { assetId: "asc" }],
      select: { noteId: true, assetId: true, fileName: true, storageKey: true },
    });
    console.log(`Found ${assets.length} database assets.`);

    let uploaded = 0;
    let skipped = 0;
    let missing = 0;

    for (const asset of assets) {
      const sha = await githubGet(asset.storageKey);
      if (sha) {
        skipped += 1;
        continue;
      }
      let buffer;
      try {
        buffer = readLocal(asset.storageKey, asset.fileName);
      } catch (error) {
        missing += 1;
        console.warn((error instanceof Error ? error.message : String(error)));
        continue;
      }
      if (dryRun) {
        console.log(`[dry-run] ${asset.storageKey} (${buffer.length} bytes, ${mimeFor(asset.fileName)})`);
        uploaded += 1;
        continue;
      }
      await githubPut(asset.storageKey, buffer, null);
      uploaded += 1;
      console.log(`uploaded ${asset.storageKey}`);
    }

    console.log(`Done. uploaded=${uploaded} skipped=${skipped} missing=${missing}${dryRun ? " (dry run)" : ""}`);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
