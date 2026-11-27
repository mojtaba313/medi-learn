import { NextRequest } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { getSession } from "@/lib/auth";
import { err, ok, readJson } from "@/lib/api";
import { isFirstLessonOf } from "@/lib/lesson-scope";

const schema = z.object({
  done: z.boolean().optional(),
  opened: z.boolean().optional(),
});

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string; lessonId: string }> },
) {
  const session = await getSession();
  if (!session) return err("دسترسی غیرمجاز", 401);

  const { id: noteId, lessonId } = await params;
  const note = await db.note.findUnique({
    where: { id: noteId },
    select: { id: true, blocks: true, title: true },
  });
  if (!note) return err("نوت پیدا نشد", 404);

  const body = await readJson<unknown>(request);
  const parsed = schema.safeParse(body ?? {});
  if (!parsed.success) return err("داده نامعتبر", 422);

  const isFirst = isFirstLessonOf(note.id, note.blocks, note.title, lessonId);
  const legacy = isFirst
    ? await db.noteProgress.findUnique({
        where: {
          userId_noteId_lessonId: {
            userId: session.userId,
            noteId: note.id,
            lessonId: "",
          },
        },
        select: { done: true },
      })
    : null;

  if (isFirst) {
    await db.noteProgress.deleteMany({
      where: { userId: session.userId, noteId: note.id, lessonId: "" },
    });
  }

  const progress = await db.noteProgress.upsert({
    where: {
      userId_noteId_lessonId: {
        userId: session.userId,
        noteId: note.id,
        lessonId,
      },
    },
    create: {
      userId: session.userId,
      noteId: note.id,
      lessonId,
      done: parsed.data.done ?? legacy?.done ?? false,
      lastOpenedAt: parsed.data.opened ? new Date() : null,
    },
    update: {
      ...(parsed.data.done !== undefined ? { done: parsed.data.done } : {}),
      ...(parsed.data.opened ? { lastOpenedAt: new Date() } : {}),
    },
  });

  return ok({ progress });
}
