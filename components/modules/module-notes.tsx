"use client";

import { useMemo, useState } from "react";
import {
  CheckSquare,
  Download,
  Highlighter,
  Image as ImageIcon,
  NotebookPen,
  PencilLine,
  Search,
  Trash2,
} from "lucide-react";
import type { NoteData } from "@/components/modules/types";
import type { AnnotationElement } from "@/lib/annotations";
import type { TextAnnotation } from "@/lib/text-annotations";
import { cn, toFa } from "@/lib/utils";

const TEXT_COLOR_CLASSES: Record<string, string> = {
  yellow: "bg-yellow-300",
  green: "bg-emerald-300",
  blue: "bg-sky-300",
  pink: "bg-pink-300",
};

const IMAGE_COLOR_LABELS: Record<string, string> = {
  "#facc15": "زرد",
  "#3b82f6": "آبی",
  "#22c55e": "سبز",
  "#ef4444": "قرمز",
  "#a855f7": "بنفش",
  "#ec4899": "صورتی",
  "#0f172a": "مشکی",
  "#ffffff": "سفید",
};

const TEXT_COLOR_LABELS: Record<string, string> = {
  yellow: "زرد",
  green: "سبز",
  blue: "آبی",
  pink: "صورتی",
};

const TEXT_STYLE_LABELS: Record<string, string> = {
  highlight: "هایلایت",
  underline: "زیرخط",
  strike: "خط‌خوردگی",
};

const downloadText = (filename: string, text: string) => {
  const blob = new Blob([text], { type: "text/markdown;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
};

interface ImageAnnotationEntry {
  assetId: string;
  lesson: NoteData;
  url: string;
  width: number;
  height: number;
  strokes: AnnotationElement[];
  colors: string[];
}

interface ModuleNotesProps {
  moduleTitle: string;
  lessons: NoteData[];
  notes: Record<string, string>;
  annotations: TextAnnotation[];
  imageAnnotations: Record<string, AnnotationElement[]>;
  onOpenLesson: (id: string) => void;
  onDeleteNote: (id: string) => void;
  onDeleteTextAnnotations: (ids: string[]) => void;
  onDeleteImageAnnotations: (assetIds: string[]) => void;
}

const strokeBounds = (strokes: AnnotationElement[], fallbackWidth: number, fallbackHeight: number) => {
  let width = 0;
  let height = 0;
  for (const stroke of strokes) {
    for (const point of stroke.points) {
      if (point.x > width) width = point.x;
      if (point.y > height) height = point.y;
    }
  }
  return {
    width: Math.max(1, width || fallbackWidth),
    height: Math.max(1, height || fallbackHeight),
  };
};

export function ModuleNotes({
  moduleTitle,
  lessons,
  notes,
  annotations,
  imageAnnotations,
  onOpenLesson,
  onDeleteNote,
  onDeleteTextAnnotations,
  onDeleteImageAnnotations,
}: ModuleNotesProps) {
  const [query, setQuery] = useState("");
  const [lessonFilter, setLessonFilter] = useState("all");
  const [colorFilter, setColorFilter] = useState("all");
  const [selected, setSelected] = useState<Set<string>>(new Set());

  const lessonBySlug = useMemo(
    () => new Map(lessons.map((lesson) => [lesson.id, lesson])),
    [lessons],
  );

  const noteEntries = useMemo(
    () =>
      Object.entries(notes)
        .filter(([, text]) => text.trim())
        .map(([id, text]) => ({ lesson: lessonBySlug.get(id), id, text }))
        .filter((entry) => entry.lesson),
    [lessonBySlug, notes],
  );

  const imageEntries = useMemo(() => {
    const entries: ImageAnnotationEntry[] = [];
    const seen = new Set<string>();
    for (const lesson of lessons) {
      for (const [assetId, asset] of Object.entries(lesson.assets ?? {})) {
        if (seen.has(assetId)) continue;
        const strokes = imageAnnotations[assetId];
        if (!strokes || strokes.length === 0) continue;
        seen.add(assetId);
        const bounds = strokeBounds(strokes, asset.width ?? 600, asset.height ?? 450);
        entries.push({
          assetId,
          lesson,
          url: asset.url,
          width: bounds.width,
          height: bounds.height,
          strokes,
          colors: Array.from(new Set(strokes.map((stroke) => stroke.color))),
        });
      }
    }
    return entries;
  }, [imageAnnotations, lessons]);

  const colorOptions = useMemo(() => {
    const options = new Map<string, string>();
    for (const annotation of annotations) {
      options.set(
        annotation.color,
        TEXT_COLOR_LABELS[annotation.color] ?? annotation.color,
      );
    }
    for (const entry of imageEntries) {
      for (const color of entry.colors) {
        options.set(color, IMAGE_COLOR_LABELS[color] ?? color);
      }
    }
    return Array.from(options.entries());
  }, [annotations, imageEntries]);

  const textEntries = useMemo(() => {
    const search = query.trim().toLowerCase();
    return annotations.filter((annotation) => {
      const lesson = lessonBySlug.get(annotation.lessonSlug);
      if (lessonFilter !== "all" && annotation.lessonSlug !== lessonFilter) return false;
      if (colorFilter !== "all" && annotation.color !== colorFilter) return false;
      if (!search) return true;
      return `${annotation.quote} ${annotation.note} ${lesson?.title ?? ""}`
        .toLowerCase()
        .includes(search);
    });
  }, [annotations, colorFilter, lessonBySlug, lessonFilter, query]);

  const filteredImageEntries = useMemo(() => {
    const search = query.trim().toLowerCase();
    return imageEntries.filter((entry) => {
      if (lessonFilter !== "all" && entry.lesson.id !== lessonFilter) return false;
      if (colorFilter !== "all" && !entry.colors.includes(colorFilter)) return false;
      if (!search) return true;
      const colorText = entry.colors
        .map((color) => IMAGE_COLOR_LABELS[color] ?? "")
        .join(" ");
      return `${entry.lesson.title} ${entry.assetId} ${colorText}`
        .toLowerCase()
        .includes(search);
    });
  }, [colorFilter, imageEntries, lessonFilter, query]);

  const visibleKeys = useMemo(
    () => [
      ...textEntries.map((annotation) => `t:${annotation.id}`),
      ...filteredImageEntries.map((entry) => `i:${entry.assetId}`),
    ],
    [filteredImageEntries, textEntries],
  );

  const allVisibleSelected =
    visibleKeys.length > 0 && visibleKeys.every((key) => selected.has(key));

  const toggleKey = (key: string) => {
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const toggleAllVisible = () => {
    setSelected((current) => {
      const next = new Set(current);
      if (allVisibleSelected) {
        visibleKeys.forEach((key) => next.delete(key));
      } else {
        visibleKeys.forEach((key) => next.add(key));
      }
      return next;
    });
  };

  const deleteSelected = () => {
    if (!selected.size) return;
    const textIds: string[] = [];
    const assetIds: string[] = [];
    for (const key of selected) {
      if (key.startsWith("t:")) textIds.push(key.slice(2));
      if (key.startsWith("i:")) assetIds.push(key.slice(2));
    }
    if (textIds.length) onDeleteTextAnnotations(textIds);
    if (assetIds.length) onDeleteImageAnnotations(assetIds);
    setSelected(new Set());
  };

  const exportMarkdown = () => {
    const lines = [`# ${moduleTitle}`, ""];
    lines.push("## یادداشت‌ها", "");
    for (const entry of noteEntries) {
      lines.push(`### ${entry.lesson?.title ?? entry.id}`, "", entry.text, "");
    }
    lines.push("## هایلایت‌ها", "");
    for (const annotation of annotations) {
      const lesson = lessonBySlug.get(annotation.lessonSlug);
      const style = TEXT_STYLE_LABELS[annotation.style] ?? TEXT_STYLE_LABELS.highlight;
      lines.push(
        `- [${style}] «${annotation.quote}»${annotation.note ? ` — ${annotation.note}` : ""} (${lesson?.title ?? annotation.lessonSlug})`,
      );
    }
    lines.push("", "## حاشیه‌نویسی تصاویر", "");
    if (imageEntries.length === 0) {
      lines.push("- بدون حاشیه‌نویسی تصویر");
    }
    for (const entry of imageEntries) {
      const colorLabels = entry.colors
        .map((color) => IMAGE_COLOR_LABELS[color] ?? color)
        .join("، ");
      lines.push(
        `- ${entry.lesson.title} — تصویر \`${entry.assetId}\` با ${toFa(entry.strokes.length)} خط (${colorLabels})`,
      );
    }
    lines.push("");
    downloadText(`${moduleTitle.replace(/\s+/g, "-")}-notes.md`, lines.join("\n"));
  };

  const hasAnything =
    noteEntries.length > 0 || annotations.length > 0 || imageEntries.length > 0;

  return (
    <section className="mx-auto w-full max-w-4xl">
      <header className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="mb-1 flex items-center gap-2 text-xs font-medium text-teal-600 dark:text-teal-400">
            <NotebookPen className="h-3.5 w-3.5" />
            دفتر مطالعه
          </div>
          <h1 className="text-2xl font-black sm:text-3xl">یادداشت‌ها و هایلایت‌ها</h1>
          <p className="mt-2 text-sm leading-7 text-muted-foreground">
            {toFa(noteEntries.length)} یادداشت، {toFa(annotations.length)} هایلایت متنی و{" "}
            {toFa(imageEntries.length)} حاشیه‌نویسی تصویر در این جزوه.
          </p>
        </div>
        <button
          type="button"
          onClick={exportMarkdown}
          disabled={!hasAnything}
          className="inline-flex items-center gap-1.5 rounded-xl border border-border px-4 py-2 text-sm font-medium hover:bg-muted disabled:opacity-40"
        >
          <Download className="h-4 w-4" />
          خروجی Markdown
        </button>
      </header>

      <div className="mb-6 space-y-2 rounded-2xl border border-border/60 bg-card/60 p-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-0 flex-1">
            <Search className="absolute right-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="جستجو در یادداشت‌ها و هایلایت‌ها…"
              className="h-10 w-full rounded-xl border border-input bg-background pr-8 pl-2 text-xs outline-none focus:border-primary"
              aria-label="جستجو"
            />
          </div>
          <select
            value={lessonFilter}
            onChange={(event) => setLessonFilter(event.target.value)}
            className="h-10 rounded-xl border border-input bg-background px-2 text-xs outline-none focus:border-primary"
            aria-label="فیلتر درس"
          >
            <option value="all">همه درس‌ها</option>
            {lessons.map((lesson) => (
              <option key={lesson.id} value={lesson.id}>
                {lesson.title}
              </option>
            ))}
          </select>
          <select
            value={colorFilter}
            onChange={(event) => setColorFilter(event.target.value)}
            className="h-10 rounded-xl border border-input bg-background px-2 text-xs outline-none focus:border-primary"
            aria-label="فیلتر رنگ"
          >
            <option value="all">همه رنگ‌ها</option>
            {colorOptions.map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={toggleAllVisible}
            disabled={visibleKeys.length === 0}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-medium disabled:opacity-40",
              allVisibleSelected
                ? "border-teal-500/40 bg-teal-500/10 text-teal-700 dark:text-teal-300"
                : "border-border text-muted-foreground hover:bg-muted",
            )}
          >
            <CheckSquare className="h-4 w-4" />
            {allVisibleSelected ? "لغو انتخاب همه" : "انتخاب همه"}
          </button>
          <div className="flex items-center gap-2">
            <span className="text-[11px] text-muted-foreground">
              {toFa(selected.size)} مورد انتخاب‌شده
            </span>
            <button
              type="button"
              onClick={deleteSelected}
              disabled={selected.size === 0}
              className="inline-flex items-center gap-1.5 rounded-xl border border-destructive/40 px-3 py-2 text-xs font-medium text-destructive hover:bg-destructive/10 disabled:opacity-40"
            >
              <Trash2 className="h-4 w-4" />
              حذف انتخاب‌شده‌ها
            </button>
          </div>
        </div>
      </div>

      <div className="mb-8">
        <h2 className="mb-3 flex items-center gap-2 text-lg font-semibold">
          <NotebookPen className="h-4 w-4 text-teal-500" />
          یادداشت‌های درس
        </h2>
        {noteEntries.length === 0 ? (
          <EmptyState text="هنوز یادداشتی ننوشته‌اید. در هر درس، بخش «یادداشت من» را پر کنید." />
        ) : (
          <div className="space-y-3">
            {noteEntries.map((entry) => (
              <div
                key={entry.id}
                className="rounded-2xl border border-border/60 bg-card/70 p-4"
              >
                <div className="mb-2 flex items-start justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => onOpenLesson(entry.id)}
                    className="text-right font-semibold hover:text-primary"
                  >
                    {entry.lesson?.title}
                  </button>
                  <div className="flex shrink-0 items-center gap-1">
                    <button
                      type="button"
                      onClick={() => onOpenLesson(entry.id)}
                      className="rounded-lg p-1.5 text-muted-foreground hover:bg-muted hover:text-primary"
                      title="ویرایش در درس"
                    >
                      <PencilLine className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteNote(entry.id)}
                      className="rounded-lg p-1.5 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                      title="حذف یادداشت"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
                <p className="whitespace-pre-wrap text-sm leading-7 text-muted-foreground">
                  {entry.text}
                </p>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="mb-8">
        <h2 className="mb-3 flex items-center gap-2 text-lg font-semibold">
          <Highlighter className="h-4 w-4 text-teal-500" />
          هایلایت‌های متن
        </h2>
        {textEntries.length === 0 ? (
          <EmptyState
            text={
              annotations.length === 0
                ? "هنوز متنی را هایلایت نکرده‌اید. متن درس را انتخاب کنید و یک رنگ بزنید."
                : "هایلایتی با این جستجو/فیلتر پیدا نشد."
            }
          />
        ) : (
          <div className="space-y-3">
            {textEntries.map((annotation) => {
              const lesson = lessonBySlug.get(annotation.lessonSlug);
              const key = `t:${annotation.id}`;
              const isSelected = selected.has(key);
              return (
                <div
                  key={annotation.id}
                  className={cn(
                    "rounded-2xl border bg-card/70 p-4",
                    isSelected ? "border-teal-500/50" : "border-border/60",
                  )}
                >
                  <div className="mb-2 flex items-start justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2">
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={() => toggleKey(key)}
                        aria-label="انتخاب هایلایت"
                        className="h-4 w-4 shrink-0 accent-teal-500"
                      />
                      <span
                        className={cn(
                          "h-3 w-3 shrink-0 rounded-full",
                          TEXT_COLOR_CLASSES[annotation.color] ?? "bg-yellow-300",
                        )}
                      />
                      <button
                        type="button"
                        onClick={() => onOpenLesson(annotation.lessonSlug)}
                        className="truncate text-right text-xs font-medium text-muted-foreground hover:text-primary"
                      >
                        {lesson?.title}
                      </button>
                      <span className="shrink-0 rounded-full bg-muted px-2 py-0.5 text-[10px] text-muted-foreground">
                        {TEXT_STYLE_LABELS[annotation.style] ?? TEXT_STYLE_LABELS.highlight}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => onDeleteTextAnnotations([annotation.id])}
                      className="rounded-lg p-1.5 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                      title="حذف هایلایت"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                  <blockquote className="border-r-2 border-primary/30 pr-3 text-sm leading-7">
                    {annotation.quote}
                  </blockquote>
                  {annotation.note && (
                    <p className="mt-2 rounded-xl bg-muted/50 px-3 py-2 text-xs leading-6 text-muted-foreground">
                      {annotation.note}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      <div>
        <h2 className="mb-3 flex items-center gap-2 text-lg font-semibold">
          <ImageIcon className="h-4 w-4 text-teal-500" />
          حاشیه‌نویسی تصاویر
        </h2>
        {filteredImageEntries.length === 0 ? (
          <EmptyState
            text={
              imageEntries.length === 0
                ? "هنوز روی تصویری حاشیه‌نویسی نکرده‌اید. در درس، روی تصویر بکشید."
                : "حاشیه‌نویسی تصویری با این جستجو/فیلتر پیدا نشد."
            }
          />
        ) : (
          <div className="space-y-3">
            {filteredImageEntries.map((entry) => {
              const key = `i:${entry.assetId}`;
              const isSelected = selected.has(key);
              return (
                <div
                  key={entry.assetId}
                  className={cn(
                    "flex gap-3 rounded-2xl border bg-card/70 p-3",
                    isSelected ? "border-teal-500/50" : "border-border/60",
                  )}
                >
                  <div className="relative h-20 w-28 shrink-0 overflow-hidden rounded-lg border border-border/60 bg-white">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={entry.url}
                      alt=""
                      loading="lazy"
                      className="h-full w-full object-cover"
                    />
                    <svg
                      viewBox={`0 0 ${entry.width} ${entry.height}`}
                      preserveAspectRatio="xMidYMid meet"
                      className="absolute inset-0 h-full w-full"
                      aria-hidden="true"
                    >
                      {entry.strokes.map((stroke) => (
                        <polyline
                          key={stroke.id}
                          points={stroke.points
                            .map((point) => `${point.x},${point.y}`)
                            .join(" ")}
                          fill="none"
                          stroke={stroke.color}
                          strokeWidth={stroke.size}
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          opacity={stroke.tool === "highlight" ? 0.35 : 0.9}
                        />
                      ))}
                    </svg>
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="mb-1 flex items-start justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-2">
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => toggleKey(key)}
                          aria-label="انتخاب حاشیه‌نویسی تصویر"
                          className="h-4 w-4 shrink-0 accent-teal-500"
                        />
                        <button
                          type="button"
                          onClick={() => onOpenLesson(entry.lesson.id)}
                          className="truncate text-right text-sm font-medium hover:text-primary"
                        >
                          {entry.lesson.title}
                        </button>
                      </div>
                      <button
                        type="button"
                        onClick={() => onDeleteImageAnnotations([entry.assetId])}
                        className="rounded-lg p-1.5 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                        title="حذف حاشیه‌نویسی تصویر"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      {toFa(entry.strokes.length)} خط روی تصویر
                    </p>
                    <div className="mt-2 flex flex-wrap items-center gap-1.5">
                      {entry.colors.map((color) => (
                        <span
                          key={color}
                          className="inline-flex items-center gap-1 rounded-full bg-muted px-2 py-0.5 text-[10px] text-muted-foreground"
                        >
                          <span
                            className="h-2.5 w-2.5 rounded-full border border-black/10"
                            style={{ backgroundColor: color }}
                          />
                          {IMAGE_COLOR_LABELS[color] ?? color}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}

function EmptyState({ text }: { text: string }) {
  return (
    <div className="rounded-2xl border border-dashed border-border py-12 text-center text-sm text-muted-foreground">
      {text}
    </div>
  );
}
