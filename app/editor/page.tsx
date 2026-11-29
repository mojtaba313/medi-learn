import { requireEditor } from "@/lib/auth";
import { db } from "@/lib/db";
import { parseBlocks, splitBlocksByHeadings } from "@/lib/content-blocks";
import { EditorModules } from "@/components/editor/editor-modules";

export const dynamic = "force-dynamic";

export const metadata = { title: "میزکار ویرایش" };

export default async function EditorPage() {
  const user = await requireEditor();

  const notes = await db.note.findMany({
    orderBy: [{ order: "asc" }, { createdAt: "asc" }],
    include: {
      _count: { select: { questions: true, flashcards: true, assets: true } },
      folder: { select: { id: true, name: true } },
    },
  });

  return (
    <EditorModules
      isAdmin={user.role === "ADMIN"}
      modules={notes.map((note) => ({
        id: note.id,
        title: note.title,
        cardTitle: note.cardTitle,
        description: note.cardDescription ?? note.description,
        eyebrow: note.eyebrow,
        folderName: note.folder?.name ?? null,
        lessonCount: splitBlocksByHeadings(
          parseBlocks(note.blocks),
          note.id,
          note.title,
        ).length,
        blockCount: parseBlocks(note.blocks).length,
        assetCount: note._count.assets,
        questionCount: note._count.questions,
        updatedAt: note.updatedAt.toISOString(),
      }))}
    />
  );
}
