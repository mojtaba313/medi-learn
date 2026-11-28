import { parseBlocks, splitBlocksByHeadings } from "@/lib/content-blocks";

export function firstLessonIdOf(
  noteId: string,
  blocks: unknown,
  title: string,
): string | null {
  const lessons = splitBlocksByHeadings(parseBlocks(blocks), noteId, title);
  return lessons[0]?.id ?? null;
}

export function hasLessonOf(
  noteId: string,
  blocks: unknown,
  title: string,
  lessonId: string,
): boolean {
  const lessons = splitBlocksByHeadings(parseBlocks(blocks), noteId, title);
  return lessons.some((lesson) => lesson.id === lessonId);
}

export function isFirstLessonOf(
  noteId: string,
  blocks: unknown,
  title: string,
  lessonId: string,
): boolean {
  return firstLessonIdOf(noteId, blocks, title) === lessonId;
}
