"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import JSZip from "jszip";
import {
  ArrowLeft,
  BookOpen,
  Brain,
  Check,
  FileJson,
  FileQuestion,
  Folder,
  FolderPlus,
  Loader2,
  Pencil,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { AppShell } from "@/components/app-shell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { toFa, formatDate } from "@/lib/utils";

const ASSET_EXTENSIONS = new Set(["png", "jpg", "jpeg", "webp", "gif", "svg", "pdf"]);

function isAssetName(name: string) {
  const ext = name.toLowerCase().split(".").pop() ?? "";
  return ASSET_EXTENSIONS.has(ext);
}

async function extractZipAndPrepare(zipFile: File) {
  const zip = await JSZip.loadAsync(zipFile);
  const files: { name: string; content: string | ArrayBuffer; isJson: boolean }[] = [];

  for (const [path, entry] of Object.entries(zip.files)) {
    if (entry.dir) continue;
    const normalized = path.replace(/\\/g, "/");
    const fileName = normalized.split("/").pop() ?? "";
    if (!fileName || fileName.startsWith(".") || normalized.includes("__MACOSX")) continue;

    const isJson = fileName.toLowerCase().endsWith(".json");
    const content = isJson ? await entry.async("string") : await entry.async("arraybuffer");
    files.push({ name: fileName, content, isJson });
  }
  return files;
}

function findNoteData(jsonFiles: { name: string; content: string }[]) {
  const noteFile = jsonFiles.find((f) => f.name.toLowerCase() === "note.json");
  const moduleFile = jsonFiles.find((f) => f.name.toLowerCase() === "module.json");

  if (noteFile) {
    return JSON.parse(noteFile.content);
  }
  if (moduleFile) {
    const moduleData = JSON.parse(moduleFile.content);
    const lessons = jsonFiles
      .filter((f) => f !== moduleFile)
      .map((f) => JSON.parse(f.content))
      .filter((item) => item && typeof item.id === "string" && Array.isArray(item.blocks));
    return { module: moduleData, lessons };
  }
  const lessons = jsonFiles
    .map((f) => JSON.parse(f.content))
    .filter((item) => item && typeof item.id === "string" && Array.isArray(item.blocks));
  if (!lessons.length) throw new Error("در فایل ZIP، note.json یا module.json و فایل‌های درس پیدا نشد.");
  return {
    module: {
      id: `note-${Date.now().toString(36)}`,
      title: "جزوه واردشده",
      description: "",
    },
    lessons,
  };
}

interface AdminModule {
  id: string;
  title: string;
  cardTitle: string;
  description: string;
  lessonCount: number;
  questionCount: number;
  flashcardCount: number;
  folderId: string | null;
  createdAt: string;
}

interface FolderOption {
  id: string;
  name: string;
}

interface LessonJson {
  id: string;
  title: string;
  html: string;
  order?: number;
  mins?: string;
  source?: string;
  summary?: string;
}

interface ModuleJson {
  id: string;
  title: string;
  description: string;
  [key: string]: unknown;
}

const isLesson = (value: unknown): value is LessonJson => {
  if (!value || typeof value !== "object") return false;
  const item = value as Record<string, unknown>;
  return (
    typeof item.id === "string" &&
    typeof item.title === "string" &&
    (typeof item.html === "string" || Array.isArray(item.blocks))
  );
};

const isModule = (value: unknown): value is ModuleJson => {
  if (!value || typeof value !== "object") return false;
  const item = value as Record<string, unknown>;
  return (
    typeof item.id === "string" &&
    typeof item.title === "string" &&
    typeof item.description === "string" &&
    !isLesson(value)
  );
};

export function AdminModules({
  initialModules,
  initialFolders,
}: {
  initialModules: AdminModule[];
  initialFolders: FolderOption[];
}) {
  const router = useRouter();
  const [folders, setFolders] = useState<FolderOption[]>(initialFolders);
  const [folderOverrides, setFolderOverrides] = useState<Record<string, string | null>>({});
  const [newFolderName, setNewFolderName] = useState("");
  const [creatingFolder, setCreatingFolder] = useState(false);
  const [folderBusy, setFolderBusy] = useState<string | null>(null);
  const [editingFolder, setEditingFolder] = useState<{ id: string; name: string } | null>(
    null,
  );

  const folderIdOf = (module: AdminModule) =>
    module.id in folderOverrides ? folderOverrides[module.id] : module.folderId;
  const countInFolder = (folderId: string) =>
    initialModules.filter((module) => folderIdOf(module) === folderId).length;

  const createFolder = async () => {
    const name = newFolderName.trim();
    if (!name || creatingFolder) return;
    setCreatingFolder(true);
    try {
      const res = await fetch("/api/folders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) throw new Error(data?.error ?? "ساخت پوشه انجام نشد.");
      setFolders((current) => [...current, { id: data.folder.id, name: data.folder.name }]);
      setNewFolderName("");
      toast.success(`پوشه «${data.folder.name}» ساخته شد`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "خطای ناشناخته");
    } finally {
      setCreatingFolder(false);
    }
  };

  const saveFolderName = async () => {
    if (!editingFolder) return;
    const name = editingFolder.name.trim();
    if (!name) return;
    const { id } = editingFolder;
    setFolderBusy(id);
    try {
      const res = await fetch(`/api/folders/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) throw new Error(data?.error ?? "تغییر نام پوشه انجام نشد.");
      setFolders((current) =>
        current.map((folder) => (folder.id === id ? { ...folder, name } : folder)),
      );
      setEditingFolder(null);
      toast.success("نام پوشه تغییر کرد");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "خطای ناشناخته");
    } finally {
      setFolderBusy(null);
    }
  };

  const deleteFolder = async (folder: FolderOption) => {
    if (
      !window.confirm(
        `پوشه «${folder.name}» حذف شود؟ جزوه‌های داخل آن بدون پوشه می‌شوند.`,
      )
    ) {
      return;
    }
    setFolderBusy(folder.id);
    try {
      const res = await fetch(`/api/folders/${folder.id}`, { method: "DELETE" });
      const data = await res.json().catch(() => null);
      if (!res.ok) throw new Error(data?.error ?? "حذف پوشه انجام نشد.");
      setFolders((current) => current.filter((item) => item.id !== folder.id));
      setFolderOverrides((current) => {
        const next: Record<string, string | null> = { ...current };
        for (const [moduleId, value] of Object.entries(current)) {
          if (value === folder.id) next[moduleId] = null;
        }
        return next;
      });
      toast.success("پوشه حذف شد");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "خطای ناشناخته");
    } finally {
      setFolderBusy(null);
    }
  };

  const moveToFolder = async (moduleId: string, folderId: string | null) => {
    setFolderBusy(moduleId);
    try {
      const res = await fetch(`/api/modules/${moduleId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ folderId }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) throw new Error(data?.error ?? "تغییر پوشه انجام نشد.");
      setFolderOverrides((current) => ({ ...current, [moduleId]: folderId }));
      toast.success(folderId ? "جزوه به پوشه منتقل شد" : "جزوه از پوشه خارج شد");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "خطای ناشناخته");
    } finally {
      setFolderBusy(null);
    }
  };
  const inputRef = useRef<HTMLInputElement>(null);
  const [files, setFiles] = useState<File[]>([]);
  const [uploading, setUploading] = useState(false);
  const [phase, setPhase] = useState("");
  const [error, setError] = useState("");
  const folderRef = useRef<HTMLInputElement>(null);

  const addFiles = (list: FileList | null) => {
    if (!list) return;
    setFiles((current) => [...current, ...Array.from(list)]);
    setError("");
  };

  const importFiles = async () => {
    if (!files.length) {
      setError("ابتدا فایل‌های JSON را انتخاب کنید.");
      return;
    }

    setUploading(true);
    setError("");

    try {
      const zipFile = files.find((file) => file.name.toLowerCase().endsWith(".zip"));
      if (zipFile) {
        setPhase("در حال باز کردن فایل ZIP و آماده‌سازی جزوه…");
        const extracted = await extractZipAndPrepare(zipFile);

        const jsonFiles = extracted.filter((f) => f.isJson) as { name: string; content: string }[];
        const assetFiles = extracted.filter((f) => !f.isJson && isAssetName(f.name));

        if (!jsonFiles.length) {
          throw new Error("فایل جزوه (module.json یا note.json) در ZIP پیدا نشد.");
        }

        const noteData = findNoteData(jsonFiles);

        const form = new FormData();
        // Server's normalizeNoteData expects { module, lessons } directly, not wrapped in { note: ... }
        if (noteData.module && noteData.lessons) {
          form.set("payload", JSON.stringify({ module: noteData.module, lessons: noteData.lessons }));
        } else {
          // note.json case
          form.set("payload", JSON.stringify(noteData));
        }
        for (const file of assetFiles) {
          form.append("assets", new File([file.content], file.name));
        }

        setPhase(`در حال آپلود ${toFa(assetFiles.length)} دارایی و ذخیرهٔ جزوه…`);
        const res = await fetch("/api/modules/import", {
          method: "POST",
          body: form,
        });
        const data = await res.json().catch(() => null);
        if (!res.ok) throw new Error(data?.error ?? "وارد کردن فایل ZIP انجام نشد.");
        toast.success(
          `جزوه «${data.note?.title ?? "بدون عنوان"}» وارد شد: ${toFa(data.counts.blocks)} بلوک، ${toFa(data.counts.questions)} سوال، ${toFa(data.counts.flashcards)} فلش‌کارت، ${toFa(data.counts.assets)} دارایی`,
        );
        setFiles([]);
        if (inputRef.current) inputRef.current.value = "";
        router.refresh();
        return;
      }

      const jsonFiles = files.filter((file) => file.type === "application/json" || file.name.endsWith(".json"));
      const assetFiles = files.filter((file) => !(file.type === "application/json" || file.name.endsWith(".json")));

      if (!jsonFiles.length) {
        throw new Error("فایل جزوه (module.json یا note.json) پیدا نشد.");
      }

      setPhase("در حال خواندن فایل‌های JSON…");
      let moduleData: ModuleJson | null = null;
      const lessons: LessonJson[] = [];

      for (const file of jsonFiles) {
        const text = await file.text();
        let parsed: unknown;
        try {
          parsed = JSON.parse(text);
        } catch {
          throw new Error(`فایل «${file.name}» JSON معتبر نیست.`);
        }

        if (Array.isArray(parsed)) {
          for (const item of parsed) {
            if (isLesson(item)) lessons.push(item);
          }
          continue;
        }

        const lowerName = file.name.toLowerCase();
        if (lowerName === "note.json") {
          moduleData = parsed as ModuleJson;
          continue;
        }

        if (lowerName === "module.json") {
          moduleData = parsed as ModuleJson;
          const bundled = (parsed as { lessons?: unknown }).lessons;
          if (Array.isArray(bundled)) {
            for (const item of bundled) {
              if (isLesson(item)) lessons.push(item);
            }
          }
          continue;
        }

        if (isLesson(parsed)) {
          lessons.push(parsed);
          continue;
        }

        if (isModule(parsed)) {
          moduleData = parsed;
          const bundled = (parsed as { lessons?: unknown }).lessons;
          if (Array.isArray(bundled)) {
            for (const item of bundled) {
              if (isLesson(item)) lessons.push(item);
            }
          }
        }
      }

      if (!moduleData) throw new Error("فایل جزوه (module.json یا note.json) پیدا نشد.");
      const hasNoteBlocks = Array.isArray((moduleData as { blocks?: unknown }).blocks);
      if (!lessons.length && !hasNoteBlocks) throw new Error("هیچ فایل درسی پیدا نشد.");

      const form = new FormData();
      form.set("payload", JSON.stringify({ module: moduleData, lessons }));
      for (const file of assetFiles) {
        form.append("assets", file);
      }

      setPhase(`در حال آپلود ${toFa(assetFiles.length)} دارایی و ذخیرهٔ جزوه…`);
      const res = await fetch("/api/modules/import", {
        method: "POST",
        body: form,
      });
      const data = await res.json().catch(() => null);

      if (!res.ok) {
        throw new Error(data?.error ?? "وارد کردن جزوه انجام نشد.");
      }

      toast.success(
        `جزوه «${moduleData.title}» وارد شد: ${lessons.length ? `${toFa(lessons.length)} درس، ` : ""}${toFa(
          data.counts.blocks,
        )} بلوک، ${toFa(data.counts.questions)} سوال، ${toFa(data.counts.flashcards)} فلش‌کارت${data.counts.assets ? `، ${toFa(data.counts.assets)} دارایی` : ""}`,
      );
      setFiles([]);
      if (inputRef.current) inputRef.current.value = "";
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "خطای ناشناخته");
    } finally {
      setUploading(false);
      setPhase("");
    }
  };

  return (
    <AppShell>
      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
        <div className="mb-8 flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <div className="mb-1 flex items-center gap-2 text-xs font-medium text-teal-600 dark:text-teal-400">
              <BookOpen className="h-3.5 w-3.5" />
              مدیریت محتوا
            </div>
            <h1 className="text-2xl font-bold sm:text-3xl">جزوه‌های مطالعه</h1>
            <p className="mt-1 text-muted-foreground">
              جزوه‌های JSON و درس‌های آن‌ها را وارد یا به‌روزرسانی کنید.
            </p>
          </div>
          <Button asChild variant="outline" className="rounded-xl">
            <Link href="/admin">
              <ArrowLeft className="ml-2 h-4 w-4" />
              بازگشت به پنل
            </Link>
          </Button>
        </div>

        <Card className="mb-8 border-border/60">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Upload className="h-4 w-4 text-teal-500" />
              وارد کردن جزوه
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <p className="text-sm leading-7 text-muted-foreground">
              فایل <code className="rounded bg-muted px-1">module.json</code> و همهٔ
              فایل‌های درس (مثل <code className="rounded bg-muted px-1">01-*.json</code>)
              را یکجا انتخاب کنید. اگر فایل جزوه شامل آرایهٔ{" "}
              <code className="rounded bg-muted px-1">lessons</code> باشد، فقط همان یک
              فایل کافی است.
            </p>

            <label
              onDragOver={(event) => event.preventDefault()}
              onDrop={(event) => {
                event.preventDefault();
                addFiles(event.dataTransfer.files);
              }}
              className="flex cursor-pointer flex-col items-center justify-center rounded-2xl border border-dashed border-border bg-muted/20 px-4 py-10 text-center transition-colors hover:border-teal-500/40 hover:bg-muted/40"
            >
              <FileJson className="mb-3 h-9 w-9 text-muted-foreground/60" />
              <span className="text-sm font-medium">
                فایل‌ها را اینجا رها کنید یا کلیک کنید
              </span>
              <span className="mt-1 text-xs text-muted-foreground">
                فایل‌های JSON و دارایی (تصویر/پیدیاف)
              </span>
              <input
                ref={inputRef}
                type="file"
                accept="application/zip,.zip,application/json,.json,.jpg,.jpeg,.png,.webp,.gif,.pdf"
                multiple
                className="hidden"
                onChange={(event) => addFiles(event.target.files)}
              />
            </label>

            <div className="flex flex-wrap items-center gap-2 text-xs">
              <button
                type="button"
                onClick={() => folderRef.current?.click()}
                className="rounded-lg border border-border px-3 py-1.5 font-medium hover:bg-muted"
              >
                انتخاب پوشهٔ کامل جزوه
              </button>
              <span className="text-muted-foreground">
                یا یک فایل ZIP شامل module.json، پوشهٔ lessons و assets را انتخاب کنید.
              </span>
              <input
                ref={folderRef}
                type="file"
                multiple
                className="hidden"
                {...({ webkitdirectory: "true", directory: "true" } as Record<string, string>)}
                onChange={(event) => addFiles(event.target.files)}
              />
            </div>

            {files.length > 0 && (
              <div className="space-y-2">
                {files.map((file, index) => (
                  <div
                    key={`${file.name}-${index}`}
                    className="flex items-center justify-between gap-2 rounded-xl bg-muted/40 px-3 py-2 text-xs"
                  >
                    <span className="truncate">{file.name}</span>
                    <button
                      type="button"
                      onClick={() =>
                        setFiles((current) => current.filter((_, i) => i !== index))
                      }
                      className="text-muted-foreground hover:text-destructive"
                    >
                      حذف
                    </button>
                  </div>
                ))}
              </div>
            )}

            {error && (
              <div className="rounded-xl border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
                {error}
              </div>
            )}

            {uploading && phase && (
              <p className="rounded-xl bg-teal-500/10 px-3 py-2 text-xs text-teal-700 dark:text-teal-300">
                {phase}
              </p>
            )}

            <div className="flex items-center gap-2">
              <Button onClick={importFiles} disabled={uploading || files.length === 0}>
                {uploading ? (
                  <Loader2 className="ml-2 h-4 w-4 animate-spin" />
                ) : (
                  <Upload className="ml-2 h-4 w-4" />
                )}
                {uploading ? "در حال وارد کردن…" : "وارد کردن جزوه"}
              </Button>
              {files.length > 0 && (
                <Button
                  variant="outline"
                  onClick={() => {
                    setFiles([]);
                    setError("");
                    if (inputRef.current) inputRef.current.value = "";
                  }}
                  disabled={uploading}
                >
                  پاک کردن
                </Button>
              )}
            </div>
          </CardContent>
        </Card>

        <Card className="mb-8 border-border/60">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Folder className="h-4 w-4 text-teal-500" />
              پوشه‌ها
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <p className="text-sm leading-7 text-muted-foreground">
              جزوه‌ها را در پوشه دسته‌بندی کنید تا دانشجویان سریع‌تر جزوهٔ موردنظر را پیدا
              کنند. هر جزوه در یک پوشه قرار می‌گیرد.
            </p>
            <form
              className="flex flex-wrap items-center gap-2"
              onSubmit={(event) => {
                event.preventDefault();
                void createFolder();
              }}
            >
              <input
                value={newFolderName}
                onChange={(event) => setNewFolderName(event.target.value)}
                placeholder="نام پوشهٔ جدید (مثلاً باکتری‌شناسی)"
                maxLength={80}
                className="h-10 min-w-[16rem] flex-1 rounded-xl border border-input bg-card px-3 text-sm outline-none focus:ring-2 focus:ring-ring"
              />
              <Button type="submit" disabled={!newFolderName.trim() || creatingFolder}>
                {creatingFolder ? (
                  <Loader2 className="ml-2 h-4 w-4 animate-spin" />
                ) : (
                  <FolderPlus className="ml-2 h-4 w-4" />
                )}
                افزودن پوشه
              </Button>
            </form>

            {folders.length === 0 ? (
              <p className="rounded-xl border border-dashed border-border px-3 py-3 text-xs text-muted-foreground">
                هنوز پوشه‌ای ساخته نشده است.
              </p>
            ) : (
              <div className="grid gap-2 sm:grid-cols-2">
                {folders.map((folder) =>
                  editingFolder?.id === folder.id ? (
                    <div
                      key={folder.id}
                      className="flex items-center gap-1.5 rounded-xl border border-teal-500/40 bg-teal-500/5 px-2 py-1.5"
                    >
                      <input
                        autoFocus
                        value={editingFolder.name}
                        onChange={(event) =>
                          setEditingFolder({ id: folder.id, name: event.target.value })
                        }
                        onKeyDown={(event) => {
                          if (event.key === "Enter") {
                            event.preventDefault();
                            void saveFolderName();
                          }
                          if (event.key === "Escape") setEditingFolder(null);
                        }}
                        maxLength={80}
                        className="h-8 min-w-0 flex-1 rounded-lg border border-input bg-card px-2 text-sm outline-none focus:ring-2 focus:ring-ring"
                      />
                      <button
                        type="button"
                        onClick={() => void saveFolderName()}
                        disabled={folderBusy === folder.id || !editingFolder.name.trim()}
                        title="ذخیره"
                        className="rounded-lg p-1.5 text-muted-foreground hover:bg-muted hover:text-teal-600 disabled:opacity-40"
                      >
                        {folderBusy === folder.id ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <Check className="h-4 w-4" />
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingFolder(null)}
                        title="انصراف"
                        className="rounded-lg p-1.5 text-muted-foreground hover:bg-muted"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>
                  ) : (
                    <div
                      key={folder.id}
                      className="flex items-center justify-between gap-2 rounded-xl border border-border/60 bg-muted/20 px-3 py-2 text-sm"
                    >
                      <span className="flex min-w-0 items-center gap-2">
                        <Folder className="h-4 w-4 shrink-0 text-teal-500" />
                        <span className="truncate">{folder.name}</span>
                        <span className="shrink-0 text-xs text-muted-foreground">
                          {toFa(countInFolder(folder.id))} جزوه
                        </span>
                      </span>
                      <span className="flex shrink-0 items-center gap-1">
                        <button
                          type="button"
                          onClick={() =>
                            setEditingFolder({ id: folder.id, name: folder.name })
                          }
                          title="تغییر نام"
                          className="rounded-lg p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void deleteFolder(folder)}
                          disabled={folderBusy === folder.id}
                          title="حذف پوشه"
                          className="rounded-lg p-1.5 text-muted-foreground hover:bg-muted hover:text-destructive disabled:opacity-40"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </span>
                    </div>
                  ),
                )}
              </div>
            )}
          </CardContent>
        </Card>

        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-semibold">جزوه‌های موجود</h2>
          <span className="text-xs text-muted-foreground">
            {toFa(initialModules.length)} جزوه
          </span>
        </div>

        {initialModules.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-border py-16 text-center text-muted-foreground">
            هنوز جزوهی وارد نشده است.
          </div>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {initialModules.map((module) => (
              <Card key={module.id} className="border-border/60">
                <CardContent className="p-4">
                  <div className="mb-2 flex flex-wrap items-center gap-2">
                    <Badge variant="secondary">{module.id}</Badge>
                    <span className="text-xs text-muted-foreground">
                      {formatDate(module.createdAt)}
                    </span>
                  </div>
                  <h3 className="font-semibold leading-7">{module.cardTitle}</h3>
                  <p className="mt-1 line-clamp-2 text-xs leading-6 text-muted-foreground">
                    {module.description}
                  </p>
                  <div className="mt-3 flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
                    <span className="inline-flex items-center gap-1">
                      <BookOpen className="h-3.5 w-3.5 text-teal-500" />
                      {toFa(module.lessonCount)} درس
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <FileQuestion className="h-3.5 w-3.5 text-violet-500" />
                      {toFa(module.questionCount)} سوال
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Brain className="h-3.5 w-3.5 text-amber-500" />
                      {toFa(module.flashcardCount)} فلش‌کارت
                    </span>
                  </div>
                  <div className="mt-3 flex items-center gap-2 text-xs">
                    <span className="flex shrink-0 items-center gap-1 text-muted-foreground">
                      <Folder className="h-3.5 w-3.5 text-teal-500" />
                      پوشه
                    </span>
                    <Select
                      value={folderIdOf(module) ?? "none"}
                      onValueChange={(value) =>
                        void moveToFolder(module.id, value === "none" ? null : value)
                      }
                      disabled={folderBusy === module.id}
                    >
                      <SelectTrigger className="h-8 flex-1 rounded-lg text-xs">
                        <SelectValue placeholder="بدون پوشه" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="none">بدون پوشه</SelectItem>
                        {folders.map((folder) => (
                          <SelectItem key={folder.id} value={folder.id}>
                            {folder.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    {folderBusy === module.id && (
                      <Loader2 className="h-3.5 w-3.5 animate-spin text-muted-foreground" />
                    )}
                  </div>

                  <div className="mt-4 flex items-center justify-end gap-2">
                    <Link
                      href={`/admin/modules/${module.id}`}
                      className="inline-flex items-center gap-1 rounded-xl border border-border px-3 py-1.5 text-xs font-medium hover:bg-muted"
                    >
                      ویرایش
                    </Link>
                    <Link
                      href={`/modules/${module.id}`}
                      className="inline-flex items-center gap-1 rounded-xl bg-primary/10 px-3 py-1.5 text-xs font-medium text-primary hover:bg-primary/20"
                    >
                      مشاهده جزوه
                      <ArrowLeft className="h-3.5 w-3.5" />
                    </Link>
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
