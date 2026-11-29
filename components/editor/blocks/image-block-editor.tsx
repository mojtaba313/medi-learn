"use client";

import { useRef, useState } from "react";
import { ImagePlus, Loader2, RefreshCw, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { uploadImageAsset } from "@/components/editor/upload-image";
import type { ImageBlockEditorProps } from "./types";

const NONE = "__none";

export function ImageBlockEditor({
  block,
  onChange,
  noteId,
  assets,
  onAssetSaved,
}: ImageBlockEditorProps) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const asset = assets.find((item) => item.assetId === block.assetId);
  const src = asset
    ? `/api/modules/${encodeURIComponent(noteId)}/assets/${encodeURIComponent(asset.assetId)}/image${
        asset.version ? `?v=${asset.version}` : ""
      }`
    : "";

  const handleFile = async (file: File | undefined) => {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      toast.error("فقط فایل تصویری قابل استفاده است.");
      return;
    }
    setUploading(true);
    try {
      const saved = await uploadImageAsset({
        noteId,
        file,
        assetId: block.assetId || undefined,
      });
      onAssetSaved(saved);
      onChange({ ...block, assetId: saved.assetId });
      toast.success(block.assetId ? "تصویر جایگزین شد." : "تصویر افزوده شد.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "آپلود تصویر انجام نشد");
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  return (
    <div className="space-y-3">
      <div
        className={cn(
          "group relative overflow-hidden rounded-xl border border-dashed transition-colors",
          asset ? "border-border/60 bg-muted/20" : "border-border bg-muted/10",
        )}
        onDragOver={(event) => event.preventDefault()}
        onDrop={(event) => {
          event.preventDefault();
          void handleFile(event.dataTransfer.files?.[0]);
        }}
      >
        {src ? (
          <>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={src}
              alt={block.alt || asset?.assetId || "تصویر بلوک"}
              className="mx-auto max-h-80 w-auto object-contain"
              loading="lazy"
            />
            <div className="absolute inset-0 flex items-center justify-center gap-2 bg-black/45 opacity-0 backdrop-blur-[1px] transition-opacity group-hover:opacity-100 group-focus-within:opacity-100">
              <Button
                type="button"
                size="sm"
                variant="secondary"
                onClick={() => fileRef.current?.click()}
                disabled={uploading}
              >
                {uploading ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <RefreshCw className="h-4 w-4" />
                )}
                جایگزینی تصویر
              </Button>
              <Button
                type="button"
                size="sm"
                variant="secondary"
                onClick={() => onChange({ ...block, assetId: "" })}
                title="حذف تصویر از بلوک"
              >
                <Trash2 className="h-4 w-4" />
              </Button>
            </div>
          </>
        ) : (
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            disabled={uploading}
            className="flex w-full flex-col items-center justify-center gap-2 px-4 py-10 text-center"
          >
            {uploading ? (
              <Loader2 className="h-7 w-7 animate-spin text-teal-500" />
            ) : (
              <ImagePlus className="h-7 w-7 text-muted-foreground/60" />
            )}
            <span className="text-sm font-medium">
              {uploading ? "در حال آپلود…" : "افزودن یا رها کردن تصویر"}
            </span>
            <span className="text-xs text-muted-foreground">
              یک تصویر انتخاب کنید یا از کتابخانهٔ دارایی‌ها استفاده کنید
            </span>
          </button>
        )}
        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(event) => void handleFile(event.target.files?.[0])}
        />
      </div>

      {!block.assetId && (
        <p className="rounded-lg bg-amber-500/10 px-2.5 py-1.5 text-[11px] text-amber-700 dark:text-amber-300">
          برای ذخیرهٔ درس، یک تصویر انتخاب کنید.
        </p>
      )}

      <div className="grid gap-2 sm:grid-cols-2">
        <div className="space-y-1">
          <label className="text-[11px] text-muted-foreground">انتخاب از دارایی‌ها</label>
          <Select
            value={block.assetId || NONE}
            onValueChange={(value) =>
              onChange({ ...block, assetId: value === NONE ? "" : value })
            }
          >
            <SelectTrigger className="h-9 text-xs">
              <SelectValue placeholder="انتخاب تصویر" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={NONE}>بدون تصویر</SelectItem>
              {assets
                .filter((item) => item.mimeType.startsWith("image/"))
                .map((item) => (
                  <SelectItem key={item.assetId} value={item.assetId}>
                    {item.fileName}
                  </SelectItem>
                ))}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1">
          <label className="text-[11px] text-muted-foreground">متن جایگزین (alt)</label>
          <Input
            value={block.alt ?? ""}
            onChange={(event) => onChange({ ...block, alt: event.target.value })}
            placeholder="توضیح کوتاه تصویر برای دسترس‌پذیری"
            className="h-9 text-xs"
          />
        </div>
      </div>

      <div className="space-y-1">
        <label className="text-[11px] text-muted-foreground">عنوان تصویر (caption)</label>
        <Input
          value={block.caption ?? ""}
          onChange={(event) => onChange({ ...block, caption: event.target.value })}
          placeholder="زیرنویس تصویر (اختیاری)"
          className="h-9 text-xs"
        />
      </div>
    </div>
  );
}
