const cleanEnv = (value?: string) =>
  value?.trim().replace(/^["']|["']$/g, "") || undefined;

const BUCKET_DIR = (cleanEnv(process.env.GITHUB_BUCKET_DIR) ?? "med-learn").replace(
  /^\/+|\/+$/g,
  "",
);

const GITHUB_TOKEN = cleanEnv(process.env.GITHUB_TOKEN);
const GITHUB_OWNER = cleanEnv(process.env.GITHUB_OWNER);
const GITHUB_REPO = cleanEnv(process.env.GITHUB_REPO);
const GITHUB_BRANCH = cleanEnv(process.env.GITHUB_BRANCH) || "main";

export const BUCKET = BUCKET_DIR;

const githubEnabled = Boolean(GITHUB_TOKEN && GITHUB_OWNER && GITHUB_REPO);

function requireConfig() {
  if (!BUCKET_DIR) {
    throw new Error("GITHUB_BUCKET_DIR must not be empty.");
  }
  if (!githubEnabled) {
    throw new Error(
      "GitHub storage is not configured. Set GITHUB_TOKEN, GITHUB_OWNER and GITHUB_REPO.",
    );
  }
}

function githubPath(key: string) {
  const clean = key.replace(/^\/+/, "");
  return `${BUCKET_DIR}/${clean}`.replace(/\/+/g, "/");
}

function encodedPath(value: string) {
  return value
    .split("/")
    .filter(Boolean)
    .map((part) => encodeURIComponent(part))
    .join("/");
}

function githubHeaders(accept = "application/vnd.github+json") {
  return {
    Authorization: `Bearer ${GITHUB_TOKEN}`,
    Accept: accept,
    "X-GitHub-Api-Version": "2022-11-28",
    "User-Agent": "medilearn-content-storage",
  };
}

async function githubRequest(url: string, init: RequestInit = {}) {
  return fetch(url, { ...init, cache: "no-store" });
}

async function getGithubSha(key: string): Promise<string | null> {
  const filePath = githubPath(key);
  const url = `https://api.github.com/repos/${GITHUB_OWNER}/${GITHUB_REPO}/contents/${encodedPath(filePath)}?ref=${encodeURIComponent(GITHUB_BRANCH)}`;
  const res = await githubRequest(url, { headers: githubHeaders() });
  if (res.status === 404) return null;
  if (res.status === 401) throw new Error("GitHub token is invalid or expired.");
  if (res.status === 403) throw new Error("GitHub token does not have permission to write this repository.");
  if (!res.ok) throw new Error(`GitHub storage error ${res.status}`);
  const data = (await res.json()) as { sha?: string };
  return data.sha ?? null;
}

async function putGithubObject(key: string, body: Buffer): Promise<void> {
  const filePath = githubPath(key);
  const url = `https://api.github.com/repos/${GITHUB_OWNER}/${GITHUB_REPO}/contents/${encodedPath(filePath)}`;

  for (let attempt = 0; attempt < 2; attempt += 1) {
    const sha = await getGithubSha(key);
    const res = await githubRequest(url, {
      method: "PUT",
      headers: {
        ...githubHeaders(),
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        message: `content: ${key}`,
        content: body.toString("base64"),
        branch: GITHUB_BRANCH,
        ...(sha ? { sha } : {}),
      }),
    });
    if (res.ok) return;
    if (res.status === 409) continue;
    if (res.status === 401) throw new Error("GitHub token is invalid or expired.");
    if (res.status === 403) throw new Error("GitHub token does not have permission to write this repository.");
    const text = await res.text().catch(() => "");
    throw new Error(`GitHub storage error ${res.status}: ${text.slice(0, 200)}`);
  }
  throw new Error("GitHub storage conflict: could not write file");
}

async function getGithubObject(key: string): Promise<Buffer> {
  const filePath = githubPath(key);
  const url = `https://api.github.com/repos/${GITHUB_OWNER}/${GITHUB_REPO}/contents/${encodedPath(filePath)}?ref=${encodeURIComponent(GITHUB_BRANCH)}`;
  let res = await githubRequest(url, {
    headers: githubHeaders("application/vnd.github.raw"),
  });
  const authorizedStatus = res.status;
  if (res.status === 401 || res.status === 403) {
    res = await githubRequest(url, {
      headers: {
        Accept: "application/vnd.github.raw",
        "X-GitHub-Api-Version": "2022-11-28",
        "User-Agent": "medilearn-content-storage",
      },
    });
  }
  if (!res.ok) {
    if (authorizedStatus === 401 || authorizedStatus === 403) {
      throw new Error("GitHub token is invalid or expired.");
    }
    throw new Error(`Object not found: ${key}`);
  }
  return Buffer.from(await res.arrayBuffer());
}

function safePathPart(value: string) {
  return value.replace(/[^\w.-]+/g, "-").replace(/^-+|-+$/g, "") || "item";
}

export function noteAssetKey(noteId: string, assetId: string, fileName: string) {
  return `notes/${safePathPart(noteId)}/assets/${safePathPart(assetId)}-${safePathPart(fileName)}`;
}

export async function assertStorageAccess() {
  requireConfig();
  const url = `https://api.github.com/repos/${GITHUB_OWNER}/${GITHUB_REPO}`;
  const res = await githubRequest(url, { headers: githubHeaders() });
  if (res.status === 401) throw new Error("GitHub token is invalid or expired.");
  if (res.status === 403) {
    throw new Error("GitHub token does not have permission to write this repository.");
  }
  if (res.status === 404) {
    throw new Error("GitHub repository was not found. Check GITHUB_OWNER and GITHUB_REPO.");
  }
  if (!res.ok) throw new Error(`GitHub storage error ${res.status}`);
}

export async function putObject(
  key: string,
  body: Buffer | Uint8Array,
  _contentType: string,
) {
  void _contentType;
  requireConfig();
  await putGithubObject(key, Buffer.from(body));
}

export async function getObjectBuffer(key: string): Promise<Buffer> {
  requireConfig();
  return getGithubObject(key);
}

function contentTypeFor(key: string) {
  const lower = key.toLowerCase();
  if (lower.endsWith(".pdf")) return "application/pdf";
  if (lower.endsWith(".png")) return "image/png";
  if (lower.endsWith(".jpg") || lower.endsWith(".jpeg")) return "image/jpeg";
  if (lower.endsWith(".webp")) return "image/webp";
  if (lower.endsWith(".gif")) return "image/gif";
  if (lower.endsWith(".svg")) return "image/svg+xml";
  return "application/octet-stream";
}

export async function streamObject(key: string) {
  const buffer = await getObjectBuffer(key);
  return {
    stream: new Blob([new Uint8Array(buffer)]).stream(),
    contentType: contentTypeFor(key),
    size: buffer.length,
  };
}

async function deleteGithubPath(key: string) {
  const sha = await getGithubSha(key);
  if (!sha) return;
  const filePath = githubPath(key);
  const url = `https://api.github.com/repos/${GITHUB_OWNER}/${GITHUB_REPO}/contents/${encodedPath(filePath)}`;
  const res = await githubRequest(url, {
    method: "DELETE",
    headers: {
      ...githubHeaders(),
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      message: `content: delete ${key}`,
      sha,
      branch: GITHUB_BRANCH,
    }),
  });
  if (!res.ok && res.status !== 404) {
    throw new Error(`GitHub storage error ${res.status}: could not delete ${key}`);
  }
}

async function listGithubRepoPath(filePath: string): Promise<string[]> {
  const url = `https://api.github.com/repos/${GITHUB_OWNER}/${GITHUB_REPO}/contents/${encodedPath(filePath)}?ref=${encodeURIComponent(GITHUB_BRANCH)}`;
  const res = await githubRequest(url, { headers: githubHeaders() });
  if (!res.ok) return [];
  const data = (await res.json()) as
    | { type: string; path: string }[]
    | { type: string; path: string };
  const items = Array.isArray(data) ? data : [data];
  const results: string[] = [];
  for (const item of items) {
    if (item.type === "dir") {
      results.push(...(await listGithubRepoPath(item.path)));
    } else if (item.type === "file") {
      results.push(item.path);
    }
  }
  return results;
}

async function listGithubDirectory(keyPrefix: string): Promise<string[]> {
  return listGithubRepoPath(githubPath(keyPrefix));
}

function keyFromGithubPath(filePath: string) {
  const prefix = `${BUCKET_DIR}/`;
  return filePath.startsWith(prefix) ? filePath.slice(prefix.length) : filePath;
}

export async function deleteNoteAssets(noteId: string) {
  requireConfig();
  const files = await listGithubDirectory(`notes/${safePathPart(noteId)}`);
  for (const file of files) {
    await deleteGithubPath(keyFromGithubPath(file));
  }
}

export async function deleteObject(key: string) {
  requireConfig();
  await deleteGithubPath(key);
}
