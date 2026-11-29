import { NextRequest } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { getSession } from "@/lib/auth";
import { err, ok, readJson } from "@/lib/api";
import { hasLessonOf } from "@/lib/lesson-scope";
import type { AppRole } from "@/lib/roles";

const schema = z.object({
  body: z.string().trim().min(1).max(2_000),
});

const commentSelect = {
  id: true,
  body: true,
  pinnedAt: true,
  createdAt: true,
  updatedAt: true,
  user: { select: { id: true, name: true, role: true } },
} as const;

type CommentRow = {
  id: string;
  body: string;
  pinnedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  user: { id: string; name: string; role: AppRole };
};

function serialize(comment: CommentRow) {
  return {
    id: comment.id,
    body: comment.body,
    pinned: comment.pinnedAt !== null,
    pinnedAt: comment.pinnedAt?.toISOString() ?? null,
    createdAt: comment.createdAt.toISOString(),
    updatedAt: comment.updatedAt.toISOString(),
    author: {
      id: comment.user.id,
      name: comment.user.name,
      role: comment.user.role,
    },
  };
}

async function getLesson(noteId: string, lessonId: string) {
  const note = await db.note.findUnique({
    where: { id: noteId },
    select: { id: true, blocks: true, title: true },
  });
  if (!note) return { note: null, lessonExists: false };
  return {
    note,
    lessonExists: hasLessonOf(note.id, note.blocks, note.title, lessonId),
  };
}

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string; lessonId: string }> },
) {
  const session = await getSession();
  if (!session) return err("دسترسی غیرمجاز", 401);

  const { id: noteId, lessonId } = await params;
  const { note, lessonExists } = await getLesson(noteId, lessonId);
  if (!note) return err("نوت پیدا نشد", 404);
  if (!lessonExists) return err("درس پیدا نشد", 404);

  const comments = await db.lessonComment.findMany({
    where: { noteId: note.id, lessonId },
    orderBy: [{ pinnedAt: { sort: "desc", nulls: "last" } }, { createdAt: "asc" }],
    select: commentSelect,
  });

  return ok({ comments: comments.map(serialize) });
}

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string; lessonId: string }> },
) {
  const session = await getSession();
  if (!session) return err("دسترسی غیرمجاز", 401);

  const { id: noteId, lessonId } = await params;
  const { note, lessonExists } = await getLesson(noteId, lessonId);
  if (!note) return err("نوت پیدا نشد", 404);
  if (!lessonExists) return err("درس پیدا نشد", 404);

  const parsed = schema.safeParse(await readJson<unknown>(request));
  if (!parsed.success) return err("متن دیدگاه نامعتبر است", 422);

  const comment = await db.lessonComment.create({
    data: {
      noteId: note.id,
      lessonId,
      userId: session.userId,
      body: parsed.data.body,
    },
    select: commentSelect,
  });

  return ok({ comment: serialize(comment) }, { status: 201 });
}
