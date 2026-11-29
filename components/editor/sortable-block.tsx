"use client";

import {
  ChevronDown,
  ChevronUp,
  Copy,
  GripVertical,
  Trash2,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import type { ContentBlock } from "@/lib/content-blocks";
import type { EditorAsset } from "@/lib/editor-blocks";
import { BLOCK_META, BlockEditor } from "./block-editor";

interface SortableBlockProps {
  block: ContentBlock;
  index: number;
  total: number;
  noteId: string;
  assets: EditorAsset[];
  dragging: boolean;
  isDropTarget: boolean;
  onChange: (next: ContentBlock) => void;
  onAssetSaved: (asset: EditorAsset) => void;
  onDelete: () => void;
  onDuplicate: () => void;
  onMoveUp: () => void;
  onMoveDown: () => void;
  onDragStart: () => void;
  onDragEnd: () => void;
  onDragOver: () => void;
  onDrop: () => void;
}

export function SortableBlock({
  block,
  index,
  total,
  noteId,
  assets,
  dragging,
  isDropTarget,
  onChange,
  onAssetSaved,
  onDelete,
  onDuplicate,
  onMoveUp,
  onMoveDown,
  onDragStart,
  onDragEnd,
  onDragOver,
  onDrop,
}: SortableBlockProps) {
  const meta = BLOCK_META[block.type];
  const Icon = meta.icon;

  return (
    <div
      onDragOver={(event) => {
        event.preventDefault();
        onDragOver();
      }}
      onDrop={(event) => {
        event.preventDefault();
        onDrop();
      }}
      className={cn(
        "group/block relative rounded-2xl border bg-card shadow-sm transition-all",
        dragging
          ? "border-primary/40 opacity-50"
          : "border-border/60 hover:border-border",
        isDropTarget && !dragging && "border-primary ring-2 ring-primary/20",
      )}
    >
      <div className="flex items-center gap-1.5 border-b border-border/50 px-2 py-1.5">
        <button
          type="button"
          draggable
          onDragStart={(event) => {
            event.dataTransfer.effectAllowed = "move";
            event.dataTransfer.setData("text/plain", block.id);
            onDragStart();
          }}
          onDragEnd={onDragEnd}
          title="جابه‌جایی بلوک با کشیدن"
          aria-label="جابه‌جایی بلوک"
          className="cursor-grab rounded-lg p-1.5 text-muted-foreground/60 transition-colors hover:bg-muted hover:text-foreground active:cursor-grabbing"
        >
          <GripVertical className="h-4 w-4" />
        </button>

        <span className="flex min-w-0 items-center gap-1.5 text-xs font-medium text-muted-foreground">
          <Icon className="h-3.5 w-3.5 shrink-0 text-primary/70" />
          <span className="truncate">{meta.label}</span>
        </span>
        <Badge
          variant="secondary"
          className="hidden shrink-0 px-1.5 text-[10px] font-normal sm:inline-flex"
        >
          {index + 1} / {total}
        </Badge>

        <div className="mr-auto flex items-center gap-0.5">
          <button
            type="button"
            onClick={onMoveUp}
            disabled={index === 0}
            title="انتقال به بالا"
            aria-label="انتقال به بالا"
            className="rounded-lg p-1.5 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:opacity-30"
          >
            <ChevronUp className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={onMoveDown}
            disabled={index === total - 1}
            title="انتقال به پایین"
            aria-label="انتقال به پایین"
            className="rounded-lg p-1.5 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:opacity-30"
          >
            <ChevronDown className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={onDuplicate}
            title="تکرار بلوک"
            aria-label="تکرار بلوک"
            className="rounded-lg p-1.5 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
          >
            <Copy className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={onDelete}
            title="حذف بلوک"
            aria-label="حذف بلوک"
            className="rounded-lg p-1.5 text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      <div className="p-3 sm:p-4">
        <BlockEditor
          block={block}
          onChange={onChange}
          noteId={noteId}
          assets={assets}
          onAssetSaved={onAssetSaved}
        />
      </div>
    </div>
  );
}
