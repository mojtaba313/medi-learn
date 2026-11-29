import { NextRequest } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { getSession } from "@/lib/auth";
import { err, ok, readJson } from "@/lib/api";
import { APP_ROLES, isAdminRole } from "@/lib/roles";

const patchSchema = z.object({
  userId: z.string().min(1),
  role: z.enum(APP_ROLES),
});

export async function GET() {
  const session = await getSession();
  if (!session) return err("دسترسی غیرمجاز", 401);
  if (!isAdminRole(session.role)) return err("فقط مدیر دسترسی دارد", 403);

  const users = await db.user.findMany({
    orderBy: [{ createdAt: "asc" }],
    select: {
      id: true,
      name: true,
      username: true,
      role: true,
      createdAt: true,
      _count: { select: { createdNotes: true } },
    },
  });

  return ok({
    users: users.map((user) => ({
      id: user.id,
      name: user.name,
      username: user.username,
      role: user.role,
      createdAt: user.createdAt.toISOString(),
      noteCount: user._count.createdNotes,
    })),
  });
}

export async function PATCH(request: NextRequest) {
  const session = await getSession();
  if (!session) return err("دسترسی غیرمجاز", 401);
  if (!isAdminRole(session.role)) return err("فقط مدیر دسترسی دارد", 403);

  const parsed = patchSchema.safeParse(await readJson<unknown>(request));
  if (!parsed.success) return err("نقش یا کاربر نامعتبر است", 422);

  const { userId, role } = parsed.data;
  if (userId === session.userId) {
    return err("نمی‌توانید نقش حساب خودتان را تغییر دهید", 422);
  }

  const target = await db.user.findUnique({
    where: { id: userId },
    select: { id: true },
  });
  if (!target) return err("کاربر پیدا نشد", 404);

  const user = await db.user.update({
    where: { id: userId },
    data: { role },
    select: { id: true, name: true, username: true, role: true },
  });

  return ok({ user });
}
