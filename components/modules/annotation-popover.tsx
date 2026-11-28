"use client";

import { useEffect, useState } from "react";
import {
  Highlighter,
  Strikethrough,
  Underline,
  X,
} from "lucide-react";
import {
  TEXT_ANNOTATION_COLORS,
  type TextAnnotation,
  type TextAnnotationColor,
  type TextAnnotationStyle,
} from "@/lib/text-annotations";
import { cn } from "@/lib/utils";

const STYLE_OPTIONS: {
  value: TextAnnotationStyle;
  label: string;
  icon: typeof Highlighter;
}[] = [
  { value: "highlight", label: "هایلایت", icon: Highlighter },
  { value: "underline", label: "زیرخط", icon: Underline },
  { value: "strike", label: "خط‌خوردگی", icon: Strikethrough },
];

const COLOR_LABELS: Record<TextAnnotationColor, string> = {
  yellow: "زرد",
  green: "سبز",
  blue: "آبی",
  pink: "صورتی",
};

const COLOR_CLASSES: Record<TextAnnotationColor, string> = {
  yellow: "bg-yellow-300",
  green: "bg-emerald-300",
  blue: "bg-sky-300",
  pink: "bg-pink-300",
};

const NARROW_QUERY = "(max-width: 400px)";

export function AnnotationPopover({
  annotation,
  position,
  onSave,
  onDelete,
  onClose,
}: {
  annotation: TextAnnotation;
  position: { top: number; left: number };
  onSave: (
    note: string,
    color: TextAnnotationColor,
    style: TextAnnotationStyle,
  ) => void;
  onDelete: () => void;
  onClose: () => void;
}) {
  const [note, setNote] = useState(annotation.note);
  const [color, setColor] = useState<TextAnnotationColor>(annotation.color);
  const [style, setStyle] = useState<TextAnnotationStyle>(
    annotation.style ?? "highlight",
  );
  const [narrow, setNarrow] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return undefined;
    const media = window.matchMedia(NARROW_QUERY);
    const update = () => setNarrow(media.matches);
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);

  return (
    <div
      className={cn(
        "annotation-popover fixed z-50 w-[min(20rem,calc(100vw-1.5rem))] rounded-2xl border border-border bg-popover p-4 text-popover-foreground shadow-2xl",
        narrow &&
          "inset-x-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))] w-auto max-h-[70vh] overflow-y-auto rounded-b-2xl rounded-t-3xl",
      )}
      style={narrow ? undefined : { top: position.top, left: position.left }}
      role="dialog"
      aria-label="ویرایش هایلایت"
      onMouseDown={(event) => event.stopPropagation()}
    >
      {narrow && (
        <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-muted-foreground/30" />
      )}
      <div className="mb-2 flex items-center justify-between">
        <b className="text-sm">ویرایش حاشیه‌نویسی</b>
        <button
          type="button"
          className="rounded-lg p-1.5 text-muted-foreground hover:bg-muted"
          onClick={onClose}
          aria-label="بستن"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <blockquote className="mb-3 line-clamp-3 rounded-xl border-r-2 border-primary/40 bg-muted/50 px-3 py-2 text-xs leading-6 text-muted-foreground">
        {annotation.quote}
      </blockquote>

      <div className="mb-3 grid grid-cols-3 gap-1">
        {STYLE_OPTIONS.map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.value}
              type="button"
              onClick={() => setStyle(item.value)}
              aria-pressed={style === item.value}
              className={cn(
                "flex min-h-11 touch-manipulation flex-col items-center justify-center gap-0.5 rounded-xl border text-[11px] font-medium transition-colors",
                style === item.value
                  ? "border-teal-500/40 bg-teal-500/10 text-teal-700 dark:text-teal-300"
                  : "border-border text-muted-foreground hover:bg-muted",
              )}
            >
              <Icon className="h-4 w-4" />
              {item.label}
            </button>
          );
        })}
      </div>

      <div className="mb-3 flex items-center gap-2">
        {TEXT_ANNOTATION_COLORS.map((item) => (
          <button
            key={item}
            type="button"
            className={cn(
              "h-11 w-11 touch-manipulation rounded-full border-2 transition-transform hover:scale-110",
              COLOR_CLASSES[item],
              color === item ? "border-foreground" : "border-transparent",
            )}
            onClick={() => setColor(item)}
            aria-label={COLOR_LABELS[item]}
            aria-pressed={color === item}
            title={COLOR_LABELS[item]}
          />
        ))}
      </div>

      <textarea
        value={note}
        onChange={(event) => setNote(event.target.value)}
        onFocus={(event) => {
          const target = event.currentTarget;
          window.setTimeout(() => {
            target.scrollIntoView({ block: "center", behavior: "smooth" });
          }, 250);
        }}
        rows={3}
        placeholder="یادداشت روی این هایلایت…"
        className="mb-3 w-full resize-none rounded-xl border border-input bg-background px-3 py-2 text-sm leading-6 outline-none focus:border-primary"
      />

      <div className="flex items-center gap-2">
        <button
          type="button"
          className="min-h-11 flex-1 touch-manipulation rounded-xl bg-primary px-3 py-2 text-sm font-medium text-primary-foreground"
          onClick={() => onSave(note, color, style)}
        >
          ذخیره
        </button>
        <button
          type="button"
          className="min-h-11 touch-manipulation rounded-xl border border-destructive/40 px-3 py-2 text-sm font-medium text-destructive hover:bg-destructive/10"
          onClick={onDelete}
        >
          حذف
        </button>
      </div>
    </div>
  );
}
