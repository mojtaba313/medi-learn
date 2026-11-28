"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  Bookmark,
  BookmarkCheck,
  Check,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  Highlighter,
  ListTree,
  Sparkles,
  Trash2,
} from "lucide-react";
import {
  annotationTimestamp,
  applyTextAnnotations,
  createTextAnnotationId,
  serializeSelection,
  type TextAnnotation,
  type TextAnnotationColor,
  type TextAnnotationStyle,
} from "@/lib/text-annotations";
import { extractBlockHeadings } from "@/lib/content-blocks";
import { AnnotationPopover } from "@/components/modules/annotation-popover";
import {
  AnnotationDock,
  AnnotationToolbar,
} from "@/components/modules/annotation-toolbar";
import type { AnnotationElement } from "@/lib/annotations";
import { BlockRenderer } from "@/components/modules/block-renderer";
import { LessonComments } from "@/components/modules/lesson-comments";
import type { NoteData } from "@/components/modules/types";
import type { StudyPrefs } from "@/lib/study-prefs";
import { cn, toFa } from "@/lib/utils";

interface LessonReaderProps {
  lesson: NoteData;
  moduleId: string;
  currentUserId: string;
  isAdmin: boolean;
  lessonIndex: number;
  total: number;
  isDone: boolean;
  isBookmarked: boolean;
  note: string;
  annotations: TextAnnotation[];
  searchQuery: string;
  prefs: StudyPrefs;
  imageAnnotations: Record<string, AnnotationElement[]>;
  onImageAnnotationsChange: (assetId: string, annotations: AnnotationElement[]) => void;
  onPrev: () => void;
  onNext: () => void;
  onToggleDone: () => void;
  onToggleBookmark: () => void;
  onNoteChange: (text: string) => void;
  onAddAnnotation: (annotation: TextAnnotation) => void;
  onUpdateAnnotation: (
    id: string,
    patch: {
      note?: string;
      color?: TextAnnotationColor;
      style?: TextAnnotationStyle;
    },
  ) => void;
  onDeleteAnnotation: (id: string) => void;
  onOpenQuiz: () => void;
}

export function LessonReader({
  lesson,
  moduleId,
  currentUserId,
  isAdmin,
  lessonIndex,
  total,
  isDone,
  isBookmarked,
  note,
  annotations,
  searchQuery,
  prefs,
  imageAnnotations,
  onImageAnnotationsChange,
  onPrev,
  onNext,
  onToggleDone,
  onToggleBookmark,
  onNoteChange,
  onAddAnnotation,
  onUpdateAnnotation,
  onDeleteAnnotation,
  onOpenQuiz,
}: LessonReaderProps) {
  const bodyRef = useRef<HTMLDivElement>(null);
  const noteRef = useRef<HTMLTextAreaElement>(null);
  const [toolbar, setToolbar] = useState<{
    top: number;
    left: number;
    payload: Omit<
      TextAnnotation,
      "id" | "lessonSlug" | "color" | "style" | "note" | "createdAt"
    >;
  } | null>(null);
  const [popoverId, setPopoverId] = useState<string | null>(null);
  const [popoverPosition, setPopoverPosition] = useState({ top: 0, left: 0 });
  const [toolbarNote, setToolbarNote] = useState("");
  const [toolStyle, setToolStyle] = useState<TextAnnotationStyle>("highlight");
  const [toolColor, setToolColor] = useState<TextAnnotationColor>("yellow");
  const [autoApply, setAutoApply] = useState(false);
  const [locked, setLocked] = useState(false);
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [noteOpen, setNoteOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const toolbarQuoteRef = useRef<string | null>(null);
  const copiedTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const addAnnotationRef = useRef(onAddAnnotation);
  const dragActiveRef = useRef(false);
  const dragMovedRef = useRef(false);

  useEffect(() => {
    addAnnotationRef.current = onAddAnnotation;
  }, [onAddAnnotation]);

  const headings = useMemo(() => extractBlockHeadings(lesson.blocks), [lesson.blocks]);

  const wordCount = note.trim() ? note.trim().split(/\s+/).length : 0;
  const activeAnnotation = popoverId
    ? annotations.find((annotation) => annotation.id === popoverId)
    : null;

  useEffect(() => {
    const root = bodyRef.current;
    if (!root) return;
    root.querySelectorAll("a").forEach((anchor) => {
      anchor.setAttribute("target", "_blank");
      anchor.setAttribute("rel", "noreferrer");
    });
  }, []);

  useEffect(() => {
    const root = bodyRef.current;
    if (!root) return;
    root.querySelectorAll("h3").forEach((heading, index) => {
      heading.id = `section-${index + 1}`;
    });
    if (!searchQuery) applyTextAnnotations(root, annotations);
  }, [annotations, lesson.id, searchQuery]);

  useEffect(() => {
    const root = bodyRef.current;
    if (!root) return undefined;
    let selectionTimer: ReturnType<typeof setTimeout> | null = null;

    const inspectSelection = () => {
      if (searchQuery || dragActiveRef.current) return;
      const selection = window.getSelection();
      const payload = serializeSelection(selection, root);
      if (!payload) {
        setToolbar(null);
        return;
      }

      const range = selection?.getRangeAt(0);
      if (!range) return;
      const overlaps = Array.from(
        root.querySelectorAll("mark.annotation-highlight"),
      ).some((mark) => range.intersectsNode(mark));
      if (overlaps) {
        setToolbar(null);
        return;
      }

      if (autoApply) {
        addAnnotationRef.current({
          id: createTextAnnotationId(),
          lessonSlug: lesson.id,
          color: toolColor,
          style: toolStyle,
          note: "",
          createdAt: annotationTimestamp(),
          ...payload,
        });
        setToolbar(null);
        setPopoverId(null);
        window.getSelection()?.removeAllRanges();
        return;
      }

      const rect = range.getBoundingClientRect();
      const toolbarWidth = Math.min(384, window.innerWidth - 16);
      const toolbarHeight = 268;
      const top =
        rect.top > toolbarHeight + 24
          ? rect.top - toolbarHeight - 8
          : Math.min(rect.bottom + 10, window.innerHeight - toolbarHeight - 12);
      setToolbar({
        top: Math.max(8, top),
        left: Math.max(
          8,
          Math.min(rect.left + rect.width / 2 - toolbarWidth / 2, window.innerWidth - toolbarWidth - 8),
        ),
        payload,
      });
      if (toolbarQuoteRef.current !== payload.quote) {
        toolbarQuoteRef.current = payload.quote;
        setToolbarNote("");
        setNoteOpen(false);
      }
      setPopoverId(null);
    };

    const scheduleInspect = (delay = 0) => {
      if (selectionTimer) clearTimeout(selectionTimer);
      selectionTimer = setTimeout(inspectSelection, delay);
    };

    const handleMouseUp = () => scheduleInspect(0);
    const handleTouchEnd = () => scheduleInspect(0);
    const handlePointerUp = (event: PointerEvent) =>
      scheduleInspect(event.pointerType === "mouse" ? 0 : 80);
    const handleSelectionChange = () => {
      const selection = window.getSelection();
      if (!selection || selection.isCollapsed || !root.contains(selection.anchorNode)) {
        return;
      }
      scheduleInspect(320);
    };

    const handleClick = (event: MouseEvent) => {
      // A completed lock-mode drag should not also open a mark's popover.
      if (dragMovedRef.current) {
        dragMovedRef.current = false;
        return;
      }
      const target = event.target as HTMLElement;
      const mark = target.closest?.("mark.annotation-highlight") as HTMLElement | null;
      if (!mark) {
        setPopoverId(null);
        return;
      }
      const rect = mark.getBoundingClientRect();
      const popoverWidth = Math.min(320, window.innerWidth - 24);
      setPopoverId(mark.dataset.annotationId ?? null);
      setPopoverPosition({
        top: Math.min(Math.max(12, rect.bottom + 8), Math.max(12, window.innerHeight - 380)),
        left: Math.max(12, Math.min(rect.left, window.innerWidth - popoverWidth - 12)),
      });
      setToolbar(null);
    };

    const handleViewportChange = () => {
      const selection = window.getSelection();
      if (selection && !selection.isCollapsed && selection.rangeCount > 0) {
        scheduleInspect(80);
      }
    };
    const handleDocumentClick = (event: MouseEvent) => {
      const target = event.target as HTMLElement;
      if (
        target.closest?.(".annotation-popover") ||
        target.closest?.("mark.annotation-highlight") ||
        target.closest?.(".selection-toolbar")
      ) {
        return;
      }
      setPopoverId(null);
      const selection = window.getSelection();
      if (!selection || selection.isCollapsed) setToolbar(null);
    };

    root.addEventListener("mouseup", handleMouseUp);
    root.addEventListener("pointerup", handlePointerUp);
    root.addEventListener("touchend", handleTouchEnd, { passive: true });
    root.addEventListener("click", handleClick);
    document.addEventListener("selectionchange", handleSelectionChange);
    document.addEventListener("click", handleDocumentClick);
    window.addEventListener("scroll", handleViewportChange, true);
    window.addEventListener("resize", handleViewportChange);

    return () => {
      if (selectionTimer) clearTimeout(selectionTimer);
      root.removeEventListener("mouseup", handleMouseUp);
      root.removeEventListener("pointerup", handlePointerUp);
      root.removeEventListener("touchend", handleTouchEnd);
      root.removeEventListener("click", handleClick);
      document.removeEventListener("selectionchange", handleSelectionChange);
      document.removeEventListener("click", handleDocumentClick);
      window.removeEventListener("scroll", handleViewportChange, true);
      window.removeEventListener("resize", handleViewportChange);
    };
  }, [autoApply, lesson.id, searchQuery, toolColor, toolStyle]);

  // Locked mode turns a finger/mouse drag over the lesson text into a selection
  // instead of a scroll, so the whole swipe gesture becomes one annotation.
  useEffect(() => {
    if (!locked) return undefined;
    const root = bodyRef.current;
    if (!root) return undefined;

    const doc = document as Document & {
      caretRangeFromPoint?: (x: number, y: number) => Range | null;
      caretPositionFromPoint?: (
        x: number,
        y: number,
      ) => { offsetNode: Node; offset: number } | null;
    };

    const caretRangeAt = (x: number, y: number): Range | null => {
      if (typeof doc.caretRangeFromPoint === "function") {
        return doc.caretRangeFromPoint(x, y);
      }
      const position = doc.caretPositionFromPoint?.(x, y);
      if (!position) return null;
      const range = document.createRange();
      range.setStart(position.offsetNode, position.offset);
      range.collapse(true);
      return range;
    };

    let startRange: Range | null = null;
    let startPoint: { x: number; y: number } | null = null;
    let pointerId: number | null = null;
    let frame: number | null = null;

    const selectTo = (x: number, y: number) => {
      if (!startRange) return;
      const target = caretRangeAt(x, y);
      if (!target) return;
      const range = document.createRange();
      try {
        range.setStart(startRange.startContainer, startRange.startOffset);
        range.setEnd(target.startContainer, target.startOffset);
      } catch {
        return;
      }
      const backwards =
        range.collapsed &&
        !!startPoint &&
        (Math.abs(x - startPoint.x) > 2 || Math.abs(y - startPoint.y) > 2);
      if (backwards) {
        range.setStart(target.startContainer, target.startOffset);
        range.setEnd(startRange.startContainer, startRange.startOffset);
      }
      if (!root.contains(range.commonAncestorContainer)) return;
      const selection = window.getSelection();
      if (!selection) return;
      selection.removeAllRanges();
      selection.addRange(range);
    };

    const handlePointerDown = (event: PointerEvent) => {
      if (event.pointerType === "mouse" && event.button !== 0) return;
      const target = event.target as HTMLElement | null;
      // Links and in-content buttons keep their normal tap behaviour.
      if (target?.closest("a, button, input, textarea")) return;
      const anchor = caretRangeAt(event.clientX, event.clientY);
      if (!anchor || !root.contains(anchor.startContainer)) {
        startRange = null;
        return;
      }
      pointerId = event.pointerId;
      startRange = anchor;
      startPoint = { x: event.clientX, y: event.clientY };
      dragActiveRef.current = true;
      dragMovedRef.current = false;
      setToolbar(null);
      setPopoverId(null);
      window.getSelection()?.removeAllRanges();
    };

    const handlePointerMove = (event: PointerEvent) => {
      if (!dragActiveRef.current || !startRange || event.pointerId !== pointerId) {
        return;
      }
      if (event.cancelable) event.preventDefault();
      const x = event.clientX;
      const y = event.clientY;
      if (
        startPoint &&
        (Math.abs(x - startPoint.x) > 6 || Math.abs(y - startPoint.y) > 6)
      ) {
        dragMovedRef.current = true;
      }
      if (frame !== null) cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        frame = null;
        selectTo(x, y);
      });
    };

    const finishDrag = () => {
      if (frame !== null) {
        cancelAnimationFrame(frame);
        frame = null;
      }
      startRange = null;
      startPoint = null;
      pointerId = null;
      // The reader's own pointerup inspection runs just after this and applies
      // the finished selection with the armed tool.
      dragActiveRef.current = false;
    };

    root.addEventListener("pointerdown", handlePointerDown);
    root.addEventListener("pointermove", handlePointerMove);
    root.addEventListener("pointerup", finishDrag);
    root.addEventListener("pointercancel", finishDrag);

    return () => {
      dragActiveRef.current = false;
      dragMovedRef.current = false;
      if (frame !== null) cancelAnimationFrame(frame);
      root.removeEventListener("pointerdown", handlePointerDown);
      root.removeEventListener("pointermove", handlePointerMove);
      root.removeEventListener("pointerup", finishDrag);
      root.removeEventListener("pointercancel", finishDrag);
    };
  }, [locked, lesson.id]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement;
      const typing =
        target.tagName === "INPUT" ||
        target.tagName === "TEXTAREA" ||
        target.isContentEditable;
      if (typing) return;
      if (event.key === "ArrowRight") onPrev();
      if (event.key === "ArrowLeft") onNext();
      if (event.key.toLowerCase() === "b") onToggleBookmark();
      if (event.key.toLowerCase() === "n") noteRef.current?.focus();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onPrev, onNext, onToggleBookmark]);

  const addAnnotation = (color: TextAnnotationColor) => {
    if (!toolbar) return;
    onAddAnnotation({
      id: createTextAnnotationId(),
      lessonSlug: lesson.id,
      color,
      style: toolStyle,
      note: toolbarNote.trim(),
      createdAt: annotationTimestamp(),
      ...toolbar.payload,
    });
    setToolbar(null);
    setToolbarNote("");
    setNoteOpen(false);
    toolbarQuoteRef.current = null;
    window.getSelection()?.removeAllRanges();
  };

  const copyQuote = async () => {
    if (!toolbar) return;
    try {
      await navigator.clipboard.writeText(toolbar.payload.quote);
      setCopied(true);
      if (copiedTimer.current) clearTimeout(copiedTimer.current);
      copiedTimer.current = setTimeout(() => setCopied(false), 1500);
    } catch {
      setCopied(false);
    }
  };

  useEffect(
    () => () => {
      if (copiedTimer.current) clearTimeout(copiedTimer.current);
    },
    [],
  );

  const fontClass = {
    sm: "text-[15px]",
    md: "text-[17px]",
    lg: "text-[19px]",
  }[prefs.fontSize];
  const widthClass = {
    narrow: "max-w-2xl",
    normal: "max-w-3xl",
    wide: "max-w-4xl",
  }[prefs.readingWidth];
  const lineClass = prefs.lineHeight === "relaxed" ? "leading-9" : "leading-8";

  return (
    <>
      <article className={cn("mx-auto w-full pb-24 md:pb-16", widthClass)}>
        <header className="mb-5">
          <div className="mb-2 flex flex-wrap items-center gap-2 text-xs">
            <span className="rounded-full bg-teal-500/10 px-3 py-1 font-medium text-teal-600 dark:text-teal-400">
              بخش {toFa(lessonIndex + 1)} از {toFa(total)}
            </span>
            {lesson.mins && (
              <span className="rounded-full bg-muted px-3 py-1 text-muted-foreground">
                {lesson.mins}
              </span>
            )}
            {wordCount > 0 && (
              <span className="rounded-full bg-muted px-3 py-1 text-muted-foreground">
                {toFa(wordCount)} کلمه یادداشت
              </span>
            )}
          </div>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <h1 className="text-2xl font-black leading-10 sm:text-3xl">{lesson.title}</h1>
            <button
              type="button"
              onClick={onToggleBookmark}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-sm font-medium transition-colors",
                isBookmarked
                  ? "border-amber-400/40 bg-amber-500/10 text-amber-600 dark:text-amber-400"
                  : "border-border text-muted-foreground hover:text-foreground",
              )}
            >
              {isBookmarked ? (
                <BookmarkCheck className="h-4 w-4" />
              ) : (
                <Bookmark className="h-4 w-4" />
              )}
              {isBookmarked ? "نشان‌شده" : "نشان کردن"}
            </button>
          </div>
          {lesson.summary && (
            <p className="mt-3 rounded-2xl border border-border/60 bg-muted/40 px-4 py-3 text-sm leading-7 text-muted-foreground">
              {lesson.summary}
            </p>
          )}
          {lesson.source && (
            <p className="mt-2 text-xs text-muted-foreground">{lesson.source}</p>
          )}
        </header>

        {headings.length > 1 && (
          <details
            open
            className="mb-5 rounded-2xl border border-border/60 bg-card/60 px-4 py-3"
          >
            <summary className="flex cursor-pointer items-center gap-2 text-sm font-semibold">
              <ListTree className="h-4 w-4 text-teal-500" />
              فهرست این بخش
            </summary>
            <ol className="mt-3 grid gap-1.5 text-sm text-muted-foreground sm:grid-cols-2">
              {headings.map((heading, index) => (
                <li key={heading.id} className="flex items-start gap-2">
                  <span className="mt-0.5 text-[10px] text-teal-500">{toFa(index + 1)}.</span>
                  <button
                    type="button"
                    className="text-right leading-6 hover:text-primary"
                    onClick={() =>
                      document
                        .getElementById(heading.id)
                        ?.scrollIntoView({ behavior: "smooth", block: "start" })
                    }
                  >
                    {heading.text}
                  </button>
                </li>
              ))}
            </ol>
          </details>
        )}

        <div className="mb-4 flex items-start gap-2 rounded-2xl border border-dashed border-teal-500/30 bg-teal-500/5 px-4 py-3 text-xs leading-6 text-muted-foreground">
          <Highlighter className="mt-0.5 h-4 w-4 shrink-0 text-teal-500" />
          <span>
            متن درس را انتخاب کنید تا نوار ابزار باز شود: هایلایت، زیرخط یا
            خط‌خوردگی را انتخاب و یک رنگ بزنید. یادداشت و کپی متن هم همان‌جاست و
            بعداً با لمس علامت می‌توانید آن را ویرایش یا حذف کنید. در موبایل
            می‌توانید «قفل» را روشن کنید تا کشیدن انگشت به‌جای اسکرول، متن را
            علامت بزند.
          </span>
        </div>

        <div
          key={lesson.id}
          ref={bodyRef}
          className={cn(
            "lesson-body touch-manipulation",
            fontClass,
            lineClass,
            locked && "annotation-drag-lock",
          )}
        >
          {lesson.blocks && lesson.blocks.length > 0 ? (
            <BlockRenderer
              blocks={lesson.blocks}
              assets={lesson.assets ?? {}}
              imageAnnotations={imageAnnotations}
              onImageAnnotationsChange={onImageAnnotationsChange}
            />
          ) : (
            <div className="text-muted-foreground text-center py-12">
              محتوای این درس در قالب بلوک تعریف نشده است.
            </div>
          )}
        </div>

        <section className="mt-8 rounded-2xl border border-border/60 bg-card/70 p-4 sm:p-5">
          <div className="mb-3 flex items-center justify-between gap-3">
            <div>
              <h3 className="flex items-center gap-2 font-semibold">
                <Sparkles className="h-4 w-4 text-teal-500" />
                یادداشت من
              </h3>
              <span className="text-xs text-muted-foreground">
                خودکار ذخیره می‌شود • {toFa(wordCount)} کلمه
              </span>
            </div>
            {note.trim() && (
              <button
                type="button"
                onClick={() => onNoteChange("")}
                className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs text-muted-foreground hover:bg-muted hover:text-destructive"
              >
                <Trash2 className="h-3.5 w-3.5" />
                پاک کردن
              </button>
            )}
          </div>
          <textarea
            ref={noteRef}
            value={note}
            onChange={(event) => onNoteChange(event.target.value)}
            placeholder="نکته‌های کلیدی، دام‌های امتحانی، ارتباط با درس‌های قبل و هر چیزی که می‌خواهی یادت بماند…"
            rows={5}
            className="w-full resize-y rounded-xl border border-input bg-background px-3 py-3 text-sm leading-7 outline-none transition-colors focus:border-primary"
          />
        </section>

        <LessonComments
          key={lesson.id}
          moduleId={moduleId}
          lessonId={lesson.id}
          currentUserId={currentUserId}
          isAdmin={isAdmin}
        />

        <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={onPrev}
            disabled={lessonIndex === 0}
            className="inline-flex items-center gap-1 rounded-xl border border-border px-4 py-2.5 text-sm font-medium disabled:opacity-40"
          >
            <ChevronRight className="h-4 w-4" />
            بخش قبلی
          </button>
          <button
            type="button"
            onClick={onToggleDone}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-xl px-4 py-2.5 text-sm font-medium",
              isDone
                ? "border border-emerald-500/40 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                : "bg-primary text-primary-foreground",
            )}
          >
            <Check className="h-4 w-4" />
            {isDone ? "مطالعه‌شده (لغو علامت)" : "علامت‌گذاری به‌عنوان مطالعه‌شده"}
          </button>
          <button
            type="button"
            onClick={onNext}
            disabled={lessonIndex === total - 1}
            className="inline-flex items-center gap-1 rounded-xl bg-primary px-4 py-2.5 text-sm font-medium text-primary-foreground disabled:opacity-40"
          >
            بخش بعدی
            <ChevronLeft className="h-4 w-4" />
          </button>
        </div>
      </article>

      <div className="mx-auto mt-6 w-full max-w-3xl rounded-2xl border border-border/60 bg-gradient-to-l from-teal-500/10 to-transparent p-5">
        <h3 className="flex items-center gap-2 font-semibold">
          <ClipboardCheck className="h-4 w-4 text-teal-500" />
          بازیابی فعال در ۳۰ ثانیه
        </h3>
        <p className="mt-2 text-sm leading-7 text-muted-foreground">
          بدون برگشتن به متن، در یک جمله مهم‌ترین تمایز این بخش را با صدای بلند توضیح
          بده. سپس خودت جواب را با تیترها و جدول همین بخش مقایسه کن.
        </p>
        <button
          type="button"
          onClick={onOpenQuiz}
          className="mt-3 rounded-xl border border-teal-500/30 bg-teal-500/10 px-4 py-2 text-sm font-medium text-teal-700 dark:text-teal-300"
        >
          رفتن به آزمون
        </button>
      </div>

      {toolbar && (
        <AnnotationToolbar
          quote={toolbar.payload.quote}
          position={{ top: toolbar.top, left: toolbar.left }}
          style={toolStyle}
          color={toolColor}
          note={toolbarNote}
          noteOpen={noteOpen}
          copied={copied}
          onStyleChange={setToolStyle}
          onColorChange={(color) => {
            setToolColor(color);
            addAnnotation(color);
          }}
          onNoteChange={setToolbarNote}
          onToggleNote={() => setNoteOpen((current) => !current)}
          onCopy={() => void copyQuote()}
          onClose={() => {
            setToolbar(null);
            window.getSelection()?.removeAllRanges();
          }}
        />
      )}

      {activeAnnotation && (
        <AnnotationPopover
          key={activeAnnotation.id}
          annotation={activeAnnotation}
          position={popoverPosition}
          onSave={(nextNote, nextColor, nextStyle) => {
            onUpdateAnnotation(activeAnnotation.id, {
              note: nextNote,
              color: nextColor,
              style: nextStyle,
            });
            setPopoverId(null);
          }}
          onDelete={() => {
            onDeleteAnnotation(activeAnnotation.id);
            setPopoverId(null);
          }}
          onClose={() => setPopoverId(null)}
        />
      )}

      <AnnotationDock
        active={autoApply}
        style={toolStyle}
        color={toolColor}
        collapsed={dockCollapsed}
        locked={locked}
        onStyleChange={(style) => {
          setToolStyle(style);
          setAutoApply(true);
          setDockCollapsed(false);
        }}
        onDisable={() => {
          setAutoApply(false);
          setLocked(false);
        }}
        onColorChange={(color) => {
          setToolColor(color);
          // Picking a colour from the dock arms the current tool as well.
          setAutoApply(true);
        }}
        onToggleCollapsed={() => setDockCollapsed((current) => !current)}
        onToggleLock={() => {
          const next = !locked;
          setLocked(next);
          // Locking only makes sense with a tool armed; scroll stays blocked
          // until the lock is released again.
          if (next) setAutoApply(true);
        }}
      />
    </>
  );
}
