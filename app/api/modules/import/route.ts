import path from "node:path";
import { NextRequest } from "next/server";
import { z } from "zod";
import * as unzipper from "unzipper";
import { db } from "@/lib/db";
import { getSession } from "@/lib/auth";
import { err, ok } from "@/lib/api";
import { blocksSchema } from "@/lib/content-blocks";
import {
  combineModuleBundle,
  importNote,
  type LessonBundleItem,
  type NoteAssetInput,
  type NoteJsonInput,
} from "@/lib/module-import";

const assetSchema = z
  .object({
    assetId: z.string().min(1),
    fileName: z.string().min(1).optional(),
    kind: z.string().optional(),
    mimeType: z.string().optional(),
    storageKey: z.string().optional(),
    width: z.number().int().positive().nullable().optional(),
    height: z.number().int().positive().nullable().optional(),
  })
  .passthrough();

const noteSchema = z
  .object({
    id: z
      .string()
      .min(1)
      .max(120)
      .regex(/^[\w.-]+$/, "شناسهٔ جزوه فقط می‌تواند شامل حروف، عدد، نقطه، خط تیره و زیرخط باشد."),
    title: z.string().min(1),
    description: z.string().default(""),
    blocks: blocksSchema.optional(),
    assets: z.array(assetSchema).optional(),
  })
  .passthrough();

const bundleSchema = z
  .object({
    module: z.record(z.string(), z.unknown()),
    lessons: z.array(z.record(z.string(), z.unknown())).default([]),
  })
  .passthrough();

const ASSET_EXTENSIONS = new Set([
  "png",
  "jpg",
  "jpeg",
  "webp",
  "gif",
  "svg",
  "pdf",
]);

function assetIdForFile(name: string) {
  return name.replace(/\.[^.]+$/, "").replace(/[^\w.-]+/g, "-");
}

function mimeFromName(fileName: string): string {
  const ext = fileName.toLowerCase().split(".").pop() ?? "";
  switch (ext) {
    case "png": return "image/png";
    case "jpg":
    case "jpeg": return "image/jpeg";
    case "webp": return "image/webp";
    case "gif": return "image/gif";
    case "svg": return "image/svg+xml";
    case "pdf": return "application/pdf";
    default: return "application/octet-stream";
  }
}

function isAssetName(name: string) {
  const ext = name.toLowerCase().split(".").pop() ?? "";
  return ASSET_EXTENSIONS.has(ext);
}

function findManifestAsset(assets: NoteAssetInput[], fileName: string) {
  const lower = fileName.toLowerCase();
  const base = path.posix.basename(lower);
  const stem = base.replace(/\.[^.]+$/, "");
  return assets.find((asset) => {
    if (asset.assetId.toLowerCase() === base) return true;
    if (asset.assetId.toLowerCase() === stem) return true;
    if (asset.fileName?.toLowerCase() === lower) return true;
    if (asset.fileName && path.posix.basename(asset.fileName.toLowerCase()) === base) return true;
    if (asset.storageKey && path.posix.basename(asset.storageKey.toLowerCase()) === base) return true;
    return false;
  });
}

function normalizeNoteData(raw: unknown): NoteJsonInput {
  if (!raw || typeof raw !== "object") {
    throw new Error("دادهٔ جزوه معتبر نیست.");
  }
  const value = raw as Record<string, unknown>;
  if (value.note && typeof value.note === "object") {
    return normalizeNoteData(value.note);
  }
  if (value.module && typeof value.module === "object") {
    const parsed = bundleSchema.parse({
      module: value.module,
      lessons: Array.isArray(value.lessons) ? value.lessons : [],
    });
    return combineModuleBundle(
      parsed.module as Partial<NoteJsonInput> & Record<string, unknown>,
      parsed.lessons as LessonBundleItem[],
    );
  }
  return noteSchema.parse(value) as NoteJsonInput;
}

function buildAssetInputs(
  manifest: NoteAssetInput[],
  files: { fileName: string; buffer: Buffer; mimeType?: string }[],
): NoteAssetInput[] {
  const inputs: NoteAssetInput[] = [];
  const seen = new Set<string>();
  for (const file of files) {
    const existing = findManifestAsset(manifest, file.fileName);
    let assetId = existing?.assetId ?? assetIdForFile(file.fileName);
    if (!assetId) assetId = `asset-${inputs.length + 1}`;
    if (seen.has(assetId)) {
      let suffix = 2;
      while (seen.has(`${assetId}-${suffix}`)) suffix += 1;
      assetId = `${assetId}-${suffix}`;
    }
    seen.add(assetId);
    inputs.push({
      assetId,
      fileName: file.fileName,
      kind: existing?.kind ?? "IMAGE",
      mimeType: file.mimeType ?? existing?.mimeType ?? mimeFromName(file.fileName),
      width: existing?.width ?? null,
      height: existing?.height ?? null,
      buffer: file.buffer,
    });
  }
  for (const asset of manifest) {
    if (!inputs.some((input) => input.assetId === asset.assetId)) {
      inputs.push(asset);
    }
  }
  return inputs;
}

interface ZipEntryFile {
  path: string;
  fileName: string;
  buffer: Buffer;
}

async function readZip(zipFile: File) {
  const archive = await unzipper.Open.buffer(
    Buffer.from(await zipFile.arrayBuffer()),
  );
  const files: ZipEntryFile[] = [];
  for (const entry of archive.files) {
    if (entry.type === "Directory") continue;
    const normalized = entry.path.replace(/\\/g, "/");
    const fileName = path.posix.basename(normalized);
    if (!fileName || fileName.startsWith(".") || normalized.includes("__MACOSX")) {
      continue;
    }
    const buffer = await entry.buffer();
    files.push({ path: normalized, fileName, buffer });
  }
  return files;
}

function noteFromZip(files: ZipEntryFile[], overrides: Record<string, unknown>) {
  const jsonFiles = files.filter((file) => file.fileName.toLowerCase().endsWith(".json"));
  const parse = (file: ZipEntryFile) => {
    try {
      return JSON.parse(file.buffer.toString("utf8")) as Record<string, unknown>;
    } catch {
      throw new Error(`فایل «${file.fileName}» JSON معتبر نیست.`);
    }
  };

  const noteFile = jsonFiles.find((file) => file.fileName.toLowerCase() === "note.json");
  const moduleFile = jsonFiles.find((file) => file.fileName.toLowerCase() === "module.json");

  let noteData: NoteJsonInput;
  if (noteFile) {
    noteData = normalizeNoteData(parse(noteFile));
  } else if (moduleFile) {
    const moduleData = parse(moduleFile);
    const lessons = jsonFiles
      .filter((file) => file !== moduleFile)
      .map((file) => parse(file))
      .filter((item) => item && typeof item.id === "string" && Array.isArray(item.blocks));
    noteData = combineModuleBundle(
      moduleData as Partial<NoteJsonInput> & Record<string, unknown>,
      lessons as LessonBundleItem[],
    );
  } else {
    const lessons = jsonFiles
      .map((file) => parse(file))
      .filter((item) => item && typeof item.id === "string" && Array.isArray(item.blocks));
    if (!lessons.length) {
      throw new Error(
        "در فایل ZIP، note.json یا module.json و فایل‌های درس پیدا نشد.",
      );
    }
    noteData = combineModuleBundle(
      {
        id: `note-${Date.now().toString(36)}`,
        title: "جزوه واردشده",
        description: "",
      },
      lessons as LessonBundleItem[],
    );
  }

  if (typeof overrides.title === "string" && overrides.title.trim()) {
    noteData = { ...noteData, title: overrides.title.trim().replace(/"/g, "") };
  }
  if (typeof overrides.description === "string" && overrides.description.trim()) {
    noteData = { ...noteData, description: overrides.description };
  }
  if (typeof overrides.kind === "string" && overrides.kind.trim()) {
    noteData = { ...noteData, kind: overrides.kind };
  }

  const manifest = (noteData.assets ?? []) as NoteAssetInput[];
  const assetFiles = files
    .filter((file) => isAssetName(file.fileName))
    .map((file) => ({
      fileName: file.fileName,
      buffer: file.buffer,
      mimeType: mimeFromName(file.fileName),
    }));

  return {
    note: noteData,
    assets: buildAssetInputs(manifest, assetFiles),
  };
}

async function readPayload(request: NextRequest) {
  const contentType = request.headers.get("content-type") ?? "";

  if (contentType.includes("multipart/form-data")) {
    const form = await request.formData();
    const zipCandidate = form.get("zip") ?? form.get("file");
    const zipFile =
      zipCandidate instanceof File &&
      (zipCandidate.name.toLowerCase().endsWith(".zip") ||
        zipCandidate.type.includes("zip"))
        ? zipCandidate
        : null;

    if (zipFile) {
      const files = await readZip(zipFile);
      const overrides = {
        title: form.get("title"),
        description: form.get("description"),
        kind: form.get("kind"),
      };
      const result = noteFromZip(files, overrides);
      const extraAssets = form
        .getAll("assets")
        .filter((item): item is File => item instanceof File);
      if (extraAssets.length) {
        const extra = await Promise.all(
          extraAssets.map(async (file) => ({
            fileName: file.name,
            buffer: Buffer.from(await file.arrayBuffer()),
            mimeType: file.type || mimeFromName(file.name),
          })),
        );
        result.assets = buildAssetInputs(result.note.assets ?? [], [
          ...result.assets
            .filter((asset) => asset.buffer)
            .map((asset) => ({
              fileName: asset.fileName ?? asset.assetId,
              buffer: Buffer.from(asset.buffer!),
              mimeType: asset.mimeType,
            })),
          ...extra,
        ]);
      }
      return result;
    }

    const raw = form.get("payload") ?? form.get("data") ?? form.get("note");
    let noteData: NoteJsonInput;
    if (typeof raw === "string") {
      let parsed: unknown;
      try {
        parsed = JSON.parse(raw);
      } catch {
        throw new Error("دادهٔ جزوه JSON معتبر نیست.");
      }
      noteData = normalizeNoteData(parsed);
    } else {
      const title = form.get("title");
      if (typeof title !== "string" || !title.trim()) {
        throw new Error("دادهٔ جزوه ارسال نشده است.");
      }
      noteData = {
        id: `note-${Date.now().toString(36)}`,
        title: title.trim(),
        description: String(form.get("description") ?? ""),
        kind: String(form.get("kind") ?? "STRUCTURED"),
        blocks: [],
      };
    }

    const manifest = (noteData.assets ?? []) as NoteAssetInput[];
    const files = form.getAll("assets").filter((item): item is File => item instanceof File);
    const assetFiles = await Promise.all(
      files.map(async (file) => ({
        fileName: file.name,
        buffer: Buffer.from(await file.arrayBuffer()),
        mimeType: file.type || mimeFromName(file.name),
      })),
    );

    return { note: noteData, assets: buildAssetInputs(manifest, assetFiles) };
  }

  const body = (await request.json()) as unknown;
  const noteData = normalizeNoteData(body);
  return {
    note: noteData,
    assets: (noteData.assets ?? []) as NoteAssetInput[],
  };
}

export const runtime = "nodejs";
export const maxDuration = 120;

export async function POST(request: NextRequest) {
  const session = await getSession();
  if (!session) return err("دسترسی غیرمجاز", 401);
  if (session.role !== "ADMIN") return err("فقط مدیر دسترسی دارد", 403);

  try {
    const payload = await readPayload(request);
    if (payload.note.blocks) {
      payload.note.blocks = blocksSchema.parse(payload.note.blocks);
    }
    const result = await importNote(
      db,
      payload.note,
      session.userId,
      payload.assets as NoteAssetInput[] | undefined,
    );

    return ok({
      note: result.note,
      counts: {
        blocks: result.blocks,
        questions: result.questions,
        flashcards: result.flashcards,
        assets: result.assets,
      },
    });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return err(error.issues[0]?.message ?? "داده نامعتبر", 422);
    }
    return err(
      error instanceof Error ? error.message : "وارد کردن جزوه انجام نشد",
      422,
    );
  }
}
