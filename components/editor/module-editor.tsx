"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  BookOpen,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  FileQuestion,
  Layers,
  Loader2,
  Plus,
  Save,
  Settings2,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { AppShell } from "@/components/app-shell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { cn, toFa } from "@/lib/utils";
import type { BlockType, ContentBlock } from "@/lib/content-blocks";
import {
  BLOCK_TYPE_LABELS,
  blocksToLessons,
  createBlock,
  createLesson,
  lessonCharCount,
  lessonsToBlocks,
  newBlockId,
  type EditorAsset,
  type EditorLesson,
} from "@/lib/editor-blocks";
import { BLOCK_META, BLOCK_PALETTE_ORDER } from "./block-editor";
import { SortableBlock } from "./sortable-block";
import { uploadImageAsset } from "./upload-image";

export interface ModuleEditorNote {
  id: string;
  title: string;
  cardTitle: string;
  cardDescription: string | null;
  description: string;
  eyebrow: string | null;
  order: number;
  number: number;
  footer: string | null;
  quizTitle: string | null;
  quizDescription: string | null;
  quizNavLabel: string | null;
  blocks: ContentBlock[];
  assets: EditorAsset[];
  questionCount: number;
  flashcardCount: number;
}

interface ModuleEditorProps {
  initialNote: ModuleEditorNote;
  backHref: string;
  backLabel: string;
  /** Only admins may delete a handout. */
  canDeleteNote: boolean;
}

export function ModuleEditor({
  initialNote,
  backHref,
  backLabel,
  canDeleteNote,
}: ModuleEditorProps) {
  const router = useRouter();
  const [meta, setMeta] = useState({
    title: initialNote.title,
    cardTitle: initialNote.cardTitle,
    cardDescription: initialNote.cardDescription ?? "",
    description: initialNote.description,
    eyebrow: initialNote.eyebrow ?? "",
    order: initialNote.order,
    number: initialNote.number,
    footer: initialNote.footer ?? "",
    quizTitle: initialNote.quizTitle ?? "",
    quizDescription: initialNote.quizDescription ?? "",
    quizNavLabel: initialNote.quizNavLabel ?? "",
  });
  const [lessons, setLessons] = useState<EditorLesson[]>(() =>
    blocksToLessons(initialNote.blocks, initialNote.id, initialNote.title),
  );
  const [activeKey, setActiveKey] = useState(
    () =>
      blocksToLessons(initialNote.blocks, initialNote.id, initialNote.title)[0]
        ?.key ?? "",
  );
  const [assets, setAssets] = useState<EditorAsset[]>(initialNote.assets);
  const [dirty, setDirty] = useState(false);
  const [savedAt, setSavedAt] = useState<Date | null>(null);
  const [saving, setSaving] = useState(false);
  const [metaOpen, setMetaOpen] = useState(false);
  const [assetsOpen, setAssetsOpen] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [deletingAssetId, setDeletingAssetId] = useState<string | null>(null);
  const [deletingNote, setDeletingNote] = useState(false);
  const [dragBlockId, setDragBlockId] = useState<string | null>(null);
  const [dropTargetId, setDropTargetId] = useState<string | null>(null);
  const assetInputRef = useRef<HTMLInputElement>(null);

  const activeLesson =
    lessons.find((lesson) => lesson.key === activeKey) ?? lessons[0] ?? null;
  const activeBlocks = activeLesson?.blocks ?? [];

  const totalBlocks = useMemo(
    () => lessons.reduce((total, lesson) => total + lesson.blocks.length, 0),
    [lessons],
  );

  const markDirty = () => {
    setDirty(true);
    setSavedAt(null);
  };

  const updateMeta = (patch: Partial<typeof meta>) => {
    setMeta((current) => ({ ...current, ...patch }));
    markDirty();
  };

  const updateLesson = (key: string, patch: Partial<EditorLesson>) => {
    setLessons((current) =>
      current.map((lesson) => (lesson.key === key ? { ...lesson, ...patch } : lesson)),
    );
    markDirty();
  };

  const setBlocks = (key: string, updater: (blocks: ContentBlock[]) => ContentBlock[]) => {
    setLessons((current) =>
      current.map((lesson) =>
        lesson.key === key ? { ...lesson, blocks: updater(lesson.blocks) } : lesson,
      ),
    );
    markDirty();
  };

  const updateBlock = (blockId: string, next: ContentBlock) => {
    if (!activeLesson) return;
    setBlocks(activeLesson.key, (blocks) =>
      blocks.map((block) => (block.id === blockId ? next : block)),
    );
  };

  const addBlock = (type: BlockType) => {
    if (!activeLesson) return;
    setBlocks(activeLesson.key, (blocks) => [...blocks, createBlock(type)]);
    requestAnimationFrame(() => {
      window.document
        .getElementById(`block-${activeLesson.key}`)
        ?.scrollIntoView({ behavior: "smooth", block: "end" });
    });
  };

  const deleteBlock = (blockId: string) => {
    if (!activeLesson) return;
    setBlocks(activeLesson.key, (blocks) => {
      const next = blocks.filter((block) => block.id !== blockId);
      return next.length ? next : [createBlock("paragraph")];
    });
  };

  const duplicateBlock = (blockId: string) => {
    if (!activeLesson) return;
    setBlocks(activeLesson.key, (blocks) => {
      const index = blocks.findIndex((block) => block.id === blockId);
      if (index < 0) return blocks;
      const copy = { ...blocks[index], id: newBlockId() } as ContentBlock;
      const next = [...blocks];
      next.splice(index + 1, 0, copy);
      return next;
    });
  };

  const moveBlock = (blockId: string, direction: -1 | 1) => {
    if (!activeLesson) return;
    setBlocks(activeLesson.key, (blocks) => {
      const index = blocks.findIndex((block) => block.id === blockId);
      const target = index + direction;
      if (index < 0 || target < 0 || target >= blocks.length) return blocks;
      const next = [...blocks];
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
  };

  const dropBlockOn = (targetBlockId: string) => {
    if (!activeLesson || !dragBlockId || dragBlockId === targetBlockId) {
      setDragBlockId(null);
      setDropTargetId(null);
      return;
    }
    setBlocks(activeLesson.key, (blocks) => {
      const from = blocks.findIndex((block) => block.id === dragBlockId);
      const target = blocks.findIndex((block) => block.id === targetBlockId);
      if (from < 0 || target < 0) return blocks;
      const moved = blocks[from];
      const remaining = blocks.filter((block) => block.id !== dragBlockId);
      const targetIndex = remaining.findIndex((block) => block.id === targetBlockId);
      const insertAt = targetIndex + (from < target ? 1 : 0);
      remaining.splice(insertAt, 0, moved);
      return remaining;
    });
    setDragBlockId(null);
    setDropTargetId(null);
  };

  const addLesson = () => {
    const lesson = createLesson(`درس ${lessons.length + 1}`);
    setLessons((current) => [...current, lesson]);
    setActiveKey(lesson.key);
    markDirty();
  };

  const deleteLesson = (key: string) => {
    const lesson = lessons.find((item) => item.key === key);
    if (!lesson) return;
    if (
      !window.confirm(
        `درس «${lesson.title || "بدون عنوان"}» با همهٔ بلوک‌هایش حذف شود؟`,
      )
    ) {
      return;
    }
    const index = lessons.findIndex((item) => item.key === key);
    const next = lessons.filter((item) => item.key !== key);
    setLessons(next);
    if (activeKey === key) {
      setActiveKey(next[Math.max(0, index - 1)]?.key ?? next[0]?.key ?? "");
    }
    markDirty();
  };

  const moveLesson = (key: string, direction: -1 | 1) => {
    const index = lessons.findIndex((lesson) => lesson.key === key);
    const target = index + direction;
    if (index < 0 || target < 0 || target >= lessons.length) return;
    const next = [...lessons];
    [next[index], next[target]] = [next[target], next[index]];
    setLessons(next);
    markDirty();
  };

  const addAsset = (asset: EditorAsset) => {
    setAssets((current) =>
      [...current.filter((item) => item.assetId !== asset.assetId), asset].sort((a, b) =>
        a.assetId.localeCompare(b.assetId),
      ),
    );
  };

  const uploadAssets = async (files: FileList | null) => {
    if (!files?.length) return;
    setUploading(true);
    let uploaded = 0;
    try {
      for (const file of Array.from(files)) {
        const saved = await uploadImageAsset({ noteId: initialNote.id, file });
        addAsset(saved);
        uploaded += 1;
      }
      toast.success(`${toFa(uploaded)} فایل آپلود شد.`);
      if (assetInputRef.current) assetInputRef.current.value = "";
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "آپلود انجام نشد");
    } finally {
      setUploading(false);
    }
  };

  const deleteAsset = async (assetId: string) => {
    const usage = lessons.reduce(
      (total, lesson) =>
        total +
        lesson.blocks.filter((block) => block.type === "image" && block.assetId === assetId)
          .length,
      0,
    );
    if (
      !window.confirm(
        usage
          ? `این دارایی در ${toFa(usage)} بلوک استفاده شده است. حذف شود؟`
          : `دارایی «${assetId}» حذف شود؟`,
      )
    ) {
      return;
    }
    setDeletingAssetId(assetId);
    try {
      const res = await fetch(
        `/api/modules/${encodeURIComponent(initialNote.id)}/assets/${encodeURIComponent(assetId)}`,
        { method: "DELETE" },
      );
      const data = await res.json().catch(() => null);
      if (!res.ok) throw new Error(data?.error ?? "حذف دارایی انجام نشد");
      setAssets((current) => current.filter((asset) => asset.assetId !== assetId));
      toast.success("دارایی حذف شد.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "حذف انجام نشد");
    } finally {
      setDeletingAssetId(null);
    }
  };

  const save = useCallback(async () => {
    const emptyTitle = lessons.find((lesson) => !lesson.title.trim());
    if (emptyTitle) {
      toast.error("عنوان همهٔ درس‌ها را وارد کنید.");
      return;
    }
    const blockMissingImage = lessons
      .flatMap((lesson) => lesson.blocks)
      .find((block) => block.type === "image" && !block.assetId);
    if (blockMissingImage) {
      toast.error("برای همهٔ بلوک‌های تصویر، یک تصویر انتخاب کنید.");
      return;
    }

    setSaving(true);
    try {
      const res = await fetch(
        `/api/modules/${encodeURIComponent(initialNote.id)}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            title: meta.title.trim(),
            cardTitle: meta.cardTitle.trim(),
            cardDescription: meta.cardDescription.trim() || null,
            description: meta.description,
            eyebrow: meta.eyebrow.trim() || null,
            order: Number(meta.order) || 0,
            number: Number(meta.number) || 0,
            footer: meta.footer.trim() || null,
            quizTitle: meta.quizTitle.trim() || null,
            quizDescription: meta.quizDescription.trim() || null,
            quizNavLabel: meta.quizNavLabel.trim() || null,
            blocks: lessonsToBlocks(lessons),
          }),
        },
      );
      const data = await res.json().catch(() => null);
      if (!res.ok) throw new Error(data?.error ?? "ذخیره انجام نشد");
      setDirty(false);
      setSavedAt(new Date());
      toast.success("تغییرات جزوه ذخیره شد.");
      router.refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "ذخیره انجام نشد");
    } finally {
      setSaving(false);
    }
  }, [initialNote.id, lessons, meta, router]);

  const saveRef = useRef(save);
  useEffect(() => {
    saveRef.current = save;
  }, [save]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "s") {
        event.preventDefault();
        void saveRef.current();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  useEffect(() => {
    if (!dirty) return;
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [dirty]);

  const deleteNote = async () => {
    if (
      !window.confirm(
        `جزوه «${meta.cardTitle}» و همهٔ دارایی‌ها و پیشرفت‌های آن حذف شود؟ این عمل قابل بازگشت نیست.`,
      )
    ) {
      return;
    }
    setDeletingNote(true);
    try {
      const res = await fetch(
        `/api/modules/${encodeURIComponent(initialNote.id)}`,
        { method: "DELETE" },
      );
      const data = await res.json().catch(() => null);
      if (!res.ok) throw new Error(data?.error ?? "حذف جزوه انجام نشد");
      toast.success("جزوه حذف شد.");
      router.push(backHref);
      router.refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "حذف انجام نشد");
      setDeletingNote(false);
    }
  };

  return (
    <AppShell>
      <main className="mx-auto max-w-7xl px-3 pb-10 pt-4 sm:px-6 sm:py-6">
        <div className="sticky top-16 z-30 -mx-3 mb-4 border-b border-border/60 bg-background/90 px-3 py-2.5 backdrop-blur-xl sm:-mx-6 sm:px-6">
          <div className="flex flex-wrap items-center gap-3">
            <Link
              href={backHref}
              className="inline-flex shrink-0 items-center gap-1 text-xs text-muted-foreground hover:text-primary"
            >
              <ArrowRight className="h-3.5 w-3.5" />
              {backLabel}
            </Link>

            <div className="min-w-0 flex-1">
              <h1 className="truncate text-lg font-black sm:text-xl">{meta.cardTitle}</h1>
              <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[10px] text-muted-foreground">
                <Badge variant="secondary">{initialNote.id}</Badge>
                <span>{toFa(lessons.length)} درس</span>
                <span>{toFa(totalBlocks)} بلوک</span>
                <span>{toFa(initialNote.questionCount)} سوال</span>
                {dirty ? (
                  <span className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-400">
                    <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
                    تغییرات ذخیره نشده
                  </span>
                ) : savedAt ? (
                  <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400">
                    <Check className="h-3 w-3" />
                    ذخیره شد
                  </span>
                ) : null}
              </div>
            </div>

            <div className="flex items-center gap-2">
              <Button asChild variant="outline" size="sm" className="rounded-xl">
                <Link href={`/modules/${encodeURIComponent(initialNote.id)}`}>
                  مشاهده
                </Link>
              </Button>
              <Button
                onClick={() => void save()}
                disabled={saving || !dirty}
                size="sm"
                className="rounded-xl"
                title="ذخیره (Ctrl+S)"
              >
                {saving ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Save className="h-4 w-4" />
                )}
                ذخیره
              </Button>
            </div>
          </div>
        </div>

        <div className="grid gap-4 lg:grid-cols-[280px_minmax(0,1fr)]">
          <aside className="lg:sticky lg:top-36 lg:self-start">
            <Card className="border-border/60">
              <CardHeader className="flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="flex items-center gap-1.5 text-sm">
                  <Layers className="h-4 w-4 text-teal-500" />
                  درس‌ها
                </CardTitle>
                <span className="text-[10px] text-muted-foreground">
                  {toFa(lessons.length)}
                </span>
              </CardHeader>
              <CardContent className="space-y-2">
                <div className="max-h-56 space-y-1 overflow-y-auto pl-0.5 lg:max-h-[42vh]">
                  {lessons.length === 0 && (
                    <p className="rounded-xl border border-dashed border-border px-2 py-4 text-center text-[11px] text-muted-foreground">
                      هنوز درسی وجود ندارد.
                    </p>
                  )}
                  {lessons.map((lesson, index) => {
                    const selected = lesson.key === activeLesson?.key;
                    return (
                      <div
                        key={lesson.key}
                        className={cn(
                          "group/lesson flex items-center gap-1 rounded-xl border px-1.5 py-1 transition-colors",
                          selected
                            ? "border-primary/30 bg-primary/10"
                            : "border-transparent hover:bg-muted",
                        )}
                      >
                        <button
                          type="button"
                          onClick={() => setActiveKey(lesson.key)}
                          className="flex min-w-0 flex-1 items-center gap-2 py-1 text-right"
                        >
                          <span
                            className={cn(
                              "grid h-6 w-6 shrink-0 place-items-center rounded-lg text-[10px] font-bold",
                              selected
                                ? "bg-primary text-primary-foreground"
                                : "bg-muted text-muted-foreground",
                            )}
                          >
                            {toFa(index + 1)}
                          </span>
                          <span className="min-w-0">
                            <span
                              className={cn(
                                "block truncate text-xs font-medium",
                                selected ? "text-primary" : "text-foreground",
                              )}
                            >
                              {lesson.title || "بدون عنوان"}
                            </span>
                            <span className="block text-[10px] text-muted-foreground">
                              {toFa(lesson.blocks.length)} بلوک •{" "}
                              {toFa(lessonCharCount(lesson))} نویسه
                            </span>
                          </span>
                        </button>
                        <span className="flex shrink-0 flex-col">
                          <button
                            type="button"
                            onClick={() => moveLesson(lesson.key, -1)}
                            disabled={index === 0}
                            title="بالا"
                            className="rounded p-0.5 text-muted-foreground opacity-60 hover:bg-background hover:text-foreground disabled:opacity-20 group-hover/lesson:opacity-100"
                          >
                            <ChevronUp className="h-3 w-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => moveLesson(lesson.key, 1)}
                            disabled={index === lessons.length - 1}
                            title="پایین"
                            className="rounded p-0.5 text-muted-foreground opacity-60 hover:bg-background hover:text-foreground disabled:opacity-20 group-hover/lesson:opacity-100"
                          >
                            <ChevronDown className="h-3 w-3" />
                          </button>
                        </span>
                      </div>
                    );
                  })}
                </div>

                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={addLesson}
                  className="w-full rounded-xl border-dashed"
                >
                  <Plus className="h-4 w-4" />
                  درس جدید
                </Button>
              </CardContent>
            </Card>

            <Card className="mt-3 border-border/60">
              <button
                type="button"
                onClick={() => setAssetsOpen((current) => !current)}
                className="flex w-full items-center justify-between px-4 py-3 text-sm font-semibold"
              >
                <span className="flex items-center gap-1.5">
                  <Upload className="h-4 w-4 text-amber-500" />
                  کتابخانهٔ دارایی‌ها
                  <span className="text-[10px] font-normal text-muted-foreground">
                    {toFa(assets.length)}
                  </span>
                </span>
                {assetsOpen ? (
                  <ChevronUp className="h-4 w-4 text-muted-foreground" />
                ) : (
                  <ChevronDown className="h-4 w-4 text-muted-foreground" />
                )}
              </button>
              {assetsOpen && (
                <CardContent className="space-y-2 pt-0">
                  <label
                    className="flex cursor-pointer flex-col items-center gap-1 rounded-xl border border-dashed border-border bg-muted/20 px-2 py-4 text-center text-[11px] transition-colors hover:border-teal-500/40"
                    onDragOver={(event) => event.preventDefault()}
                    onDrop={(event) => {
                      event.preventDefault();
                      void uploadAssets(event.dataTransfer.files);
                    }}
                  >
                    {uploading ? (
                      <Loader2 className="h-5 w-5 animate-spin text-teal-500" />
                    ) : (
                      <Upload className="h-5 w-5 text-muted-foreground" />
                    )}
                    <span className="font-medium">
                      {uploading ? "در حال آپلود…" : "آپلود تصویر"}
                    </span>
                    <span className="text-muted-foreground">کلیک یا رها کردن فایل</span>
                    <input
                      ref={assetInputRef}
                      type="file"
                      multiple
                      accept="image/*"
                      className="hidden"
                      disabled={uploading}
                      onChange={(event) => void uploadAssets(event.target.files)}
                    />
                  </label>

                  <div className="max-h-64 space-y-1.5 overflow-y-auto pl-0.5">
                    {assets.length === 0 && (
                      <p className="py-3 text-center text-[11px] text-muted-foreground">
                        هنوز دارایی‌ای وجود ندارد.
                      </p>
                    )}
                    {assets.map((asset) => (
                      <div
                        key={asset.assetId}
                        className="flex items-center gap-1.5 rounded-lg border border-border/50 p-1"
                      >
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-md bg-muted">
                          {asset.mimeType.startsWith("image/") ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={`/api/modules/${encodeURIComponent(initialNote.id)}/assets/${encodeURIComponent(asset.assetId)}/image${asset.version ? `?v=${asset.version}` : ""}`}
                              alt={asset.fileName}
                              className="h-full w-full object-cover"
                              loading="lazy"
                            />
                          ) : (
                            <FileQuestion className="h-4 w-4 text-muted-foreground" />
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-[10px] font-medium">{asset.fileName}</p>
                          <p className="truncate text-[9px] text-muted-foreground">
                            {toFa(Math.max(1, Math.round(asset.size / 1024)))}KB
                          </p>
                        </div>
                        <button
                          type="button"
                          title="کپی شناسه"
                          onClick={() => {
                            void navigator.clipboard?.writeText(asset.assetId);
                            toast.success("شناسه کپی شد.");
                          }}
                          className="rounded p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
                        >
                          <Copy className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          title="حذف دارایی"
                          disabled={deletingAssetId === asset.assetId}
                          onClick={() => void deleteAsset(asset.assetId)}
                          className="rounded p-1 text-muted-foreground hover:bg-destructive/10 hover:text-destructive disabled:opacity-40"
                        >
                          {deletingAssetId === asset.assetId ? (
                            <Loader2 className="h-3 w-3 animate-spin" />
                          ) : (
                            <Trash2 className="h-3 w-3" />
                          )}
                        </button>
                      </div>
                    ))}
                  </div>
                </CardContent>
              )}
            </Card>

            {canDeleteNote && (
              <Card className="mt-3 border-destructive/30">
                <CardContent className="space-y-2 p-3">
                  <p className="text-[11px] leading-5 text-muted-foreground">
                    حذف جزوه همهٔ دارایی‌ها، سوالات و پیشرفت کاربران را پاک می‌کند.
                  </p>
                  <Button
                    variant="destructive"
                    size="sm"
                    className="w-full rounded-xl"
                    onClick={() => void deleteNote()}
                    disabled={deletingNote}
                  >
                    {deletingNote ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Trash2 className="h-4 w-4" />
                    )}
                    حذف کامل جزوه
                  </Button>
                </CardContent>
              </Card>
            )}
          </aside>

          <section className="min-w-0 space-y-4">
            <Card className="border-border/60">
              <button
                type="button"
                onClick={() => setMetaOpen((current) => !current)}
                className="flex w-full items-center justify-between px-4 py-3 text-sm font-semibold"
              >
                <span className="flex items-center gap-1.5">
                  <Settings2 className="h-4 w-4 text-violet-500" />
                  اطلاعات جزوه
                  <span className="hidden text-[10px] font-normal text-muted-foreground sm:inline">
                    عنوان، توضیحات و تنظیمات آزمون
                  </span>
                </span>
                {metaOpen ? (
                  <ChevronUp className="h-4 w-4 text-muted-foreground" />
                ) : (
                  <ChevronDown className="h-4 w-4 text-muted-foreground" />
                )}
              </button>
              {metaOpen && (
                <CardContent className="grid gap-3 pt-0 sm:grid-cols-2">
                  <Field label="عنوان کامل" className="sm:col-span-2">
                    <Input
                      value={meta.title}
                      onChange={(event) => updateMeta({ title: event.target.value })}
                    />
                  </Field>
                  <Field label="عنوان کارت">
                    <Input
                      value={meta.cardTitle}
                      onChange={(event) => updateMeta({ cardTitle: event.target.value })}
                    />
                  </Field>
                  <Field label="برچسب بالای کارت">
                    <Input
                      value={meta.eyebrow}
                      onChange={(event) => updateMeta({ eyebrow: event.target.value })}
                      placeholder="مثلاً پاتولوژی"
                    />
                  </Field>
                  <Field label="توضیح کوتاه کارت" className="sm:col-span-2">
                    <Textarea
                      rows={2}
                      value={meta.cardDescription}
                      onChange={(event) =>
                        updateMeta({ cardDescription: event.target.value })
                      }
                    />
                  </Field>
                  <Field label="توضیحات کامل" className="sm:col-span-2">
                    <Textarea
                      rows={3}
                      value={meta.description}
                      onChange={(event) => updateMeta({ description: event.target.value })}
                    />
                  </Field>
                  <Field label="عنوان آزمون">
                    <Input
                      value={meta.quizTitle}
                      onChange={(event) => updateMeta({ quizTitle: event.target.value })}
                    />
                  </Field>
                  <Field label="برچسب ناوبری آزمون">
                    <Input
                      value={meta.quizNavLabel}
                      onChange={(event) => updateMeta({ quizNavLabel: event.target.value })}
                    />
                  </Field>
                  <Field label="توضیح آزمون" className="sm:col-span-2">
                    <Textarea
                      rows={2}
                      value={meta.quizDescription}
                      onChange={(event) =>
                        updateMeta({ quizDescription: event.target.value })
                      }
                    />
                  </Field>
                  <Field label="ترتیب">
                    <Input
                      type="number"
                      value={meta.order}
                      onChange={(event) =>
                        updateMeta({ order: Number(event.target.value) })
                      }
                    />
                  </Field>
                  <Field label="شماره">
                    <Input
                      type="number"
                      value={meta.number}
                      onChange={(event) =>
                        updateMeta({ number: Number(event.target.value) })
                      }
                    />
                  </Field>
                  <Field label="پانویس" className="sm:col-span-2">
                    <Input
                      value={meta.footer}
                      onChange={(event) => updateMeta({ footer: event.target.value })}
                    />
                  </Field>
                </CardContent>
              )}
            </Card>

            {activeLesson ? (
              <>
                <div className="rounded-2xl border border-border/60 bg-card p-3 sm:p-4">
                  <div className="mb-1 flex items-center justify-between gap-2 text-[11px] text-muted-foreground">
                    <span className="inline-flex items-center gap-1">
                      <BookOpen className="h-3.5 w-3.5 text-teal-500" />
                      درس {toFa(lessons.findIndex((item) => item.key === activeLesson.key) + 1)} از{" "}
                      {toFa(lessons.length)}
                    </span>
                    <span className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => moveLesson(activeLesson.key, -1)}
                        disabled={lessons[0]?.key === activeLesson.key}
                        className="rounded p-1 hover:bg-muted disabled:opacity-30"
                        title="درس قبلی"
                      >
                        <ChevronUp className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => moveLesson(activeLesson.key, 1)}
                        disabled={lessons[lessons.length - 1]?.key === activeLesson.key}
                        className="rounded p-1 hover:bg-muted disabled:opacity-30"
                        title="درس بعدی"
                      >
                        <ChevronDown className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteLesson(activeLesson.key)}
                        className="rounded p-1 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                        title="حذف درس"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </span>
                  </div>
                  <Input
                    value={activeLesson.title}
                    onChange={(event) =>
                      updateLesson(activeLesson.key, { title: event.target.value })
                    }
                    placeholder="عنوان درس…"
                    className="h-11 border-transparent bg-transparent px-1 text-xl font-black shadow-none focus-visible:border-input"
                  />
                  <p className="mt-1 px-1 text-[11px] text-muted-foreground">
                    این عنوان در فهرست درس‌ها و بالای صفحه مطالعه نمایش داده می‌شود.
                  </p>
                </div>

                <div id={`block-${activeLesson.key}`} className="space-y-3">
                  {activeBlocks.length === 0 && (
                    <div className="rounded-2xl border border-dashed border-border py-12 text-center">
                      <p className="text-sm text-muted-foreground">
                        این درس هنوز بلوکی ندارد.
                      </p>
                      <p className="mt-1 text-xs text-muted-foreground">
                        از پایین، اولین بلوک را اضافه کنید.
                      </p>
                    </div>
                  )}
                  {activeBlocks.map((block, index) => (
                    <SortableBlock
                      key={block.id}
                      block={block}
                      index={index}
                      total={activeBlocks.length}
                      noteId={initialNote.id}
                      assets={assets}
                      dragging={dragBlockId === block.id}
                      isDropTarget={dropTargetId === block.id}
                      onChange={(next) => updateBlock(block.id, next)}
                      onAssetSaved={addAsset}
                      onDelete={() => deleteBlock(block.id)}
                      onDuplicate={() => duplicateBlock(block.id)}
                      onMoveUp={() => moveBlock(block.id, -1)}
                      onMoveDown={() => moveBlock(block.id, 1)}
                      onDragStart={() => setDragBlockId(block.id)}
                      onDragEnd={() => {
                        setDragBlockId(null);
                        setDropTargetId(null);
                      }}
                      onDragOver={() => setDropTargetId(block.id)}
                      onDrop={() => dropBlockOn(block.id)}
                    />
                  ))}
                </div>

                <Card className="border-border/60">
                  <CardHeader className="pb-2">
                    <CardTitle className="flex items-center gap-1.5 text-sm">
                      <Plus className="h-4 w-4 text-teal-500" />
                      افزودن بلوک به این درس
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                      {BLOCK_PALETTE_ORDER.map((type) => {
                        const item = BLOCK_META[type];
                        const Icon = item.icon;
                        return (
                          <button
                            key={type}
                            type="button"
                            onClick={() => addBlock(type)}
                            className="flex items-start gap-2 rounded-xl border border-border/60 px-2.5 py-2 text-right transition-colors hover:border-teal-500/40 hover:bg-teal-500/[0.04]"
                          >
                            <span className="mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-muted text-primary">
                              <Icon className="h-3.5 w-3.5" />
                            </span>
                            <span className="min-w-0">
                              <span className="block text-xs font-medium">
                                {BLOCK_TYPE_LABELS[type]}
                              </span>
                              <span className="block truncate text-[10px] text-muted-foreground">
                                {item.hint}
                              </span>
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </CardContent>
                </Card>
              </>
            ) : (
              <div className="rounded-2xl border border-dashed border-border px-4 py-16 text-center">
                <Layers className="mx-auto mb-3 h-10 w-10 text-muted-foreground/40" />
                <p className="text-sm font-medium">این جزوه هنوز درسی ندارد</p>
                <p className="mx-auto mt-1 max-w-sm text-xs leading-6 text-muted-foreground">
                  با ساخت اولین درس، ساختار جزوه شکل می‌گیرد. هر درس می‌تواند شامل
                  تیتر، متن، تصویر، جدول و انواع بلوک‌های دیگر باشد.
                </p>
                <Button onClick={addLesson} className="mt-4 rounded-xl">
                  <Plus className="h-4 w-4" />
                  ساخت اولین درس
                </Button>
              </div>
            )}
          </section>
        </div>

        {dirty && (
          <div className="fixed inset-x-0 bottom-20 z-30 flex justify-center px-4 md:bottom-6">
            <div className="flex items-center gap-3 rounded-full border border-border/60 bg-background/95 px-3 py-1.5 shadow-lg backdrop-blur">
              <span className="inline-flex items-center gap-1.5 text-[11px] text-amber-600 dark:text-amber-400">
                <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
                تغییرات ذخیره نشده
              </span>
              <Button
                size="sm"
                className="rounded-full"
                onClick={() => void save()}
                disabled={saving}
              >
                {saving ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Save className="h-3.5 w-3.5" />
                )}
                ذخیره
              </Button>
              <button
                type="button"
                onClick={() => {
                  setLessons(
                    blocksToLessons(initialNote.blocks, initialNote.id, initialNote.title),
                  );
                  setMeta({
                    title: initialNote.title,
                    cardTitle: initialNote.cardTitle,
                    cardDescription: initialNote.cardDescription ?? "",
                    description: initialNote.description,
                    eyebrow: initialNote.eyebrow ?? "",
                    order: initialNote.order,
                    number: initialNote.number,
                    footer: initialNote.footer ?? "",
                    quizTitle: initialNote.quizTitle ?? "",
                    quizDescription: initialNote.quizDescription ?? "",
                    quizNavLabel: initialNote.quizNavLabel ?? "",
                  });
                  setDirty(false);
                  setSavedAt(null);
                  setActiveKey(
                    blocksToLessons(
                      initialNote.blocks,
                      initialNote.id,
                      initialNote.title,
                    )[0]?.key ?? "",
                  );
                  toast.success("تغییرات ذخیره‌نشده بازگردانی شد.");
                }}
                title="بازگردانی تغییرات ذخیره‌نشده"
                className="rounded-full p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}
      </main>
    </AppShell>
  );
}

function Field({
  label,
  children,
  className,
}: {
  label: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("space-y-1.5", className)}>
      <Label className="text-xs">{label}</Label>
      {children}
    </div>
  );
}
