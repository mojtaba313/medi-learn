import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { BUCKET, streamObject } from "@/lib/s3";
import { noteAssetKey } from "@/lib/module-import";
import { db } from "@/lib/db";

export const dynamic = "force-dynamic";

function cleanKey(key: string) {
  return key.trim().replace(/^["']|["']$/g, "").replace(/^\/+/, "");
}

function candidateKeys(
  noteId: string,
  asset: { assetId: string; fileName: string; storageKey: string },
) {
  const keys = new Set<string>();
  const add = (value?: string | null) => {
    if (!value) return;
    const key = cleanKey(value);
    if (!key) return;
    keys.add(key);
    if (key.startsWith(`${BUCKET}/`)) keys.add(key.slice(BUCKET.length + 1));
  };

  add(asset.storageKey);
  add(noteAssetKey(noteId, asset.assetId, asset.fileName));
  add(`notes/${noteId}/assets/${asset.assetId}-${asset.fileName}`);
  add(`notes/${noteId}/assets/${asset.fileName}`);
  add(`modules/${noteId}/assets/${asset.assetId}-${asset.fileName}`);
  add(`modules/${noteId}/assets/${asset.fileName}`);

  return Array.from(keys);
}

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string; assetId: string }> },
) {
  const session = await getSession();
  if (!session) return new NextResponse("دسترسی غیرمجاز", { status: 401 });

  const { id, assetId } = await params;

  const asset = await db.noteAsset.findUnique({
    where: { noteId_assetId: { noteId: id, assetId } },
    select: { assetId: true, fileName: true, storageKey: true },
  });
  if (!asset) return new NextResponse("یافت نشد", { status: 404 });

  let lastError: unknown = null;
  for (const key of candidateKeys(id, asset)) {
    try {
      const res = await streamObject(key);
      const headers = new Headers();
      headers.set("Content-Type", res.contentType);
      if (res.size) headers.set("Content-Length", String(res.size));
      headers.set("Cache-Control", "private, max-age=300, stale-while-revalidate=86400");
      return new NextResponse(res.stream, { status: 200, headers });
    } catch (error) {
      lastError = error;
    }
  }

  const message = lastError instanceof Error ? lastError.message : "";
  if (/github token|not configured|permission|forbidden/i.test(message)) {
    return new NextResponse("ذخیره‌سازی GitHub در دسترس نیست", {
      status: 503,
      headers: { "Cache-Control": "no-store" },
    });
  }

  return new NextResponse("یافت نشد", {
    status: 404,
    headers: { "Cache-Control": "no-store" },
  });
}
