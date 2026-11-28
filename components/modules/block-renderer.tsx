"use client";

import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";
import {
  Download,
  Eraser,
  Hand,
  Highlighter,
  Maximize,
  Minimize,
  MoreHorizontal,
  MousePointer2,
  Pen,
  Redo,
  Trash2,
  Undo,
  X,
} from "lucide-react";
import {
  createElementId,
  type AnnotationData,
  type AnnotationElement,
  type AnnotationPoint,
} from "@/lib/annotations";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";

interface ImageAnnotationCanvasProps {
  assetId: string;
  imageUrl: string;
  naturalWidth: number;
  naturalHeight: number;
  alt?: string;
  initialAnnotations: AnnotationElement[];
  onChange: (annotations: AnnotationElement[]) => void;
  className?: string;
}

const COLORS = [
  "#facc15",
  "#3b82f6",
  "#22c55e",
  "#ef4444",
  "#a855f7",
  "#ec4899",
  "#0f172a",
  "#ffffff",
];

type Tool = "highlight" | "pen" | "eraser" | "select" | "pan";

const TOOL_DEFAULT_SIZE: Record<Tool, number> = {
  highlight: 26,
  pen: 5,
  eraser: 18,
  select: 0,
  pan: 0,
};

const MIN_SCALE = 1;
const MAX_SCALE = 4;

interface ViewTransform {
  scale: number;
  x: number;
  y: number;
}

const DEFAULT_VIEW: ViewTransform = { scale: 1, x: 0, y: 0 };

function drawElement(
  ctx: CanvasRenderingContext2D,
  element: AnnotationElement,
  live: boolean,
) {
  ctx.save();
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  ctx.strokeStyle = element.color;
  ctx.lineWidth = element.size;
  ctx.globalAlpha = element.tool === "highlight" ? (live ? 0.28 : element.opacity) : 1;
  ctx.globalCompositeOperation =
    element.tool === "highlight" ? "multiply" : "source-over";

  const points = element.points;
  if (points.length === 1) {
    ctx.beginPath();
    ctx.arc(points[0].x, points[0].y, element.size / 2, 0, Math.PI * 2);
    ctx.fillStyle = element.color;
    ctx.fill();
  } else {
    ctx.beginPath();
    ctx.moveTo(points[0].x, points[0].y);
    for (let index = 1; index < points.length; index += 1) {
      const previous = points[index - 1];
      const current = points[index];
      const midX = (previous.x + current.x) / 2;
      const midY = (previous.y + current.y) / 2;
      ctx.quadraticCurveTo(previous.x, previous.y, midX, midY);
    }
    const last = points[points.length - 1];
    ctx.lineTo(last.x, last.y);
    ctx.stroke();
  }
  ctx.restore();
}

function distanceToSegment(point: AnnotationPoint, a: AnnotationPoint, b: AnnotationPoint) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  if (dx === 0 && dy === 0) return Math.hypot(point.x - a.x, point.y - a.y);
  const t = Math.max(
    0,
    Math.min(1, ((point.x - a.x) * dx + (point.y - a.y) * dy) / (dx * dx + dy * dy)),
  );
  return Math.hypot(point.x - (a.x + t * dx), point.y - (a.y + t * dy));
}

function elementHit(element: AnnotationElement, point: AnnotationPoint, tolerance: number) {
  if (element.points.length === 1) {
    return Math.hypot(element.points[0].x - point.x, element.points[0].y - point.y) <= tolerance;
  }
  for (let index = 1; index < element.points.length; index += 1) {
    if (distanceToSegment(point, element.points[index - 1], element.points[index]) <= tolerance) {
      return true;
    }
  }
  return false;
}

function ImageAnnotationCanvas({
  assetId,
  imageUrl,
  naturalWidth,
  naturalHeight,
  alt,
  initialAnnotations,
  onChange,
  className,
}: ImageAnnotationCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const frameRef = useRef<HTMLDivElement>(null);
  const imageRef = useRef<HTMLImageElement>(null);
  const drawingRef = useRef<AnnotationElement | null>(null);
  const rafRef = useRef<number | null>(null);
  const pointersRef = useRef(new Map<number, AnnotationPoint>());
  const pinchRef = useRef<{
    distance: number;
    mid: AnnotationPoint;
    view: ViewTransform;
  } | null>(null);
  const panRef = useRef<{
    startX: number;
    startY: number;
    view: ViewTransform;
  } | null>(null);
  const tapRef = useRef<{ time: number; x: number; y: number; moved: boolean } | null>(null);
  const lastTapTimeRef = useRef(0);

  const [view, setView] = useState<ViewTransform>(DEFAULT_VIEW);
  const [controlsVisible, setControlsVisible] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [tool, setTool] = useState<Tool>("highlight");
  const [color, setColor] = useState(COLORS[0]);
  const [size, setSize] = useState(TOOL_DEFAULT_SIZE.highlight);
  const [annotations, setAnnotations] = useState<AnnotationElement[]>(initialAnnotations);
  const [history, setHistory] = useState<AnnotationElement[][]>([initialAnnotations]);
  const [historyIndex, setHistoryIndex] = useState(0);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [frame, setFrame] = useState({ width: 0, height: 0 });
  const [intrinsic, setIntrinsic] = useState({
    width: naturalWidth > 0 ? naturalWidth : 1000,
    height: naturalHeight > 0 ? naturalHeight : 1400,
  });
  const [loading, setLoading] = useState(true);
  const [imageError, setImageError] = useState(false);
  const [retryToken, setRetryToken] = useState(0);

  const width = intrinsic.width > 0 ? intrinsic.width : 1000;
  const height = intrinsic.height > 0 ? intrinsic.height : 1400;
  const ratio = width / height;

  const imageSrc = retryToken
    ? `${imageUrl}${imageUrl.includes("?") ? "&" : "?"}retry=${retryToken}`
    : imageUrl;


  const initialSignature = useMemo(() => JSON.stringify(initialAnnotations), [initialAnnotations]);
  const lastSignature = useRef(initialSignature);

  useEffect(() => {
    if (initialSignature === lastSignature.current) return;
    lastSignature.current = initialSignature;
    setAnnotations(initialAnnotations);
    setHistory([initialAnnotations]);
    setHistoryIndex(0);
    setSelectedId(null);
  }, [initialAnnotations, initialSignature]);

  useEffect(() => {
    const node = frameRef.current;
    if (!node) return undefined;
    const observer = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) return;
      setFrame({
        width: Math.max(1, Math.floor(entry.contentRect.width)),
        height: Math.max(1, Math.floor(entry.contentRect.height)),
      });
    });
    observer.observe(node);
    return () => observer.disconnect();
  }, [isFullscreen]);

  useEffect(() => {
    if (!isFullscreen) return undefined;
    const original = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = original;
    };
  }, [isFullscreen]);

  const displaySize = useMemo(() => {
    if (frame.width <= 1) return { width: 0, height: 0 };
    if (isFullscreen) {
      let w = frame.width;
      let h = w / ratio;
      if (h > frame.height) {
        h = frame.height;
        w = h * ratio;
      }
      return { width: Math.max(1, Math.floor(w)), height: Math.max(1, Math.floor(h)) };
    }
    return { width: frame.width, height: Math.max(1, Math.floor(frame.width / ratio)) };
  }, [frame, isFullscreen, ratio]);

  const clampView = useCallback(
    (next: ViewTransform): ViewTransform => {
      const scale = Math.min(MAX_SCALE, Math.max(MIN_SCALE, next.scale));
      const maxX = (displaySize.width * (scale - 1)) / 2;
      const maxY = (displaySize.height * (scale - 1)) / 2;
      return {
        scale,
        x: Math.min(maxX, Math.max(-maxX, next.x)),
        y: Math.min(maxY, Math.max(-maxY, next.y)),
      };
    },
    [displaySize],
  );

  const render = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas || displaySize.width <= 0) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const dpr = window.devicePixelRatio || 1;
    canvas.width = Math.max(1, Math.floor(displaySize.width * dpr));
    canvas.height = Math.max(1, Math.floor(displaySize.height * dpr));
    const scaleX = displaySize.width / width;
    const scaleY = displaySize.height / height;
    ctx.setTransform(dpr * scaleX, 0, 0, dpr * scaleY, 0, 0);
    ctx.clearRect(0, 0, width, height);

    for (const element of annotations) {
      drawElement(ctx, element, false);
    }

    if (selectedId) {
      const selected = annotations.find((element) => element.id === selectedId);
      if (selected) {
        const xs = selected.points.map((point) => point.x);
        const ys = selected.points.map((point) => point.y);
        const minX = Math.min(...xs);
        const maxX = Math.max(...xs);
        const minY = Math.min(...ys);
        const maxY = Math.max(...ys);
        const pad = Math.max(6, 12 / scaleX);
        ctx.save();
        ctx.setLineDash([Math.max(4, 8 / scaleX), Math.max(4, 8 / scaleX)]);
        ctx.lineWidth = Math.max(1, 2 / scaleX);
        ctx.strokeStyle = "#0d9488";
        ctx.globalAlpha = 0.9;
        ctx.strokeRect(minX - pad, minY - pad, maxX - minX + pad * 2, maxY - minY + pad * 2);
        ctx.restore();
      }
    }

    if (drawingRef.current) drawElement(ctx, drawingRef.current, true);
  }, [annotations, selectedId, displaySize, width, height]);

  const scheduleRender = useCallback(() => {
    if (typeof window === "undefined") return;
    if (rafRef.current !== null) return;
    rafRef.current = window.requestAnimationFrame(() => {
      rafRef.current = null;
      render();
    });
  }, [render]);

  useEffect(() => {
    render();
  }, [render]);

  useEffect(
    () => () => {
      if (rafRef.current !== null) window.cancelAnimationFrame(rafRef.current);
    },
    [],
  );

  const getPoint = useCallback(
    (event: React.PointerEvent | PointerEvent): AnnotationPoint => {
      const canvas = canvasRef.current!;
      const rect = canvas.getBoundingClientRect();
      const x = ((event.clientX - rect.left) / rect.width) * width;
      const y = ((event.clientY - rect.top) / rect.height) * height;
      return {
        x: Math.min(Math.max(x, 0), width),
        y: Math.min(Math.max(y, 0), height),
      };
    },
    [width, height],
  );

  const commit = useCallback((next: AnnotationElement[]) => {
    lastSignature.current = JSON.stringify(next);
    setAnnotations(next);
    onChange(next);
    setHistory((previous) => {
      const base = previous.slice(0, historyIndex + 1);
      const updated = [...base, next].slice(-60);
      setHistoryIndex(updated.length - 1);
      return updated;
    });
  }, [historyIndex, onChange]);

  const eraseAt = useCallback(
    (point: AnnotationPoint) => {
      const tolerance = (size / 2) * (width / Math.max(1, displaySize.width));
      const next = annotations.filter((element) => !elementHit(element, point, tolerance));
      if (next.length !== annotations.length) {
        commit(next);
        setSelectedId(null);
      }
    },
    [annotations, commit, displaySize.width, size, width],
  );

  const beginPinch = () => {
    const points = Array.from(pointersRef.current.values());
    if (points.length < 2) return;
    const [a, b] = points;
    pinchRef.current = {
      distance: Math.max(1, Math.hypot(b.x - a.x, b.y - a.y)),
      mid: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 },
      view,
    };
    drawingRef.current = null;
    panRef.current = null;
  };

  const handlePointerDown = (event: React.PointerEvent) => {
    if (loading) return;
    pointersRef.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    tapRef.current = {
      time: Date.now(),
      x: event.clientX,
      y: event.clientY,
      moved: false,
    };

    if (pointersRef.current.size === 2) {
      event.preventDefault();
      beginPinch();
      return;
    }

    event.preventDefault();
    const point = getPoint(event);
    (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);

    if (tool === "pan") {
      panRef.current = { startX: event.clientX, startY: event.clientY, view };
      return;
    }

    if (tool === "select") {
      const tolerance = 14 * (width / Math.max(1, displaySize.width));
      const hit = [...annotations]
        .reverse()
        .find((element) => elementHit(element, point, tolerance));
      setSelectedId(hit?.id ?? null);
      return;
    }

    if (tool === "eraser") {
      eraseAt(point);
      return;
    }

    const element: AnnotationElement = {
      id: createElementId(),
      tool: tool === "pen" ? "pen" : "highlight",
      color,
      size,
      opacity: tool === "highlight" ? 0.32 : 1,
      points: [point],
    };
    drawingRef.current = element;
    setSelectedId(null);
    scheduleRender();
  };

  const handlePointerMove = (event: React.PointerEvent) => {
    if (pointersRef.current.has(event.pointerId)) {
      pointersRef.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    }
    if (
      tapRef.current &&
      Math.hypot(event.clientX - tapRef.current.x, event.clientY - tapRef.current.y) > 8
    ) {
      tapRef.current.moved = true;
    }

    const pinch = pinchRef.current;
    if (pinch && pointersRef.current.size >= 2) {
      event.preventDefault();
      const [a, b] = Array.from(pointersRef.current.values());
      const distance = Math.max(1, Math.hypot(b.x - a.x, b.y - a.y));
      const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      setView(
        clampView({
          scale: pinch.view.scale * (distance / pinch.distance),
          x: pinch.view.x + (mid.x - pinch.mid.x),
          y: pinch.view.y + (mid.y - pinch.mid.y),
        }),
      );
      return;
    }

    const pan = panRef.current;
    if (pan && tool === "pan") {
      event.preventDefault();
      setView(
        clampView({
          scale: pan.view.scale,
          x: pan.view.x + (event.clientX - pan.startX),
          y: pan.view.y + (event.clientY - pan.startY),
        }),
      );
      return;
    }

    if (tool === "eraser" && event.currentTarget.hasPointerCapture?.(event.pointerId)) {
      if (event.buttons === 1 || event.pointerType === "touch") eraseAt(getPoint(event));
      return;
    }
    if (!drawingRef.current) return;
    event.preventDefault();
    const point = getPoint(event);
    const element = drawingRef.current;
    const last = element.points[element.points.length - 1];
    if (Math.hypot(point.x - last.x, point.y - last.y) > Math.max(0.6, width / displaySize.width)) {
      element.points.push(point);
      scheduleRender();
    }
  };

  const handlePointerUp = (event?: React.PointerEvent) => {
    const wasDrawing = Boolean(drawingRef.current);
    const wasPinching = Boolean(pinchRef.current);
    const wasPanning = Boolean(panRef.current);

    if (event) {
      pointersRef.current.delete(event.pointerId);
    } else {
      pointersRef.current.clear();
    }
    if (pointersRef.current.size < 2) pinchRef.current = null;
    panRef.current = null;

    if (drawingRef.current) {
      const element = drawingRef.current;
      drawingRef.current = null;
      if (element.points.length > 0) {
        commit([...annotations, element]);
      }
    }

    const tap = tapRef.current;
    tapRef.current = null;
    if (tap && !tap.moved && !wasDrawing && !wasPinching && !wasPanning) {
      const now = Date.now();
      const isDoubleTap = now - lastTapTimeRef.current < 320;
      lastTapTimeRef.current = isDoubleTap ? 0 : now;
      if (isDoubleTap) {
        setView((current) =>
          current.scale > 1.02 ? DEFAULT_VIEW : clampView({ scale: 2, x: 0, y: 0 }),
        );
      }
      if (isFullscreen) setControlsVisible((current) => !current);
    }
  };

  const undo = useCallback(() => {
    if (historyIndex <= 0) return;
    const nextIndex = historyIndex - 1;
    const next = history[nextIndex] ?? [];
    lastSignature.current = JSON.stringify(next);
    setHistoryIndex(nextIndex);
    setAnnotations(next);
    onChange(next);
    setSelectedId(null);
  }, [history, historyIndex, onChange]);

  const redo = useCallback(() => {
    if (historyIndex >= history.length - 1) return;
    const nextIndex = historyIndex + 1;
    const next = history[nextIndex] ?? [];
    lastSignature.current = JSON.stringify(next);
    setHistoryIndex(nextIndex);
    setAnnotations(next);
    onChange(next);
    setSelectedId(null);
  }, [history, historyIndex, onChange]);

  const deleteSelected = () => {
    if (!selectedId) return;
    commit(annotations.filter((element) => element.id !== selectedId));
    setSelectedId(null);
  };

  const clearAll = () => {
    if (!annotations.length) return;
    commit([]);
    setSelectedId(null);
  };

  const download = useCallback(async () => {
    const image = imageRef.current;
    if (!image) return;
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(image, 0, 0, width, height);
    for (const element of annotations) drawElement(ctx, element, false);
    const link = document.createElement("a");
    link.download = `${assetId}-annotated.png`;
    link.href = canvas.toDataURL("image/png");
    link.click();
  }, [annotations, assetId, height, width]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable)) {
        return;
      }
      const meta = event.metaKey || event.ctrlKey;
      if (meta && event.key.toLowerCase() === "z" && !event.shiftKey) {
        event.preventDefault();
        undo();
      } else if (meta && (event.key.toLowerCase() === "y" || (event.key.toLowerCase() === "z" && event.shiftKey))) {
        event.preventDefault();
        redo();
      } else if ((event.key === "Delete" || event.key === "Backspace") && selectedId) {
        event.preventDefault();
        deleteSelected();
      } else if (event.key === "Escape") {
        if (isFullscreen) {
          setIsFullscreen(false);
          setView(DEFAULT_VIEW);
        } else {
          setSelectedId(null);
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  });

  const selectTool = (next: Tool) => {
    setTool(next);
    setSize(TOOL_DEFAULT_SIZE[next] || size);
    if (next !== "select") setSelectedId(null);
  };

  const toggleFullscreen = () => {
    setView(DEFAULT_VIEW);
    setControlsVisible(true);
    setIsFullscreen((current) => !current);
  };

  const toolbar = (
    <div
      className={cn(
        "flex w-full flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center",
        isFullscreen
          ? "rounded-2xl border border-white/15 bg-black/70 p-2 text-white shadow-2xl backdrop-blur-md"
          : "rounded-xl border border-border bg-background/95 p-2",
      )}
    >
      <div className="grid grid-cols-5 gap-1">
        <ToolButton active={tool === "highlight"} onClick={() => selectTool("highlight")} label="هایلایت">
          <Highlighter className="h-4 w-4" />
        </ToolButton>
        <ToolButton active={tool === "pen"} onClick={() => selectTool("pen")} label="قلم">
          <Pen className="h-4 w-4" />
        </ToolButton>
        <ToolButton active={tool === "eraser"} onClick={() => selectTool("eraser")} label="پاک‌کن">
          <Eraser className="h-4 w-4" />
        </ToolButton>
        <ToolButton active={tool === "select"} onClick={() => selectTool("select")} label="انتخاب">
          <MousePointer2 className="h-4 w-4" />
        </ToolButton>
        <ToolButton active={tool === "pan"} onClick={() => selectTool("pan")} label="جابه‌جایی">
          <Hand className="h-4 w-4" />
        </ToolButton>
      </div>

      <span
        className={cn(
          "hidden h-6 w-px sm:block",
          isFullscreen ? "bg-white/20" : "bg-border",
        )}
      />

      <div className="flex flex-wrap items-center gap-2">
        <div className="flex items-center gap-0.5">
          {COLORS.map((value) => (
            <button
              key={value}
              type="button"
              aria-label={`رنگ ${value}`}
              onClick={() => {
                setColor(value);
                if (tool === "eraser" || tool === "select" || tool === "pan") {
                  selectTool("highlight");
                }
              }}
              className="flex h-11 w-8 touch-manipulation items-center justify-center rounded-lg hover:bg-black/5 dark:hover:bg-white/10"
            >
              <span
                className={cn(
                  "h-6 w-6 shrink-0 rounded-full border-2 transition-transform",
                  color === value
                    ? "border-teal-400 ring-2 ring-teal-400/40"
                    : "border-white/50",
                )}
                style={{ backgroundColor: value }}
              />
            </button>
          ))}
        </div>

        <label className="flex min-w-0 flex-1 items-center gap-2">
          <span className="shrink-0 text-[10px] opacity-70">ضخامت</span>
          <input
            type="range"
            min={2}
            max={48}
            value={size}
            onChange={(event) => setSize(Number(event.target.value))}
            className="h-6 min-w-0 flex-1 cursor-pointer accent-teal-500 sm:w-20 sm:flex-none"
            aria-label="ضخامت قلم"
          />
        </label>
      </div>

      <span
        className={cn(
          "hidden h-6 w-px sm:block",
          isFullscreen ? "bg-white/20" : "bg-border",
        )}
      />

      <div className="flex items-center justify-end gap-1">
        <ToolButton onClick={undo} disabled={historyIndex <= 0} label="واگرد">
          <Undo className="h-4 w-4" />
        </ToolButton>
        <ToolButton onClick={redo} disabled={historyIndex >= history.length - 1} label="ازنو">
          <Redo className="h-4 w-4" />
        </ToolButton>

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              title="بیشتر"
              aria-label="بیشتر"
              className="flex min-h-11 min-w-11 touch-manipulation flex-col items-center justify-center gap-0.5 rounded-lg px-1 text-[10px] leading-tight transition-colors hover:bg-black/10 dark:hover:bg-white/10"
            >
              <MoreHorizontal className="h-4 w-4" />
              <span>بیشتر</span>
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="z-[120] w-44">
            <DropdownMenuItem disabled={!selectedId} onSelect={() => deleteSelected()}>
              <Trash2 className="h-4 w-4" />
              حذف انتخاب
            </DropdownMenuItem>
            <DropdownMenuItem disabled={!annotations.length} onSelect={() => clearAll()}>
              <X className="h-4 w-4" />
              پاک‌کردن همه
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => void download()}>
              <Download className="h-4 w-4" />
              دانلود تصویر
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>

        <ToolButton
          onClick={toggleFullscreen}
          label={isFullscreen ? "خروج از تمام‌صفحه" : "تمام‌صفحه"}
        >
          {isFullscreen ? <Minimize className="h-4 w-4" /> : <Maximize className="h-4 w-4" />}
        </ToolButton>
      </div>
    </div>
  );

  const canvasArea = (
    <div
      className={cn(
        "relative flex items-center justify-center overflow-hidden",
        isFullscreen ? "h-full w-full" : "w-full",
      )}
    >
      <div
        ref={frameRef}
        className={cn(
          "relative",
          isFullscreen ? "flex h-full w-full items-center justify-center p-2 sm:p-4" : "w-full",
        )}
      >
        <div
          className="relative shrink-0 overflow-hidden rounded-lg bg-white shadow-xl"
          style={
            displaySize.width
              ? {
                  width: displaySize.width,
                  height: displaySize.height,
                  transform: `translate3d(${view.x}px, ${view.y}px, 0) scale(${view.scale})`,
                  transformOrigin: "center",
                }
              : { width: "100%", aspectRatio: `${width} / ${height}` }
          }
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            ref={imageRef}
            src={imageSrc}
            alt={alt ?? `تصویر ${assetId}`}
            className="block h-full w-full select-none object-contain"
            draggable={false}
            data-annotation-image="true"
            onLoad={(event) => {
              const image = event.currentTarget;
              if (image.naturalWidth > 0 && image.naturalHeight > 0) {
                setIntrinsic({
                  width: image.naturalWidth,
                  height: image.naturalHeight,
                });
              }
              setLoading(false);
            }}
            onError={() => {
              setLoading(false);
              setImageError(true);
            }}
          />
          <canvas
            ref={canvasRef}
            className={cn(
              "absolute inset-0 h-full w-full touch-none select-none",
              tool === "pan" ? "cursor-grab active:cursor-grabbing" : "cursor-crosshair",
            )}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            onPointerLeave={handlePointerUp}
            onContextMenu={(event) => event.preventDefault()}
          />
          {loading && !imageError && (
            <div className="absolute inset-0 flex items-center justify-center bg-background/40">
              <div className="shimmer h-full w-full" />
            </div>
          )}
          {imageError && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-muted/80 px-4 text-center text-xs text-muted-foreground">
              <span className="text-2xl">⚠️</span>
              <span>تصویر «{assetId}» بارگذاری نشد.</span>
              <button
                type="button"
                onClick={() => {
                  setImageError(false);
                  setLoading(true);
                  setRetryToken(Date.now());
                }}
                className="rounded-lg border border-border bg-background px-3 py-1.5 text-foreground"
              >
                تلاش دوباره
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );

  return (
    <div className={cn("relative", className)}>
      <div className="mb-2 flex items-center justify-between gap-2">
        {!isFullscreen && toolbar}
      </div>

      {!isFullscreen && canvasArea}

      {isFullscreen &&
        typeof document !== "undefined" &&
        createPortal(
          <div className="fixed inset-0 z-[100] flex flex-col bg-black/95 text-white">
            {controlsVisible ? (
              <div className="flex items-start justify-center overflow-x-auto px-2 pb-2 pt-[max(0.5rem,env(safe-area-inset-top))] sm:px-3">
                {toolbar}
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setControlsVisible(true)}
                className="absolute right-2 top-[max(0.5rem,env(safe-area-inset-top))] z-10 rounded-full bg-white/15 px-3 py-2 text-[11px] text-white backdrop-blur hover:bg-white/25"
              >
                نمایش ابزارها
              </button>
            )}
            <div className="min-h-0 flex-1">{canvasArea}</div>
            <div className="flex flex-wrap items-center justify-between gap-2 px-3 pb-[max(0.5rem,env(safe-area-inset-bottom))] pt-2 text-[11px] text-white/70">
              <span>
                یک انگشت: رسم • دو انگشت: بزرگ‌نمایی • برای پنهان‌کردن ابزارها روی
                تصویر بزنید
                {view.scale > 1.02 && (
                  <span className="mr-2 rounded-full bg-white/10 px-2 py-0.5 text-white/80">
                    {view.scale.toFixed(1)}×
                  </span>
                )}
              </span>
              <button
                type="button"
                onClick={toggleFullscreen}
                className="rounded-full bg-white/10 px-3 py-1.5 text-white hover:bg-white/20"
              >
                بستن
              </button>
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
}

function ToolButton({
  children,
  onClick,
  active,
  disabled,
  label,
}: {
  children: React.ReactNode;
  onClick: () => void;
  active?: boolean;
  disabled?: boolean;
  label: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      title={label}
      aria-label={label}
      className={cn(
        "flex min-h-11 min-w-11 touch-manipulation flex-col items-center justify-center gap-0.5 rounded-lg px-1 py-1 text-[10px] leading-tight transition-colors disabled:opacity-35",
        active
          ? "bg-teal-500 text-white"
          : "hover:bg-black/10 dark:hover:bg-white/10",
      )}
    >
      {children}
    </button>
  );
}

interface AssetImageBlockProps {
  assetId: string;
  blockId: string;
  imageUrl: string;
  naturalWidth: number;
  naturalHeight: number;
  alt?: string;
  caption?: string;
  initialAnnotations: AnnotationElement[];
  onAnnotationsChange: (annotations: AnnotationElement[]) => void;
}

export function AssetImageBlock({
  assetId,
  blockId,
  imageUrl,
  naturalWidth,
  naturalHeight,
  alt,
  caption,
  initialAnnotations,
  onAnnotationsChange,
}: AssetImageBlockProps) {
  return (
    <figure className="mb-6 overflow-hidden rounded-2xl border border-border/60 bg-card">
      <div className="border-b border-border/60 bg-muted/20 p-2 sm:p-3">
        <ImageAnnotationCanvas
          key={blockId}
          assetId={assetId}
          imageUrl={imageUrl}
          alt={alt}
          naturalWidth={naturalWidth}
          naturalHeight={naturalHeight}
          initialAnnotations={initialAnnotations}
          onChange={onAnnotationsChange}
          className="w-full"
        />
      </div>
      {caption && (
        <figcaption className="px-3 py-2 text-right text-xs text-muted-foreground">
          {caption}
        </figcaption>
      )}
    </figure>
  );
}

type BlockType =
  | "heading"
  | "paragraph"
  | "list"
  | "image"
  | "table"
  | "callout"
  | "quote"
  | "code"
  | "divider";

interface BaseBlock {
  id: string;
  type: BlockType;
}

interface HeadingBlock extends BaseBlock {
  type: "heading";
  level: 2 | 3 | 4;
  text: string;
}

interface ParagraphBlock extends BaseBlock {
  type: "paragraph";
  text: string;
}

interface ListBlock extends BaseBlock {
  type: "list";
  ordered: boolean;
  items: string[];
}

interface ImageBlock extends BaseBlock {
  type: "image";
  assetId: string;
  alt?: string;
  caption?: string;
}

interface TableBlock extends BaseBlock {
  type: "table";
  headers: string[];
  rows: string[][];
}

interface CalloutBlock extends BaseBlock {
  type: "callout";
  tone: "info" | "warning" | "success" | "danger";
  title?: string;
  text: string;
}

interface QuoteBlock extends BaseBlock {
  type: "quote";
  text: string;
  cite?: string;
}

interface CodeBlock extends BaseBlock {
  type: "code";
  language?: string;
  text: string;
}

interface DividerBlock extends BaseBlock {
  type: "divider";
}

type ContentBlock =
  | HeadingBlock
  | ParagraphBlock
  | ListBlock
  | ImageBlock
  | TableBlock
  | CalloutBlock
  | QuoteBlock
  | CodeBlock
  | DividerBlock;

interface BlockRendererProps {
  blocks: ContentBlock[];
  assets: Record<string, { url: string; width?: number; height?: number }>;
  imageAnnotations: Record<string, AnnotationElement[]>;
  onImageAnnotationsChange: (assetId: string, annotations: AnnotationElement[]) => void;
}

const HEADING_TAG: Record<number, React.ElementType> = { 2: "h2", 3: "h3", 4: "h4" };

const CALLOUT_CONFIG: Record<string, { color: string; bg: string; border: string; label: string }> = {
  info: { color: "text-teal-600 dark:text-teal-400", bg: "bg-teal-500/10", border: "border-teal-500/20", label: "اطلاع" },
  warning: { color: "text-amber-600 dark:text-amber-400", bg: "bg-amber-500/10", border: "border-amber-500/20", label: "هشدار" },
  success: { color: "text-emerald-600 dark:text-emerald-400", bg: "bg-emerald-500/10", border: "border-emerald-500/20", label: "موفقیت" },
  danger: { color: "text-rose-600 dark:text-rose-400", bg: "bg-rose-500/10", border: "border-rose-500/20", label: "خطا" },
};

export function BlockRenderer({
  blocks,
  assets,
  imageAnnotations,
  onImageAnnotationsChange,
}: BlockRendererProps) {
  return (
    <div className="prose-sm max-w-none text-right">
      {blocks.map((block) => {
        switch (block.type) {
          case "heading": {
            const Tag = HEADING_TAG[block.level] ?? "h3";
            return (
              <Tag key={block.id} className="mb-3 mt-6 font-bold text-foreground first:mt-0">
                {block.text}
              </Tag>
            );
          }
          case "paragraph":
            return (
              <p key={block.id} className="mb-4 leading-7 text-foreground">
                {block.text}
              </p>
            );
          case "list": {
            const listStyle = block.ordered ? "list-decimal" : "list-disc";
            return (
              <ul key={block.id} className={cn("mb-4 space-y-1 pl-4 text-foreground", listStyle)}>
                {block.items.map((item, index) => (
                  <li key={index} className="leading-7">{item}</li>
                ))}
              </ul>
            );
          }
          case "image": {
            const asset = assets[block.assetId];
            return (
              <AssetImageBlock
                key={`${block.id}-${asset?.url ?? ""}`}
                blockId={block.id}
                assetId={block.assetId}
                imageUrl={asset?.url ?? ""}
                naturalWidth={asset?.width ?? 600}
                naturalHeight={asset?.height ?? 450}
                alt={block.alt}
                caption={block.caption}
                initialAnnotations={imageAnnotations[block.assetId] ?? []}
                onAnnotationsChange={(annotations: AnnotationData) =>
                  onImageAnnotationsChange(block.assetId, annotations)
                }
              />
            );
          }
          case "table":
            return (
              <div key={block.id} className="mb-6 overflow-x-auto">
                <table className="w-full border-collapse border border-border/60 text-sm">
                  <thead>
                    <tr>
                      {block.headers.map((header, index) => (
                        <th key={index} className="border border-border/60 bg-muted/30 px-2 py-1.5 text-xs font-medium text-muted-foreground">
                          {header}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {block.rows.map((row, rowIndex) => (
                      <tr key={rowIndex} className="border-b border-border/60">
                        {row.map((cell, cellIndex) => (
                          <td key={cellIndex} className="border border-border/60 px-2 py-1.5 text-xs leading-6 text-foreground">
                            {cell}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            );
          case "callout": {
            const config = CALLOUT_CONFIG[block.tone];
            return (
              <div key={block.id} className={cn("mb-4 flex gap-3 rounded-xl border p-3 text-right", config.bg, config.border)}>
                <div className="mt-0.5 shrink-0 text-lg text-foreground">
                  <span aria-hidden="true">{config.label}</span>
                </div>
                <div className="flex-1 leading-7 text-foreground">
                  {block.title && <p className="mb-1 text-xs font-semibold">{block.title}</p>}
                  {block.text}
                </div>
              </div>
            );
          }
          case "quote":
            return (
              <blockquote key={block.id} className="mb-4 border-l-2 border-teal-500 py-2 pl-4 text-right italic text-muted-foreground">
                {block.text}
                {block.cite && <div className="mt-1 text-xs text-muted-foreground">— {block.cite}</div>}
              </blockquote>
            );
          case "code":
            return (
              <pre key={block.id} className="mb-4 overflow-x-auto rounded-xl border border-border/60 bg-muted p-3 font-mono text-xs text-foreground">
                {block.text}
              </pre>
            );
          case "divider":
            return <hr key={block.id} className="my-6 border-border/60" />;
          default:
            return null;
        }
      })}
    </div>
  );
}
