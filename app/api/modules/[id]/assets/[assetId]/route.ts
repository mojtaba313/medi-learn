import { NextRequest } from "next/server";
import { db } from "@/lib/db";
import { getSession } from "@/lib/auth";
import { canEditContent } from "@/lib/roles";
import { err, ok } from "@/lib/api";
import { deleteObject } from "@/lib/s3";

export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string; assetId: string }> },
) {
  const session = await getSession();
  if (!session) return err("دسترسی غیرمجاز", 401);
  if (!canEditContent(session.role)) return err("اجازه ویرایش محتوا را ندارید", 403);

  const { id, assetId } = await params;
  const asset = await db.noteAsset.findUnique({
    where: { noteId_assetId: { noteId: id, assetId } },
    select: { storageKey: true },
  });
  if (!asset) return err("دارایی پیدا نشد", 404);

  await db.$transaction([
    db.noteAssetAnnotation.deleteMany({ where: { noteId: id, assetId } }),
    db.noteAsset.delete({ where: { noteId_assetId: { noteId: id, assetId } } }),
  ]);
  try {
    if (asset.storageKey) await deleteObject(asset.storageKey);
  } catch {
    /* best effort */
  }

  return ok({ deleted: true });
}
