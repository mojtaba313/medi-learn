"use client";

import { useEffect, useState } from "react";
import {
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Highlighter,
  Lock,
  MousePointer2,
  NotebookPen,
  Strikethrough,
  Underline,
  Unlock,
  X,
} from "lucide-react";
import {
  TEXT_ANNOTATION_COLORS,
  type TextAnnotationColor,
  type TextAnnotationStyle,
} from "@/lib/text-annotations";
import { cn } from "@/lib/utils";

const COLOR_LABELS: Record<TextAnnotationColor, string> = {
  yellow: "زرد",
  green: "سبز",
  blue: "آبی",
  pink: "صورتی",
};

export const TOOL_STYLES: {
  value: TextAnnotationStyle;
  label: string;
  hint: string;
}[] = [
  { value: "highlight", label: "هایلایت", hint: "پس‌زمینه رنگی" },
  { value: "underline", label: "زیرخط", hint: "خط زیر متن" },
  { value: "strike", label: "خط‌خوردگی", hint: "خط روی متن" },
];

const STYLE_ICONS = {
  highlight: Highlighter,
  underline: Underline,
  strike: Strikethrough,
} as const;

const SWATCH_CLASSES: Record<TextAnnotationColor, string> = {
  yellow: "bg-yellow-300",
  green: "bg-emerald-300",
  blue: "bg-sky-300",
  pink: "bg-pink-300",
};

const NARROW_QUERY = "(max-width: 639px)";

export function AnnotationToolbar({
  quote,
  position,
  style,
  color,
  note,
  noteOpen,
  copied,
  onStyleChange,
  onColorChange,
  onNoteChange,
  onToggleNote,
  onCopy,
  onClose,
}: {
  quote: string;
  position: { top: number; left: number };
  style: TextAnnotationStyle;
  color: TextAnnotationColor | null;
  note: string;
  noteOpen: boolean;
  copied: boolean;
  onStyleChange: (style: TextAnnotationStyle) => void;
  onColorChange: (color: TextAnnotationColor) => void;
  onNoteChange: (note: string) => void;
  onToggleNote: () => void;
  onCopy: () => void;
  onClose: () => void;
}) {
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
        "selection-toolbar fixed z-[60] rounded-2xl border border-border bg-popover p-2 text-popover-foreground shadow-2xl",
        narrow
          ? "inset-x-2 bottom-[max(0.5rem,env(safe-area-inset-bottom))] max-h-[75vh] overflow-y-auto rounded-t-3xl"
          : "w-[min(24rem,calc(100vw-1.5rem))]",
      )}
      style={narrow ? undefined : { top: position.top, left: position.left }}
      role="toolbar"
      aria-label="ابزار حاشیه‌نویسی متن"
      onMouseDown={(event) => {
        const target = event.target as HTMLElement;
        if (!target.closest("input, textarea")) event.preventDefault();
      }}
    >
      {narrow && (
        <div className="mx-auto mb-2 h-1 w-10 rounded-full bg-muted-foreground/30" />
      )}

      <div className="mb-2 flex items-start justify-between gap-2">
        <p className="line-clamp-2 flex-1 rounded-lg bg-muted/60 px-2.5 py-1.5 text-[11px] leading-5 text-muted-foreground">
          «{quote}»
        </p>
        <button
          type="button"
          onClick={onClose}
          className="flex h-9 w-9 shrink-0 touch-manipulation items-center justify-center rounded-lg text-muted-foreground hover:bg-muted"
          aria-label="بستن نوار ابزار"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="mb-2 grid grid-cols-3 gap-1">
        {TOOL_STYLES.map((item) => {
          const Icon = STYLE_ICONS[item.value];
          const active = style === item.value;
          return (
            <button
              key={item.value}
              type="button"
              onClick={() => onStyleChange(item.value)}
              aria-pressed={active}
              title={item.hint}
              className={cn(
                "flex min-h-11 touch-manipulation flex-col items-center justify-center gap-0.5 rounded-xl border px-1 py-1.5 text-[11px] font-medium transition-colors",
                active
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

      <div className="grid grid-cols-4 gap-1">
        {TEXT_ANNOTATION_COLORS.map((value) => {
          const active = color === value;
          return (
            <button
              key={value}
              type="button"
              onClick={() => onColorChange(value)}
              title={`اعمال ${TOOL_STYLES.find((item) => item.value === style)?.label} ${COLOR_LABELS[value]}`}
              aria-label={`اعمال رنگ ${COLOR_LABELS[value]}`}
              className={cn(
                "flex min-h-11 touch-manipulation flex-col items-center justify-center gap-1 rounded-xl border px-1 py-1.5 transition-colors active:scale-95",
                active
                  ? "border-teal-500/50 bg-teal-500/10"
                  : "border-transparent hover:bg-muted",
              )}
            >
              <span
                className={cn(
                  "h-6 w-6 rounded-full border border-black/5",
                  SWATCH_CLASSES[value],
                )}
              />
              <span className="text-[10px] font-medium text-muted-foreground">
                {COLOR_LABELS[value]}
              </span>
            </button>
          );
        })}
      </div>

      <div className="mt-2 flex items-center gap-1.5">
        <button
          type="button"
          onClick={onToggleNote}
          aria-pressed={noteOpen}
          className={cn(
            "flex min-h-10 flex-1 touch-manipulation items-center justify-center gap-1.5 rounded-xl border px-2 py-2 text-xs font-medium transition-colors",
            noteOpen
              ? "border-teal-500/40 bg-teal-500/10 text-teal-700 dark:text-teal-300"
              : "border-border text-muted-foreground hover:bg-muted",
          )}
        >
          <NotebookPen className="h-4 w-4" />
          {noteOpen ? "بستن یادداشت" : "یادداشت"}
        </button>
        <button
          type="button"
          onClick={onCopy}
          className="flex min-h-10 touch-manipulation items-center justify-center gap-1.5 rounded-xl border border-border px-3 py-2 text-xs font-medium text-muted-foreground hover:bg-muted"
        >
          {copied ? <Check className="h-4 w-4 text-emerald-500" /> : <Copy className="h-4 w-4" />}
          {copied ? "کپی شد" : "کپی متن"}
        </button>
      </div>

      {noteOpen && (
        <input
          type="text"
          value={note}
          onChange={(event) => onNoteChange(event.target.value)}
          placeholder="یادداشت اختیاری برای این مورد…"
          aria-label="یادداشت اختیاری"
          className="mt-2 h-11 w-full touch-manipulation rounded-xl border border-input bg-background px-3 text-sm outline-none placeholder:text-muted-foreground/70 focus:border-primary"
        />
      )}

      <p className="mt-2 text-center text-[10px] text-muted-foreground">
        یک رنگ را لمس کنید تا با ابزار «
        {TOOL_STYLES.find((item) => item.value === style)?.label}» ثبت شود.
      </p>
    </div>
  );
}

export function AnnotationDock({
  active,
  style,
  color,
  collapsed,
  locked,
  onStyleChange,
  onDisable,
  onColorChange,
  onToggleCollapsed,
  onToggleLock,
}: {
  active: boolean;
  style: TextAnnotationStyle;
  color: TextAnnotationColor;
  collapsed: boolean;
  locked: boolean;
  onStyleChange: (style: TextAnnotationStyle) => void;
  onDisable: () => void;
  onColorChange: (color: TextAnnotationColor) => void;
  onToggleCollapsed: () => void;
  onToggleLock: () => void;
}) {
  return (
    <div
      data-annotation-dock=""
      className="pointer-events-none fixed inset-x-0 bottom-[calc(5.25rem+env(safe-area-inset-bottom))] z-40 flex justify-center px-2 md:bottom-6"
    >
      {collapsed ? (
        <button
          type="button"
          onClick={onToggleCollapsed}
          className={cn(
            "pointer-events-auto flex min-h-11 touch-manipulation items-center gap-2 rounded-full border px-4 text-xs font-medium shadow-xl backdrop-blur transition-colors",
            active
              ? "border-teal-500/40 bg-teal-500/10 text-teal-700 dark:text-teal-300"
              : "border-border bg-popover/95 text-muted-foreground",
          )}
        >
          <Highlighter className="h-4 w-4" />
          ابزار حاشیه‌نویسی
          {active && (
            <span
              className={cn(
                "h-2.5 w-2.5 rounded-full border border-black/10",
                SWATCH_CLASSES[color],
              )}
            />
          )}
          {locked && <Lock className="h-3.5 w-3.5 text-amber-500" />}
          <ChevronUp className="h-4 w-4 opacity-60" />
        </button>
      ) : (
        <div className="pointer-events-auto w-[min(30rem,100%)] rounded-2xl border border-border bg-popover/95 p-2 text-popover-foreground shadow-2xl backdrop-blur">
          <div className="mb-1.5 flex items-center justify-between gap-2 px-1">
            <span className="flex items-center gap-1.5 text-[11px] font-medium">
              <Highlighter className="h-3.5 w-3.5 text-teal-500" />
              ابزار حاشیه‌نویسی
              <span
                className={cn(
                  "rounded-full px-2 py-0.5 text-[10px]",
                  active
                    ? "bg-teal-500/15 text-teal-700 dark:text-teal-300"
                    : "bg-muted text-muted-foreground",
                )}
              >
                {active ? "روشن" : "خاموش"}
              </span>
            </span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={onToggleLock}
                aria-pressed={locked}
                title={
                  locked
                    ? "آزاد کردن کشیدن انگشت (اسکرول عادی)"
                    : "قفل کشیدن: با کشیدن انگشت متن انتخاب می‌شود، نه اسکرول"
                }
                className={cn(
                  "flex min-h-8 touch-manipulation items-center gap-1 rounded-lg border px-2 text-[10px] font-medium transition-colors",
                  locked
                    ? "border-amber-500/50 bg-amber-500/15 text-amber-700 dark:text-amber-300"
                    : "border-border text-muted-foreground hover:bg-muted",
                )}
              >
                {locked ? (
                  <Lock className="h-3.5 w-3.5" />
                ) : (
                  <Unlock className="h-3.5 w-3.5" />
                )}
                {locked ? "قفل" : "آزاد"}
              </button>
              <button
                type="button"
                onClick={onToggleCollapsed}
                aria-label="جمع‌کردن نوار ابزار"
                className="flex h-8 w-8 touch-manipulation items-center justify-center rounded-lg text-muted-foreground hover:bg-muted"
              >
                <ChevronDown className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-4 gap-1">
            {TOOL_STYLES.map((item) => {
              const Icon = STYLE_ICONS[item.value];
              const isActive = active && style === item.value;
              return (
                <button
                  key={item.value}
                  type="button"
                  onClick={() =>
                    isActive ? onDisable() : onStyleChange(item.value)
                  }
                  aria-pressed={isActive}
                  title={item.hint}
                  className={cn(
                    "flex min-h-11 touch-manipulation flex-col items-center justify-center gap-0.5 rounded-xl border px-1 py-1 text-[10px] font-medium transition-colors",
                    isActive
                      ? "border-teal-500/40 bg-teal-500/10 text-teal-700 dark:text-teal-300"
                      : "border-border text-muted-foreground hover:bg-muted",
                  )}
                >
                  <Icon className="h-4 w-4" />
                  {item.label}
                </button>
              );
            })}
            <button
              type="button"
              onClick={onDisable}
              aria-pressed={!active}
              title="حالت انتخاب متن (بدون ثبت خودکار)"
              className={cn(
                "flex min-h-11 touch-manipulation flex-col items-center justify-center gap-0.5 rounded-xl border px-1 py-1 text-[10px] font-medium transition-colors",
                !active
                  ? "border-border bg-muted text-foreground"
                  : "border-border text-muted-foreground hover:bg-muted",
              )}
            >
              <MousePointer2 className="h-4 w-4" />
              انتخاب
            </button>
          </div>

          <div className="mt-1 flex items-center gap-1">
            {TEXT_ANNOTATION_COLORS.map((value) => (
              <button
                key={value}
                type="button"
                onClick={() => onColorChange(value)}
                aria-pressed={color === value}
                aria-label={`رنگ ${COLOR_LABELS[value]}`}
                className={cn(
                  "flex min-h-10 flex-1 touch-manipulation items-center justify-center gap-1.5 rounded-lg border text-[10px] font-medium transition-colors",
                  color === value
                    ? "border-teal-500/40 bg-teal-500/10"
                    : "border-transparent text-muted-foreground hover:bg-muted",
                )}
              >
                <span
                  className={cn(
                    "h-4 w-4 rounded-full border border-black/10",
                    SWATCH_CLASSES[value],
                  )}
                />
                {COLOR_LABELS[value]}
              </button>
            ))}
          </div>

          <p className="mt-1 px-1 text-center text-[10px] leading-5 text-muted-foreground">
            {locked
              ? "قفل روشن است: با کشیدن انگشت روی متن، همان محدوده علامت می‌خورد و صفحه اسکرول نمی‌شود. برای اسکرول، «قفل» را بزنید تا آزاد شود."
              : active
                ? "متن را انتخاب کنید تا فوراً با این تنظیمات ثبت شود؛ می‌توانید پشت سر هم چند جا را علامت بزنید."
                : "یک ابزار را انتخاب کنید تا هر انتخاب متن به‌صورت خودکار ثبت شود."}
          </p>
        </div>
      )}
    </div>
  );
}
