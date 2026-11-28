import { requireAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import { parseBlocks, splitBlocksByHeadings } from "@/lib/content-blocks";
import { AdminModules } from "@/components/admin/admin-modules";

export const dynamic = "force-dynamic";

export const metadata = { title: "مدیریت جزوه‌ها" };

export default async function AdminModulesPage() {
  await requireAdmin();

  const [notes, folders] = await Promise.all([
    db.note.findMany({
      orderBy: [{ order: "asc" }, { createdAt: "asc" }],
      include: {
        _count: { select: { questions: true, flashcards: true } },
      },
    }),
    db.folder.findMany({ orderBy: [{ order: "asc" }, { name: "asc" }] }),
  ]);

  return (
    <AdminModules
      initialFolders={folders.map((folder) => ({ id: folder.id, name: folder.name }))}
      initialModules={notes.map((note) => ({
        id: note.id,
        title: note.title,
        cardTitle: note.cardTitle,
        description: note.description,
        lessonCount: splitBlocksByHeadings(
          parseBlocks(note.blocks),
          note.id,
          note.title,
        ).length,
        questionCount: note._count.questions,
        flashcardCount: note._count.flashcards,
        folderId: note.folderId,
        createdAt: note.createdAt.toISOString(),
      }))}
    />
  );
}
