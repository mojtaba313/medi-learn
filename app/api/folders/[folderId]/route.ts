import { NextRequest } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { getSession } from "@/lib/auth";
import { err, ok, readJson } from "@/lib/api";

const schema = z
  .object({
    name: z.string().trim().min(1, "نام پوشه را وارد کنید").max(80).optional(),
    order: z.number().int().min(0).max(10_000).optional(),
  })
  .refine((data) => data.name !== undefined || data.order !== undefined, {
    message: "داده‌ای برای به‌روزرسانی ارسال نشده است",
  });

async function requireAdminSession() {
  const session = await getSession();
  if (!session) return { error: err("دسترسی غیرمجاز", 401) };
  if (session.role !== "ADMIN") return { error: err("فقط مدیر دسترسی دارد", 403) };
  return { session };
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ folderId: string }> },
) {
  const auth = await requireAdminSession();
  if (auth.error) return auth.error;

  const { folderId } = await params;
  const existing = await db.folder.findUnique({
    where: { id: folderId },
    select: { id: true },
  });
  if (!existing) return err("پوشه پیدا نشد", 404);

  const parsed = schema.safeParse(await readJson<unknown>(request));
  if (!parsed.success) {
    return err(parsed.error.issues[0]?.message ?? "داده نامعتبر", 422);
  }

  if (parsed.data.name) {
    const duplicate = await db.folder.findFirst({
      where: { name: parsed.data.name, id: { not: folderId } },
      select: { id: true },
    });
    if (duplicate) return err("پوشه‌ای با این نام وجود دارد", 409);
  }

  const folder = await db.folder.update({
    where: { id: folderId },
    data: parsed.data,
  });

  return ok({ folder });
}

export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ folderId: string }> },
) {
  const auth = await requireAdminSession();
  if (auth.error) return auth.error;

  const { folderId } = await params;
  const existing = await db.folder.findUnique({
    where: { id: folderId },
    select: { id: true },
  });
  if (!existing) return err("پوشه پیدا نشد", 404);

  // Notes keep existing and become unfiled (onDelete: SetNull).
  await db.folder.delete({ where: { id: folderId } });

  return ok({ deleted: true });
}
