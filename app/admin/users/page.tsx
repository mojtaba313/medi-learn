import { requireAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import { AdminUsers } from "@/components/admin/admin-users";

export const dynamic = "force-dynamic";

export const metadata = { title: "کاربران و نقش‌ها" };

export default async function AdminUsersPage() {
  const currentUser = await requireAdmin();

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

  return (
    <AdminUsers
      currentUserId={currentUser.id}
      initialUsers={users.map((user) => ({
        id: user.id,
        name: user.name,
        username: user.username,
        role: user.role,
        createdAt: user.createdAt.toISOString(),
        noteCount: user._count.createdNotes,
      }))}
    />
  );
}
