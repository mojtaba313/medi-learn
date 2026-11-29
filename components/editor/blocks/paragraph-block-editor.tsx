"use client";

import { Textarea } from "@/components/ui/textarea";
import { toFa } from "@/lib/utils";
import type { ContentBlock } from "@/lib/content-blocks";
import type { BlockEditorProps } from "./types";

type ParagraphBlock = Extract<ContentBlock, { type: "paragraph" }>;

export function ParagraphBlockEditor({
  block,
  onChange,
}: BlockEditorProps<ParagraphBlock>) {
  return (
    <div className="space-y-1.5">
      <Textarea
        value={block.text}
        onChange={(event) => onChange({ ...block, text: event.target.value })}
        placeholder="متن پاراگراف را بنویسید…"
        rows={4}
        className="resize-y border-transparent bg-transparent px-2 leading-7 shadow-none focus-visible:border-input"
      />
      <div className="flex justify-between px-2 text-[10px] text-muted-foreground">
        <span>می‌توانید متن را با Enter به چند خط تقسیم کنید.</span>
        <span>{toFa(block.text.length)} نویسه</span>
      </div>
    </div>
  );
}
