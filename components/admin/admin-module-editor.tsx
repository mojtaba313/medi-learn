"use client";

import { useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  BookOpen,
  Braces,
  Copy,
  FileQuestion,
  ImageIcon,
  Loader2,
  Save,
  Trash2,
  Upload,
} from "lucide-react";
import { toast } from "sonner";
import { AppShell } from "@/components/app-shell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { toFa } from "@/lib/utils";

interface EditorAsset {
  assetId: string;
  fileName: string;
  mimeType: string;
  size: number;
  width: number | null;
  height: number | null;
}

interface EditorNote {
  id: string;
  title: string;
  cardTitle: string;
  cardDescription: string | null;
  description: string;
  eyebrow: string | null;
  kind: string;
  order: number;
  number: number;
  footer: string | null;
  quizTitle: string | null;
  quizDescription: string | null;
  quizNavLabel: string | null;
  blocks: unknown[];
  questionCount: number;
  flashcardCount: number;
  assets: EditorAsset[];
}

export function AdminModuleEditor({ initialNote }: { initialNote: EditorNote }) {
  const router = useRouter();
  const fileRef = useRef<HTMLInputElement>(null);
  const [note, setNote] = useState(initialNote);
  const [blocksText, setBlocksText] = useState(
    JSON.stringify(initialNote.blocks ?? [], null, 2),
  );
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [deletingAsset, setDeletingAsset] = useState<string | null>(null);
  const [deletingNote, setDeletingNote] = useState(false);

  const blocksError = useMemo(() => {
    if (!blocksText.trim()) return null;
    try {
      const parsed = JSON.parse(blocksText);
      if (!Array.isArray(parsed)) return "بلوک‌ها باید یک آرایه باشند.";
      return null;
    } catch {
      return "JSON بلوک‌ها معتبر نیست.";
    }
  }, [blocksText]);

  const update = (patch: Partial<EditorNote>) => {
    setNote((current) => ({ ...current, ...patch }));
  };

  const save = async () => {
    if (blocksError) {
      toast.error(blocksError);
      return;
    }
    setSaving(true);
    try {
      const blocks = blocksText.trim() ? JSON.parse(blocksText) : [];
      const res = await fetch(`/api/modules/${encodeURIComponent(note.id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: note.title,
          cardTitle: note.cardTitle,
          cardDescription: note.cardDescription || null,
          description: note.description,
          eyebrow: note.eyebrow || null,
          kind: note.kind,
          order: Number(note.order) || 0,
          number: Number(note.number) || 0,
          footer: note.footer || null,
          quizTitle: note.quizTitle || null,
          quizDescription: note.quizDescription || null,
          quizNavLabel: note.quizNavLabel || null,
          blocks,
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) throw new Error(data?.error ?? "ذخیره انجام نشد");
      toast.success("تغییرات جزوه ذخیره شد.");
      router.refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "ذخیره انجام نشد");
    } finally {
      setSaving(false);
    }
  };

  const uploadAssets = async (files: FileList | null) => {
    if (!files?.length) return;
    setUploading(true);
    let uploaded = 0;
    try {
      for (const file of Array.from(files)) {
        const assetId = file.name.replace(/\.[^.]+$/, "").replace(/[^\w.-]+/g, "-");
        const dimensions = await readImageSize(file);
        const form = new FormData();
        form.set("file", file);
        form.set("assetId", assetId);
        form.set("fileName", file.name);
        form.set("kind", file.type.startsWith("image/") ? "IMAGE" : "PDF");
        if (dimensions) {
          form.set("width", String(dimensions.width));
          form.set("height", String(dimensions.height));
        }
        const res = await fetch(
          `/api/modules/${encodeURIComponent(note.id)}/assets`,
          { method: "POST", body: form },
        );
        const data = await res.json().catch(() => null);
        if (!res.ok) throw new Error(data?.error ?? `آپلود «${file.name}» انجام نشد`);
        const asset = data?.asset as EditorAsset | undefined;
        if (asset) {
          setNote((current) => ({
            ...current,
            assets: [
              ...current.assets.filter((item) => item.assetId !== asset.assetId),
              asset,
            ].sort((a, b) => a.assetId.localeCompare(b.assetId)),
          }));
        }
        uploaded += 1;
      }
      toast.success(`${toFa(uploaded)} فایل آپلود شد.`);
      if (fileRef.current) fileRef.current.value = "";
      router.refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "آپلود انجام نشد");
    } finally {
      setUploading(false);
    }
  };

  const deleteAsset = async (assetId: string) => {
    if (!window.confirm(`دارایی «${assetId}» حذف شود؟`)) return;
    setDeletingAsset(assetId);
    try {
      const res = await fetch(
        `/api/modules/${encodeURIComponent(note.id)}/assets/${encodeURIComponent(assetId)}`,
        { method: "DELETE" },
      );
      const data = await res.json().catch(() => null);
      if (!res.ok) throw new Error(data?.error ?? "حذف دارایی انجام نشد");
      setNote((current) => ({
        ...current,
        assets: current.assets.filter((asset) => asset.assetId !== assetId),
      }));
      toast.success("دارایی حذف شد.");
      router.refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "حذف انجام نشد");
    } finally {
      setDeletingAsset(null);
    }
  };

  const deleteNote = async () => {
    if (
      !window.confirm(
        `جزوه «${note.cardTitle}» و همهٔ دارایی‌ها و پیشرفت‌های آن حذف شود؟ این عمل قابل بازگشت نیست.`,
      )
    ) {
      return;
    }
    setDeletingNote(true);
    try {
      const res = await fetch(`/api/modules/${encodeURIComponent(note.id)}`, {
        method: "DELETE",
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) throw new Error(data?.error ?? "حذف جزوه انجام نشد");
      toast.success("جزوه حذف شد.");
      router.push("/admin/modules");
      router.refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "حذف انجام نشد");
      setDeletingNote(false);
    }
  };

  return (
    <AppShell>
      <main className="mx-auto max-w-6xl px-3 pb-8 pt-5 sm:px-6 sm:py-8">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <Link
              href="/admin/modules"
              className="mb-1 inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-primary"
            >
              <ArrowRight className="h-3.5 w-3.5" />
              بازگشت به مدیریت جزوه‌ها
            </Link>
            <h1 className="truncate text-xl font-black sm:text-2xl">{note.cardTitle}</h1>
            <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground">
              <Badge variant="secondary">{note.id}</Badge>
              <span>{toFa(note.questionCount)} سوال</span>
              <span>{toFa(note.flashcardCount)} فلش‌کارت</span>
              <span>{toFa(note.assets.length)} دارایی</span>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Button asChild variant="outline" className="rounded-xl">
              <Link href={`/modules/${note.id}`}>مشاهده</Link>
            </Button>
            <Button onClick={save} disabled={saving || Boolean(blocksError)} className="rounded-xl">
              {saving ? <Loader2 className="ml-1.5 h-4 w-4 animate-spin" /> : <Save className="ml-1.5 h-4 w-4" />}
              ذخیره
            </Button>
          </div>
        </div>

        <div className="grid gap-4 lg:grid-cols-5">
          <div className="space-y-4 lg:col-span-3">
            <Card className="border-border/60">
              <CardHeader className="pb-3">
                <CardTitle className="flex items-center gap-2 text-base">
                  <BookOpen className="h-4 w-4 text-teal-500" />
                  اطلاعات جزوه
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <Field label="عنوان کامل">
                  <Input value={note.title} onChange={(event) => update({ title: event.target.value })} />
                </Field>
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field label="عنوان کارت">
                    <Input value={note.cardTitle} onChange={(event) => update({ cardTitle: event.target.value })} />
                  </Field>
                  <Field label="برچسب بالای کارت">
                    <Input
                      value={note.eyebrow ?? ""}
                      onChange={(event) => update({ eyebrow: event.target.value })}
                      placeholder="مثلاً پاتولوژی"
                    />
                  </Field>
                </div>
                <Field label="توضیح کوتاه کارت">
                  <Textarea
                    rows={2}
                    value={note.cardDescription ?? ""}
                    onChange={(event) => update({ cardDescription: event.target.value })}
                  />
                </Field>
                <Field label="توضیحات کامل">
                  <Textarea
                    rows={4}
                    value={note.description}
                    onChange={(event) => update({ description: event.target.value })}
                  />
                </Field>
                <div className="grid grid-cols-3 gap-3">
                  <Field label="ترتیب">
                    <Input
                      type="number"
                      value={note.order}
                      onChange={(event) => update({ order: Number(event.target.value) })}
                    />
                  </Field>
                  <Field label="شماره">
                    <Input
                      type="number"
                      value={note.number}
                      onChange={(event) => update({ number: Number(event.target.value) })}
                    />
                  </Field>
                  <Field label="نوع">
                    <Input value={note.kind} onChange={(event) => update({ kind: event.target.value })} />
                  </Field>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field label="عنوان آزمون">
                    <Input
                      value={note.quizTitle ?? ""}
                      onChange={(event) => update({ quizTitle: event.target.value })}
                    />
                  </Field>
                  <Field label="برچسب ناوبری آزمون">
                    <Input
                      value={note.quizNavLabel ?? ""}
                      onChange={(event) => update({ quizNavLabel: event.target.value })}
                    />
                  </Field>
                </div>
                <Field label="توضیح آزمون">
                  <Textarea
                    rows={2}
                    value={note.quizDescription ?? ""}
                    onChange={(event) => update({ quizDescription: event.target.value })}
                  />
                </Field>
              </CardContent>
            </Card>

            <Card className="border-border/60">
              <CardHeader className="pb-3">
                <CardTitle className="flex items-center gap-2 text-base">
                  <Braces className="h-4 w-4 text-violet-500" />
                  بلوک‌های محتوا (JSON)
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs text-muted-foreground">
                    ساختار بلوک‌ها را ویرایش کنید؛ می‌توانید از شناسهٔ دارایی‌های زیر استفاده کنید.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      try {
                        setBlocksText(JSON.stringify(JSON.parse(blocksText), null, 2));
                      } catch {
                        toast.error("JSON معتبر نیست.");
                      }
                    }}
                    className="rounded-lg border border-border px-2 py-1 text-[11px] hover:bg-muted"
                  >
                    مرتب‌سازی
                  </button>
                </div>
                <Textarea
                  value={blocksText}
                  onChange={(event) => setBlocksText(event.target.value)}
                  rows={16}
                  dir="ltr"
                  className="font-mono text-[11px] leading-5"
                  spellCheck={false}
                />
                {blocksError && <p className="mt-2 text-xs text-destructive">{blocksError}</p>}
              </CardContent>
            </Card>
          </div>

          <div className="space-y-4 lg:col-span-2">
            <Card className="border-border/60">
              <CardHeader className="pb-3">
                <CardTitle className="flex items-center gap-2 text-base">
                  <ImageIcon className="h-4 w-4 text-amber-500" />
                  دارایی‌ها
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <label
                  className="flex cursor-pointer flex-col items-center gap-2 rounded-xl border border-dashed border-border bg-muted/20 px-3 py-6 text-center text-xs transition-colors hover:border-teal-500/40 hover:bg-muted/40"
                  onDragOver={(event) => event.preventDefault()}
                  onDrop={(event) => {
                    event.preventDefault();
                    void uploadAssets(event.dataTransfer.files);
                  }}
                >
                  {uploading ? (
                    <Loader2 className="h-6 w-6 animate-spin text-teal-500" />
                  ) : (
                    <Upload className="h-6 w-6 text-muted-foreground" />
                  )}
                  <span className="font-medium">
                    {uploading ? "در حال آپلود…" : "آپلود تصویر یا PDF"}
                  </span>
                  <span className="text-muted-foreground">فایل‌ها را رها کنید یا کلیک کنید</span>
                  <input
                    ref={fileRef}
                    type="file"
                    multiple
                    accept="image/*,.pdf"
                    className="hidden"
                    disabled={uploading}
                    onChange={(event) => void uploadAssets(event.target.files)}
                  />
                </label>

                <div className="max-h-[520px] space-y-2 overflow-y-auto pl-1">
                  {note.assets.length === 0 && (
                    <p className="py-6 text-center text-xs text-muted-foreground">
                      هنوز دارایی‌ای آپلود نشده است.
                    </p>
                  )}
                  {note.assets.map((asset) => (
                    <div
                      key={asset.assetId}
                      className="flex items-center gap-2 rounded-xl border border-border/60 p-2"
                    >
                      <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-muted">
                        {asset.mimeType.startsWith("image/") ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={`/api/modules/${encodeURIComponent(note.id)}/assets/${encodeURIComponent(asset.assetId)}/image`}
                            alt={asset.fileName}
                            className="h-full w-full object-cover"
                            loading="lazy"
                          />
                        ) : (
                          <FileQuestion className="h-5 w-5 text-muted-foreground" />
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-xs font-medium">{asset.assetId}</p>
                        <p className="truncate text-[10px] text-muted-foreground">
                          {asset.fileName} • {toFa(Math.max(1, Math.round(asset.size / 1024)))}KB
                        </p>
                      </div>
                      <button
                        type="button"
                        title="کپی شناسه"
                        onClick={() => {
                          void navigator.clipboard?.writeText(asset.assetId);
                          toast.success("شناسه کپی شد.");
                        }}
                        className="rounded-lg p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground"
                      >
                        <Copy className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        title="حذف دارایی"
                        disabled={deletingAsset === asset.assetId}
                        onClick={() => void deleteAsset(asset.assetId)}
                        className="rounded-lg p-1.5 text-muted-foreground hover:bg-destructive/10 hover:text-destructive disabled:opacity-40"
                      >
                        {deletingAsset === asset.assetId ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Trash2 className="h-3.5 w-3.5" />
                        )}
                      </button>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>

            <Card className="border-destructive/30">
              <CardHeader className="pb-3">
                <CardTitle className="text-base text-destructive">منطقه خطر</CardTitle>
              </CardHeader>
              <CardContent>
                <p className="mb-3 text-xs leading-6 text-muted-foreground">
                  حذف جزوه، دارایی‌ها، سوالات، فلش‌کارت‌ها و پیشرفت کاربران را پاک می‌کند.
                </p>
                <Button
                  variant="destructive"
                  className="w-full rounded-xl"
                  onClick={() => void deleteNote()}
                  disabled={deletingNote}
                >
                  {deletingNote ? (
                    <Loader2 className="ml-1.5 h-4 w-4 animate-spin" />
                  ) : (
                    <Trash2 className="ml-1.5 h-4 w-4" />
                  )}
                  حذف کامل جزوه
                </Button>
              </CardContent>
            </Card>
          </div>
        </div>
      </main>
    </AppShell>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1.5">
      <Label className="text-xs">{label}</Label>
      {children}
    </div>
  );
}

function readImageSize(file: File): Promise<{ width: number; height: number } | null> {
  if (!file.type.startsWith("image/")) return Promise.resolve(null);
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => {
      resolve({ width: image.naturalWidth, height: image.naturalHeight });
      URL.revokeObjectURL(url);
    };
    image.onerror = () => {
      resolve(null);
      URL.revokeObjectURL(url);
    };
    image.src = url;
  });
}
