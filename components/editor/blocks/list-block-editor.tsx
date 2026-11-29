"use client";

import { ListOrdered, List as ListIcon, Plus, X } from "lucide-react";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import type { ContentBlock } from "@/lib/content-blocks";
import type { BlockEditorProps } from "./types";

type ListBlock = Extract<ContentBlock, { type: "list" }>;

export function ListBlockEditor({ block, onChange }: BlockEditorProps<ListBlock>) {
  const updateItem = (index: number, value: string) => {
    const items = block.items.map((item, i) => (i === index ? value : item));
    onChange({ ...block, items });
  };

  const removeItem = (index: number) => {
    const items = block.items.filter((_, i) => i !== index);
    onChange({ ...block, items: items.length ? items : [""] });
  };

  const addItem = () => onChange({ ...block, items: [...block.items, ""] });

  return (
    <div className="space-y-2">
      <div className="inline-flex rounded-lg border border-border p-0.5">
        <button
          type="button"
          onClick={() => onChange({ ...block, ordered: false })}
          className={cn(
            "inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs",
            !block.ordered ? "bg-primary/10 text-primary" : "text-muted-foreground",
          )}
        >
          <ListIcon className="h-3.5 w-3.5" />
          نقطه‌ای
        </button>
        <button
          type="button"
          onClick={() => onChange({ ...block, ordered: true })}
          className={cn(
            "inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs",
            block.ordered ? "bg-primary/10 text-primary" : "text-muted-foreground",
          )}
        >
          <ListOrdered className="h-3.5 w-3.5" />
          شماره‌دار
        </button>
      </div>

      <div className="space-y-1.5">
        {block.items.map((item, index) => (
          <div key={index} className="flex items-center gap-2">
            <span className="w-5 shrink-0 text-center text-xs text-muted-foreground">
              {block.ordered ? `${index + 1}.` : "•"}
            </span>
            <Input
              value={item}
              onChange={(event) => updateItem(index, event.target.value)}
              placeholder={`آیتم ${index + 1}`}
              className="h-9"
            />
            <button
              type="button"
              onClick={() => removeItem(index)}
              title="حذف آیتم"
              className="rounded-lg p-1.5 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        ))}
      </div>

      <button
        type="button"
        onClick={addItem}
        className="inline-flex items-center gap-1 rounded-lg border border-dashed border-border px-2.5 py-1.5 text-xs text-muted-foreground hover:border-primary/40 hover:text-primary"
      >
        <Plus className="h-3.5 w-3.5" />
        افزودن آیتم
      </button>
    </div>
  );
}
