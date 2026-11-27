import { NextRequest } from "next/server";
import { db } from "@/lib/db";
import { getSession } from "@/lib/auth";
import { err, ok } from "@/lib/api";
import { isFirstLessonOf } from "@/lib/lesson-scope";

async function getNote(noteId: string) {
  return db.note.findUnique({
    where: { id: noteId },
    select: { id: true, blocks: true, title: true },
  });
}

export async function POST(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string; lessonId: string }> },
) {
  const session = await getSession();
  if (!session) return err("دسترسی غیرمجاز", 401);

  const { id: noteId, lessonId } = await params;
  const note = await getNote(noteId);
  if (!note) return err("نوت پیدا نشد", 404);

  if (isFirstLessonOf(note.id, note.blocks, note.title, lessonId)) {
    await db.bookmark.deleteMany({
      where: { userId: session.userId, noteId: note.id, lessonId: "" },
    });
  }

  await db.bookmark.upsert({
    where: {
      userId_noteId_lessonId: {
        userId: session.userId,
        noteId: note.id,
        lessonId,
      },
    },
    create: { userId: session.userId, noteId: note.id, lessonId },
    update: {},
  });

  return ok({ bookmarked: true });
}

export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string; lessonId: string }> },
) {
  const session = await getSession();
  if (!session) return err("دسترسی غیرمجاز", 401);

  const { id: noteId, lessonId } = await params;
  const note = await getNote(noteId);
  if (!note) return err("نوت پیدا نشد", 404);

  const isFirst = isFirstLessonOf(note.id, note.blocks, note.title, lessonId);
  await db.bookmark.deleteMany({
    where: {
      userId: session.userId,
      noteId: note.id,
      ...(isFirst
        ? { OR: [{ lessonId }, { lessonId: "" }] }
        : { lessonId }),
    },
  });

  return ok({ bookmarked: false });
}
