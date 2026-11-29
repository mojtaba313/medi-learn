"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  BookOpen,
  FileQuestion,
  Folder,
  ImageIcon,
  Layers,
  Pencil,
  Search,
  Shield,
} from "lucide-react";
import { AppShell } from "@/components/app-shell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { formatDate, toFa } from "@/lib/utils";

interface EditorModuleSummary {
  id: string;
  title: string;
  cardTitle: string;
  description: string;
  eyebrow: string | null;
  folderName: string | null;
  lessonCount: number;
  blockCount: number;
  assetCount: number;
  questionCount: number;
  updatedAt: string;
}

export function EditorModules({
  modules,
  isAdmin,
}: {
  modules: EditorModuleSummary[];
  isAdmin: boolean;
}) {
  const [search, setSearch] = useState("");

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return modules;
    return modules.filter((module) =>
      `${module.cardTitle} ${module.title} ${module.description} ${module.eyebrow ?? ""} ${
        module.folderName ?? ""
      }`
        .toLowerCase()
        .includes(query),
    );
  }, [modules, search]);

  return (
    <AppShell>
      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
        <div className="mb-7 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <div className="mb-1 flex items-center gap-2 text-xs font-medium text-teal-600 dark:text-teal-400">
              <Pencil className="h-3.5 w-3.5" />
              میزکار ویرایش
            </div>
            <h1 className="text-2xl font-bold sm:text-3xl">ویرایش جزوه‌ها</h1>
            <p className="mt-1 max-w-2xl text-sm leading-6 text-muted-foreground">
              درس‌ها، بلوک‌ها و تصاویر جزوه‌های موجود را ویرایش کنید. ویرایشگرها
              امکان ساخت جزوهٔ جدید یا حذف کامل جزوه را ندارند.
            </p>
          </div>
          {isAdmin && (
            <div className="flex flex-wrap items-center gap-2">
              <Button asChild variant="outline" className="rounded-xl">
                <Link href="/admin">
                  <Shield className="h-4 w-4" />
                  پنل مدیریت
                </Link>
              </Button>
              <Button asChild className="rounded-xl">
                <Link href="/admin/modules">
                  ایجاد یا وارد کردن جزوه
                  <ArrowLeft className="h-4 w-4" />
                </Link>
              </Button>
            </div>
          )}
        </div>

        <div className="mb-5 flex flex-wrap items-center gap-3">
          <div className="relative min-w-[14rem] flex-1 sm:max-w-sm">
            <Search className="absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="جستجو در جزوه‌ها…"
              className="h-10 w-full rounded-xl border border-input bg-card pr-9 pl-3 text-sm outline-none focus:border-primary"
            />
          </div>
          <span className="text-xs text-muted-foreground">
            {toFa(filtered.length)} از {toFa(modules.length)} جزوه
          </span>
        </div>

        {filtered.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-border py-16 text-center">
            <BookOpen className="mx-auto mb-3 h-10 w-10 text-muted-foreground/40" />
            <p className="text-sm font-medium">
              {modules.length === 0 ? "هنوز جزوه‌ای وجود ندارد" : "جزوه‌ای پیدا نشد"}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              {modules.length === 0
                ? "برای ویرایش، ابتدا مدیر باید جزوه‌ای ایجاد یا وارد کند."
                : "عبارت جستجو را تغییر دهید."}
            </p>
          </div>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {filtered.map((module) => (
              <Card
                key={module.id}
                className="group border-border/60 transition-colors hover:border-teal-500/40"
              >
                <CardContent className="flex h-full flex-col p-4">
                  <div className="mb-2 flex flex-wrap items-center gap-1.5">
                    {module.eyebrow && <Badge variant="secondary">{module.eyebrow}</Badge>}
                    {module.folderName && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-muted px-2 py-0.5 text-[10px] text-muted-foreground">
                        <Folder className="h-3 w-3 text-teal-500" />
                        {module.folderName}
                      </span>
                    )}
                    <span className="text-[10px] text-muted-foreground">
                      {formatDate(module.updatedAt)}
                    </span>
                  </div>

                  <h2 className="font-semibold leading-7 group-hover:text-teal-600">
                    {module.cardTitle}
                  </h2>
                  <p className="mt-1 line-clamp-2 text-xs leading-6 text-muted-foreground">
                    {module.description}
                  </p>

                  <div className="mt-3 flex flex-wrap items-center gap-3 text-[11px] text-muted-foreground">
                    <span className="inline-flex items-center gap-1">
                      <Layers className="h-3.5 w-3.5 text-teal-500" />
                      {toFa(module.lessonCount)} درس
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <BookOpen className="h-3.5 w-3.5 text-sky-500" />
                      {toFa(module.blockCount)} بلوک
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <ImageIcon className="h-3.5 w-3.5 text-amber-500" />
                      {toFa(module.assetCount)} دارایی
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <FileQuestion className="h-3.5 w-3.5 text-violet-500" />
                      {toFa(module.questionCount)} سوال
                    </span>
                  </div>

                  <div className="mt-4 flex items-center justify-between gap-2 border-t border-border/50 pt-3">
                    <span className="truncate text-[10px] text-muted-foreground">
                      {module.id}
                    </span>
                    <Button asChild size="sm" className="rounded-xl">
                      <Link href={`/editor/modules/${encodeURIComponent(module.id)}`}>
                        <Pencil className="h-3.5 w-3.5" />
                        ویرایش محتوا
                      </Link>
                    </Button>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </main>
    </AppShell>
  );
}
