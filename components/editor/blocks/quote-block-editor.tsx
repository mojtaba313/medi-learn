"use client";

import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import type { ContentBlock } from "@/lib/content-blocks";
import type { BlockEditorProps } from "./types";

type QuoteBlock = Extract<ContentBlock, { type: "quote" }>;

export function QuoteBlockEditor({ block, onChange }: BlockEditorProps<QuoteBlock>) {
  return (
    <div className="space-y-2">
      <Textarea
        value={block.text}
        onChange={(event) => onChange({ ...block, text: event.target.value })}
        placeholder="متن نقل‌قول…"
        rows={3}
        className="resize-y border-r-2 border-r-teal-500 leading-7"
      />
      <Input
        value={block.cite ?? ""}
        onChange={(event) => onChange({ ...block, cite: event.target.value })}
        placeholder="منبع یا گوینده (اختیاری)"
        className="h-9"
      />
    </div>
  );
}
