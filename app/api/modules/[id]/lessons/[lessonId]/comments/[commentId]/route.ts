import { NextRequest } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { getSession } from "@/lib/auth";
import { err, ok, readJson } from "@/lib/api";

const schema = z.object({
  pinned: z.boolean(),
});

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string; lessonId: string; commentId: string }> },
) {
  const session = await getSession();
  if (!session) return err("دسترسی غیرمجاز", 401);

  const { id: noteId, lessonId, commentId } = await params;
  const user = await db.user.findUnique({
    where: { id: session.userId },
    select: { role: true },
  });
  if (user?.role !== "ADMIN") return err("فقط مدیر می‌تواند دیدگاه را سنجاق کند", 403);

  const parsed = schema.safeParse(await readJson<unknown>(request));
  if (!parsed.success) return err("داده نامعتبر", 422);

  const existing = await db.lessonComment.findFirst({
    where: { id: commentId, noteId, lessonId },
    select: { id: true },
  });
  if (!existing) return err("دیدگاه پیدا نشد", 404);

  const comment = await db.lessonComment.update({
    where: { id: existing.id },
    data: { pinnedAt: parsed.data.pinned ? new Date() : null },
    select: { id: true, pinnedAt: true },
  });

  return ok({
    comment: {
      id: comment.id,
      pinned: comment.pinnedAt !== null,
      pinnedAt: comment.pinnedAt?.toISOString() ?? null,
    },
  });
}

export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string; lessonId: string; commentId: string }> },
) {
  const session = await getSession();
  if (!session) return err("دسترسی غیرمجاز", 401);

  const { id: noteId, lessonId, commentId } = await params;
  const comment = await db.lessonComment.findFirst({
    where: { id: commentId, noteId, lessonId },
    select: { id: true, userId: true },
  });
  if (!comment) return err("دیدگاه پیدا نشد", 404);

  if (comment.userId !== session.userId) {
    const user = await db.user.findUnique({
      where: { id: session.userId },
      select: { role: true },
    });
    if (user?.role !== "ADMIN") return err("اجازه حذف این دیدگاه را ندارید", 403);
  }

  await db.lessonComment.delete({ where: { id: comment.id } });

  return ok({ deleted: true });
}
