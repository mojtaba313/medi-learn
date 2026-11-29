"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowLeft, Loader2, Shield, UserCog, Users } from "lucide-react";
import { toast } from "sonner";
import { AppShell } from "@/components/app-shell";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { APP_ROLES, ROLE_LABELS, type AppRole } from "@/lib/roles";
import { formatDate, toFa } from "@/lib/utils";

interface AdminUser {
  id: string;
  name: string;
  username: string;
  role: AppRole;
  createdAt: string;
  noteCount: number;
}

export function AdminUsers({
  initialUsers,
  currentUserId,
}: {
  initialUsers: AdminUser[];
  currentUserId: string;
}) {
  const [users, setUsers] = useState(initialUsers);
  const [busyId, setBusyId] = useState<string | null>(null);

  const updateRole = async (user: AdminUser, role: AppRole) => {
    if (role === user.role) return;
    setBusyId(user.id);
    try {
      const res = await fetch("/api/admin/users", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId: user.id, role }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) throw new Error(data?.error ?? "تغییر نقش انجام نشد");
      setUsers((current) =>
        current.map((item) => (item.id === user.id ? { ...item, role } : item)),
      );
      toast.success(`نقش «${user.name}» به ${ROLE_LABELS[role]} تغییر کرد.`, {
        description: "اعمال نقش جدید پس از ورود مجدد کاربر انجام می‌شود.",
      });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "تغییر نقش انجام نشد");
    } finally {
      setBusyId(null);
    }
  };

  return (
    <AppShell>
      <main className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
        <div className="mb-7 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <div className="mb-1 flex items-center gap-2 text-xs font-medium text-teal-600 dark:text-teal-400">
              <UserCog className="h-3.5 w-3.5" />
              مدیریت دسترسی
            </div>
            <h1 className="text-2xl font-bold sm:text-3xl">کاربران و نقش‌ها</h1>
            <p className="mt-1 max-w-2xl text-sm leading-6 text-muted-foreground">
              نقش <strong>ویرایشگر</strong> اجازهٔ ویرایش جزوه‌های موجود، درس‌ها و
              بلوک‌ها را دارد؛ اما نمی‌تواند جزوهٔ جدید بسازد یا جزوه‌ای را حذف کند.
            </p>
          </div>
          <Button asChild variant="outline" className="rounded-xl">
            <Link href="/admin">
              <ArrowLeft className="h-4 w-4" />
              بازگشت به پنل
            </Link>
          </Button>
        </div>

        <div className="mb-4 flex items-center justify-between text-xs text-muted-foreground">
          <span className="inline-flex items-center gap-1.5">
            <Users className="h-4 w-4 text-teal-500" />
            {toFa(users.length)} کاربر
          </span>
          <span>آخرین نقش‌ها پس از ورود مجدد کاربر اعمال می‌شوند.</span>
        </div>

        <Card className="border-border/60">
          <CardContent className="divide-y divide-border/50 p-0">
            {users.map((user) => {
              const isSelf = user.id === currentUserId;
              return (
                <div
                  key={user.id}
                  className="flex flex-col gap-3 p-3 sm:flex-row sm:items-center sm:justify-between sm:p-4"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <span
                      className={
                        user.role === "ADMIN"
                          ? "grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-teal-500/15 text-teal-600 dark:text-teal-300"
                          : user.role === "EDITOR"
                            ? "grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-violet-500/15 text-violet-600 dark:text-violet-300"
                            : "grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-muted text-muted-foreground"
                      }
                    >
                      {user.role === "ADMIN" ? (
                        <Shield className="h-5 w-5" />
                      ) : (
                        <span className="text-sm font-bold">
                          {user.name.trim().slice(0, 1)}
                        </span>
                      )}
                    </span>
                    <div className="min-w-0">
                      <p className="flex flex-wrap items-center gap-1.5 text-sm font-semibold">
                        {user.name}
                        {isSelf && (
                          <span className="rounded-full bg-primary/10 px-1.5 py-0.5 text-[10px] font-normal text-primary">
                            حساب شما
                          </span>
                        )}
                      </p>
                      <p className="truncate text-[11px] text-muted-foreground" dir="ltr">
                        @{user.username} • {formatDate(user.createdAt)} •{" "}
                        {toFa(user.noteCount)} جزوه
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 sm:w-56">
                    <Select
                      value={user.role}
                      onValueChange={(value) => void updateRole(user, value as AppRole)}
                      disabled={isSelf || busyId === user.id}
                    >
                      <SelectTrigger className="h-9 text-xs">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {APP_ROLES.map((role) => (
                          <SelectItem key={role} value={role}>
                            {ROLE_LABELS[role]}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    {busyId === user.id && (
                      <Loader2 className="h-4 w-4 shrink-0 animate-spin text-muted-foreground" />
                    )}
                  </div>
                </div>
              );
            })}
          </CardContent>
        </Card>
      </main>
    </AppShell>
  );
}
