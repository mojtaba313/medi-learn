import { NextRequest } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { getSession } from "@/lib/auth";
import { canEditContent } from "@/lib/roles";
import { err, ok, readJson } from "@/lib/api";
import { blocksSchema, blocksToPlainText } from "@/lib/content-blocks";
import { deleteNoteAssets } from "@/lib/s3";

const patchSchema = z
  .object({
    title: z.string().min(1).max(300).optional(),
    cardTitle: z.string().min(1).max(300).optional(),
    cardDescription: z.string().max(2_000).nullable().optional(),
    description: z.string().max(20_000).optional(),
    eyebrow: z.string().max(300).nullable().optional(),
    order: z.number().int().min(0).max(10_000).optional(),
    number: z.number().int().min(0).max(10_000).optional(),
    footer: z.string().max(2_000).nullable().optional(),
    quizTitle: z.string().max(300).nullable().optional(),
    quizDescription: z.string().max(2_000).nullable().optional(),
    quizNavLabel: z.string().max(120).nullable().optional(),
    referencesTitle: z.string().max(300).nullable().optional(),
    referencesIntro: z.string().max(4_000).nullable().optional(),
    referencesHtml: z.string().max(200_000).nullable().optional(),
    folderId: z.string().min(1).max(100).nullable().optional(),
    blocks: blocksSchema.optional(),
  })
  .strict();

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const session = await getSession();
  if (!session) return err("دسترسی غیرمجاز", 401);
  const { id } = await params;
  const note = await db.note.findUnique({
    where: { id },
    include: { _count: { select: { questions: true, flashcards: true, assets: true } } },
  });
  if (!note) return err("جزوه پیدا نشد", 404);
  return ok({ note });
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const session = await getSession();
  if (!session) return err("دسترسی غیرمجاز", 401);
  if (!canEditContent(session.role)) return err("اجازه ویرایش محتوا را ندارید", 403);

  const { id } = await params;
  const existing = await db.note.findUnique({ where: { id }, select: { id: true } });
  if (!existing) return err("جزوه پیدا نشد", 404);

  const body = await readJson<unknown>(request);
  const parsed = patchSchema.safeParse(body);
  if (!parsed.success) {
    return err(parsed.error.issues[0]?.message ?? "داده نامعتبر", 422);
  }

  const data = parsed.data;
  if (data.folderId) {
    const folder = await db.folder.findUnique({
      where: { id: data.folderId },
      select: { id: true },
    });
    if (!folder) return err("پوشه پیدا نشد", 422);
  }

  const note = await db.note.update({
    where: { id },
    data: {
      ...data,
      ...(data.blocks
        ? { searchText: blocksToPlainText(data.blocks) }
        : {}),
    },
  });

  return ok({ note });
}

export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const session = await getSession();
  if (!session) return err("دسترسی غیرمجاز", 401);
  if (session.role !== "ADMIN") return err("فقط مدیر دسترسی دارد", 403);

  const { id } = await params;
  const existing = await db.note.findUnique({ where: { id }, select: { id: true } });
  if (!existing) return err("جزوه پیدا نشد", 404);

  await db.note.delete({ where: { id } });
  try {
    await deleteNoteAssets(id);
  } catch {
    /* storage cleanup is best effort */
  }

  return ok({ deleted: true });
}
