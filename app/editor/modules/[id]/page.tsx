import { notFound } from "next/navigation";
import { requireEditor } from "@/lib/auth";
import { db } from "@/lib/db";
import { parseBlocks } from "@/lib/content-blocks";
import { ModuleEditor } from "@/components/editor/module-editor";

export const metadata = { title: "ویرایش جزوه" };
export const dynamic = "force-dynamic";

export default async function EditorModuleEditPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requireEditor();
  const { id } = await params;
  const note = await db.note.findUnique({
    where: { id },
    include: {
      assets: { orderBy: { assetId: "asc" } },
      _count: { select: { questions: true, flashcards: true, assets: true } },
    },
  });
  if (!note) notFound();

  return (
    <ModuleEditor
      backHref="/editor"
      backLabel="بازگشت به میزکار ویرایش"
      canDeleteNote={false}
      initialNote={{
        id: note.id,
        title: note.title,
        cardTitle: note.cardTitle,
        cardDescription: note.cardDescription,
        description: note.description,
        eyebrow: note.eyebrow,
        order: note.order,
        number: note.number,
        footer: note.footer,
        quizTitle: note.quizTitle,
        quizDescription: note.quizDescription,
        quizNavLabel: note.quizNavLabel,
        blocks: parseBlocks(note.blocks),
        questionCount: note._count.questions,
        flashcardCount: note._count.flashcards,
        assets: note.assets.map((asset) => ({
          assetId: asset.assetId,
          fileName: asset.fileName,
          mimeType: asset.mimeType,
          size: asset.size,
          width: asset.width,
          height: asset.height,
        })),
      }}
    />
  );
}
