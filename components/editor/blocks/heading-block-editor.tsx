"use client";

import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { BlockEditorProps } from "./types";
import type { ContentBlock } from "@/lib/content-blocks";

type HeadingBlock = Extract<ContentBlock, { type: "heading" }>;

export function HeadingBlockEditor({
  block,
  onChange,
}: BlockEditorProps<HeadingBlock>) {
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <Input
          value={block.text}
          onChange={(event) => onChange({ ...block, text: event.target.value })}
          placeholder="عنوان بخش…"
          className="h-10 flex-1 border-transparent bg-transparent px-2 text-base font-bold shadow-none focus-visible:border-input"
        />
        <Select
          value={String(block.level)}
          onValueChange={(value) =>
            onChange({ ...block, level: Number(value) as 3 | 4 })
          }
        >
          <SelectTrigger className="h-9 w-24 shrink-0 text-xs">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="3">تیتر ۳</SelectItem>
            <SelectItem value="4">تیتر ۴</SelectItem>
          </SelectContent>
        </Select>
      </div>
      <p className="px-2 text-[11px] text-muted-foreground">
        تیتر اصلی هر درس از عنوان درس ساخته می‌شود؛ از تیتر ۳ و ۴ برای بخش‌های
        داخلی استفاده کنید.
      </p>
    </div>
  );
}
