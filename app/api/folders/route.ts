import { NextRequest } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { getSession } from "@/lib/auth";
import { created, err, ok, readJson } from "@/lib/api";

const schema = z.object({
  name: z.string().trim().min(1, "نام پوشه را وارد کنید").max(80),
  order: z.number().int().min(0).max(10_000).optional(),
});

export async function GET() {
  const session = await getSession();
  if (!session) return err("دسترسی غیرمجاز", 401);

  const folders = await db.folder.findMany({
    orderBy: [{ order: "asc" }, { name: "asc" }],
    include: { _count: { select: { notes: true } } },
  });

  return ok({
    folders: folders.map((folder) => ({
      id: folder.id,
      name: folder.name,
      order: folder.order,
      noteCount: folder._count.notes,
    })),
  });
}

export async function POST(request: NextRequest) {
  const session = await getSession();
  if (!session) return err("دسترسی غیرمجاز", 401);
  if (session.role !== "ADMIN") return err("فقط مدیر دسترسی دارد", 403);

  const parsed = schema.safeParse(await readJson<unknown>(request));
  if (!parsed.success) {
    return err(parsed.error.issues[0]?.message ?? "داده نامعتبر", 422);
  }

  const duplicate = await db.folder.findUnique({
    where: { name: parsed.data.name },
    select: { id: true },
  });
  if (duplicate) return err("پوشه‌ای با این نام وجود دارد", 409);

  const folder = await db.folder.create({ data: parsed.data });

  return created({ folder });
}
