import { db } from "@/lib/db";
import { parseBlocks, splitBlocksByHeadings } from "@/lib/content-blocks";

export interface DashboardNote {
  id: string;
  title: string;
  cardTitle: string;
  description: string;
  kind: string;
  order: number;
  lessonCount: number;
  doneLessons: number;
  progress: number;
  assetCount: number;
  questionCount: number;
  flashcardCount: number;
  notesCount: number;
  highlights: number;
  bookmarks: number;
  dueCards: number;
  quizCorrect: number;
  quizTotal: number;
  quizAccuracy: number;
  lastOpenedAt: string | null;
  lastActivity: string | null;
}

export interface DashboardActivity {
  type: "quiz" | "highlight" | "note" | "bookmark" | "study";
  noteId: string;
  noteTitle: string;
  detail: string;
  score: number | null;
  total: number | null;
  at: string;
}

export interface DashboardData {
  overall: {
    totalNotes: number;
    totalLessons: number;
    completedLessons: number;
    totalQuestions: number;
    totalFlashcards: number;
    totalAssets: number;
    totalAnnotations: number;
    totalNotesCreated: number;
    totalBookmarks: number;
    dueCards: number;
    totalAttempts: number;
    overallAccuracy: number;
    moduleQuizAccuracy: number;
    studyStreak: number;
    totalStudyMinutes: number;
    todayMinutes: number;
  };
  notes: DashboardNote[];
  studyHeatmap: { date: string; minutes: number }[];
  recentActivity: DashboardActivity[];
}

const dateKey = (date: Date) => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
};

const maxDate = (...dates: (Date | null | undefined)[]) => {
  const values = dates.filter((date): date is Date => Boolean(date));
  if (!values.length) return null;
  return new Date(Math.max(...values.map((date) => date.getTime())));
};

export async function getDashboardData(userId: string): Promise<DashboardData> {
  const [notes, progressRows, noteRows, annotationRows, bookmarkRows, reviewRows, attempts, responses, flashcards, studySessions] =
    await Promise.all([
      db.note.findMany({
        orderBy: [{ order: "asc" }, { createdAt: "asc" }],
        include: {
          _count: { select: { questions: true, flashcards: true, assets: true } },
        },
      }),
      db.noteProgress.findMany({
        where: { userId },
        select: { noteId: true, lessonId: true, done: true, lastOpenedAt: true, updatedAt: true },
      }),
      db.noteNote.findMany({
        where: { userId },
        select: { noteId: true, lessonId: true, updatedAt: true },
      }),
      db.textAnnotation.findMany({
        where: { userId },
        select: { noteId: true, lessonId: true, updatedAt: true },
      }),
      db.bookmark.findMany({
        where: { userId },
        select: { noteId: true, lessonId: true, createdAt: true },
      }),
      db.flashcardReview.findMany({
        where: { userId },
        select: { cardId: true, due: true, card: { select: { noteId: true } } },
      }),
      db.noteQuizAttempt.findMany({
        where: { userId },
        orderBy: { createdAt: "desc" },
        take: 50,
      }),
      db.noteQuestionResponse.findMany({
        where: { userId },
        select: { isCorrect: true },
      }),
      db.flashcard.findMany({ select: { id: true, noteId: true } }),
      db.studySession.findMany({
        where: { userId },
        orderBy: { startedAt: "asc" },
        select: { minutes: true, startedAt: true },
      }),
    ]);

  const noteById = new Map(notes.map((note) => [note.id, note]));
  const reviewedCardIds = new Set(reviewRows.map((row) => row.cardId));
  const now = Date.now();
  const dueReviewByNote = new Map<string, number>();
  for (const row of reviewRows) {
    if (row.due.getTime() <= now) {
      dueReviewByNote.set(row.card.noteId, (dueReviewByNote.get(row.card.noteId) ?? 0) + 1);
    }
  }
  const cardCountByNote = new Map<string, number>();
  for (const card of flashcards) {
    cardCountByNote.set(card.noteId, (cardCountByNote.get(card.noteId) ?? 0) + 1);
    if (!reviewedCardIds.has(card.id)) {
      dueReviewByNote.set(card.noteId, (dueReviewByNote.get(card.noteId) ?? 0) + 1);
    }
  }

  type Row = {
    lessonCount: number;
    doneLessons: number;
    notesCount: number;
    highlights: number;
    bookmarks: number;
    dueCards: number;
    quizCorrect: number;
    quizTotal: number;
    quizAttempts: number;
    lastOpenedAt: Date | null;
    lastActivity: Date | null;
  };

  const rows = new Map<string, Row>();
  const lessonIdsByNote = new Map<string, Set<string>>();
  const firstLessonByNote = new Map<string, string>();
  const doneLessonsByNote = new Map<string, Set<string>>();
  const legacyDoneNotes = new Set<string>();

  for (const note of notes) {
    const noteLessons = splitBlocksByHeadings(
      parseBlocks(note.blocks),
      note.id,
      note.title,
    );
    const lessonCount = noteLessons.length;
    lessonIdsByNote.set(note.id, new Set(noteLessons.map((lesson) => lesson.id)));
    if (noteLessons[0]) firstLessonByNote.set(note.id, noteLessons[0].id);
    doneLessonsByNote.set(note.id, new Set());
    rows.set(note.id, {
      lessonCount,
      doneLessons: 0,
      notesCount: 0,
      highlights: 0,
      bookmarks: 0,
      dueCards: dueReviewByNote.get(note.id) ?? 0,
      quizCorrect: 0,
      quizTotal: 0,
      quizAttempts: 0,
      lastOpenedAt: null,
      lastActivity: null,
    });
  }

  const bump = (noteId: string, at: Date) => {
    const row = rows.get(noteId);
    if (!row) return;
    row.lastActivity = maxDate(row.lastActivity, at);
  };

  for (const row of progressRows) {
    const entry = rows.get(row.noteId);
    if (!entry) continue;
    if (row.done) {
      const lessonIds = lessonIdsByNote.get(row.noteId);
      if (lessonIds?.has(row.lessonId)) {
        doneLessonsByNote.get(row.noteId)?.add(row.lessonId);
      } else {
        legacyDoneNotes.add(row.noteId);
      }
    }
    entry.lastOpenedAt = maxDate(entry.lastOpenedAt, row.lastOpenedAt);
    bump(row.noteId, row.updatedAt);
  }

  for (const [noteId, done] of doneLessonsByNote) {
    const legacyDone = legacyDoneNotes.has(noteId);
    const firstLesson = firstLessonByNote.get(noteId);
    if (legacyDone && firstLesson && !done.has(firstLesson)) done.add(firstLesson);
    const entry = rows.get(noteId);
    if (entry) entry.doneLessons = done.size;
  }
  for (const row of noteRows) {
    const entry = rows.get(row.noteId);
    if (!entry) continue;
    entry.notesCount += 1;
    bump(row.noteId, row.updatedAt);
  }
  for (const row of annotationRows) {
    const entry = rows.get(row.noteId);
    if (!entry) continue;
    entry.highlights += 1;
    bump(row.noteId, row.updatedAt);
  }
  for (const row of bookmarkRows) {
    const entry = rows.get(row.noteId);
    if (!entry) continue;
    entry.bookmarks += 1;
    bump(row.noteId, row.createdAt);
  }
  for (const attempt of attempts) {
    const entry = rows.get(attempt.noteId);
    if (!entry) continue;
    entry.quizCorrect += attempt.correct;
    entry.quizTotal += attempt.total;
    entry.quizAttempts += 1;
    bump(attempt.noteId, attempt.createdAt);
  }

  const dashboardNotes: DashboardNote[] = notes.map((note) => {
    const row = rows.get(note.id)!;
    const progress = row.lessonCount > 0
      ? Math.min(100, Math.round((row.doneLessons / row.lessonCount) * 100))
      : 0;
    return {
      id: note.id,
      title: note.title,
      cardTitle: note.cardTitle,
      description: note.cardDescription ?? note.description,
      kind: note.kind,
      order: note.order,
      lessonCount: row.lessonCount,
      doneLessons: row.doneLessons,
      progress,
      assetCount: note._count.assets,
      questionCount: note._count.questions,
      flashcardCount: note._count.flashcards,
      notesCount: row.notesCount,
      highlights: row.highlights,
      bookmarks: row.bookmarks,
      dueCards: row.dueCards,
      quizCorrect: row.quizCorrect,
      quizTotal: row.quizTotal,
      quizAccuracy: row.quizTotal ? Math.round((row.quizCorrect / row.quizTotal) * 100) : 0,
      lastOpenedAt: row.lastOpenedAt?.toISOString() ?? null,
      lastActivity: row.lastActivity?.toISOString() ?? null,
    };
  });

  const totals = dashboardNotes.reduce(
    (sum, note) => ({
      totalLessons: sum.totalLessons + note.lessonCount,
      completedLessons: sum.completedLessons + note.doneLessons,
      totalQuestions: sum.totalQuestions + note.questionCount,
      totalFlashcards: sum.totalFlashcards + note.flashcardCount,
      totalAssets: sum.totalAssets + note.assetCount,
      totalAnnotations: sum.totalAnnotations + note.highlights,
      totalNotesCreated: sum.totalNotesCreated + note.notesCount,
      totalBookmarks: sum.totalBookmarks + note.bookmarks,
      dueCards: sum.dueCards + note.dueCards,
      quizCorrect: sum.quizCorrect + note.quizCorrect,
      quizTotal: sum.quizTotal + note.quizTotal,
    }),
    {
      totalLessons: 0,
      completedLessons: 0,
      totalQuestions: 0,
      totalFlashcards: 0,
      totalAssets: 0,
      totalAnnotations: 0,
      totalNotesCreated: 0,
      totalBookmarks: 0,
      dueCards: 0,
      quizCorrect: 0,
      quizTotal: 0,
    },
  );

  const answered = responses.filter((row) => row.isCorrect !== null);
  const correct = answered.filter((row) => row.isCorrect === true).length;

  const studyByDay = new Map<string, number>();
  let totalStudyMinutes = 0;
  for (const session of studySessions) {
    const key = dateKey(session.startedAt);
    studyByDay.set(key, (studyByDay.get(key) ?? 0) + session.minutes);
    totalStudyMinutes += session.minutes;
  }

  const quizMillisByDay = new Map<string, number>();
  for (const attempt of attempts) {
    const answers = Array.isArray(attempt.answers)
      ? (attempt.answers as { timeSpentMs?: number }[])
      : [];
    const millis = answers.reduce(
      (sum, answer) => sum + (Number(answer.timeSpentMs) || 0),
      0,
    );
    if (millis <= 0) continue;
    const key = dateKey(attempt.createdAt);
    quizMillisByDay.set(key, (quizMillisByDay.get(key) ?? 0) + millis);
  }
  for (const [key, millis] of quizMillisByDay) {
    const minutes = Math.max(1, Math.round(millis / 60_000));
    studyByDay.set(key, (studyByDay.get(key) ?? 0) + minutes);
    totalStudyMinutes += minutes;
  }

  const activityDays = new Set<string>(studyByDay.keys());
  for (const row of progressRows) activityDays.add(dateKey(row.updatedAt));
  for (const row of noteRows) activityDays.add(dateKey(row.updatedAt));
  for (const row of annotationRows) activityDays.add(dateKey(row.updatedAt));
  for (const row of bookmarkRows) activityDays.add(dateKey(row.createdAt));
  for (const attempt of attempts) activityDays.add(dateKey(attempt.createdAt));

  const cursor = new Date();
  cursor.setHours(0, 0, 0, 0);
  if (!activityDays.has(dateKey(cursor))) cursor.setDate(cursor.getDate() - 1);
  let studyStreak = 0;
  while (activityDays.has(dateKey(cursor))) {
    studyStreak += 1;
    cursor.setDate(cursor.getDate() - 1);
  }

  const today = new Date();
  const studyHeatmap = Array.from({ length: 91 }, (_, index) => {
    const day = new Date(today);
    day.setHours(0, 0, 0, 0);
    day.setDate(day.getDate() - (90 - index));
    const key = dateKey(day);
    return {
      date: key,
      minutes: studyByDay.get(key) ?? (activityDays.has(key) ? 1 : 0),
    };
  });

  const recentActivity: DashboardActivity[] = [];
  for (const attempt of attempts.slice(0, 8)) {
    const note = noteById.get(attempt.noteId);
    recentActivity.push({
      type: "quiz",
      noteId: attempt.noteId,
      noteTitle: note?.cardTitle ?? "",
      detail: `آزمون ${attempt.mode === "EXAM" ? "آزمایشی" : "مطالعه"} — ${attempt.correct} از ${attempt.total}`,
      score: attempt.correct,
      total: attempt.total,
      at: attempt.createdAt.toISOString(),
    });
  }
  for (const row of [...annotationRows].sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime()).slice(0, 8)) {
    const note = noteById.get(row.noteId);
    recentActivity.push({
      type: "highlight",
      noteId: row.noteId,
      noteTitle: note?.cardTitle ?? "",
      detail: "هایلایت جدید در متن درس",
      score: null,
      total: null,
      at: row.updatedAt.toISOString(),
    });
  }
  for (const row of [...noteRows].sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime()).slice(0, 5)) {
    const note = noteById.get(row.noteId);
    recentActivity.push({
      type: "note",
      noteId: row.noteId,
      noteTitle: note?.cardTitle ?? "",
      detail: "یادداشت مطالعه به‌روزرسانی شد",
      score: null,
      total: null,
      at: row.updatedAt.toISOString(),
    });
  }
  for (const row of [...bookmarkRows].sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime()).slice(0, 5)) {
    const note = noteById.get(row.noteId);
    recentActivity.push({
      type: "bookmark",
      noteId: row.noteId,
      noteTitle: note?.cardTitle ?? "",
      detail: "درس نشان‌شده",
      score: null,
      total: null,
      at: row.createdAt.toISOString(),
    });
  }

  recentActivity.sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime());

  return {
    overall: {
      totalNotes: notes.length,
      totalLessons: totals.totalLessons,
      completedLessons: totals.completedLessons,
      totalQuestions: totals.totalQuestions,
      totalFlashcards: totals.totalFlashcards,
      totalAssets: totals.totalAssets,
      totalAnnotations: totals.totalAnnotations,
      totalNotesCreated: totals.totalNotesCreated,
      totalBookmarks: totals.totalBookmarks,
      dueCards: totals.dueCards,
      totalAttempts: attempts.length,
      overallAccuracy: answered.length ? Math.round((correct / answered.length) * 100) : 0,
      moduleQuizAccuracy: totals.quizTotal
        ? Math.round((totals.quizCorrect / totals.quizTotal) * 100)
        : 0,
      studyStreak,
      totalStudyMinutes,
      todayMinutes: studyByDay.get(dateKey(today)) ?? 0,
    },
    notes: dashboardNotes,
    studyHeatmap,
    recentActivity: recentActivity.slice(0, 12),
  };
}
