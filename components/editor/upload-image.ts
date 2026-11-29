"use client";

import type { EditorAsset } from "@/lib/editor-blocks";

function slugifyAssetId(name: string) {
  const base = name
    .replace(/\.[^.]+$/, "")
    .replace(/[^\w.-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
  return base || "image";
}

function randomSuffix() {
  return Math.random().toString(36).slice(2, 6);
}

export function readImageSize(
  file: File,
): Promise<{ width: number; height: number } | null> {
  if (!file.type.startsWith("image/")) return Promise.resolve(null);
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => {
      resolve({ width: image.naturalWidth, height: image.naturalHeight });
      URL.revokeObjectURL(url);
    };
    image.onerror = () => {
      resolve(null);
      URL.revokeObjectURL(url);
    };
    image.src = url;
  });
}

/**
 * Uploads an image and returns the stored asset. When `assetId` is provided the
 * existing asset is replaced in place, so every block pointing at it updates.
 */
export async function uploadImageAsset({
  noteId,
  file,
  assetId,
}: {
  noteId: string;
  file: File;
  assetId?: string;
}): Promise<EditorAsset> {
  const dimensions = await readImageSize(file);
  const finalAssetId = assetId || `${slugifyAssetId(file.name)}-${randomSuffix()}`;
  const form = new FormData();
  form.set("file", file);
  form.set("assetId", finalAssetId);
  form.set("fileName", file.name);
  form.set("kind", "IMAGE");
  if (dimensions) {
    form.set("width", String(dimensions.width));
    form.set("height", String(dimensions.height));
  }

  const res = await fetch(
    `/api/modules/${encodeURIComponent(noteId)}/assets`,
    { method: "POST", body: form },
  );
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    throw new Error(data?.error ?? `آپلود «${file.name}» انجام نشد`);
  }

  return {
    ...(data.asset as Omit<EditorAsset, "version">),
    version: Date.now(),
  };
}
