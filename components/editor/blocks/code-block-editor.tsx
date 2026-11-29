"use client";

import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import type { ContentBlock } from "@/lib/content-blocks";
import type { BlockEditorProps } from "./types";

type CodeBlock = Extract<ContentBlock, { type: "code" }>;

export function CodeBlockEditor({ block, onChange }: BlockEditorProps<CodeBlock>) {
  return (
    <div className="space-y-2">
      <Input
        value={block.language ?? ""}
        onChange={(event) => onChange({ ...block, language: event.target.value })}
        placeholder="زبان (مثلاً bash یا python)"
        dir="ltr"
        className="h-9 w-48 text-right font-mono text-xs"
      />
      <Textarea
        value={block.text}
        onChange={(event) => onChange({ ...block, text: event.target.value })}
        placeholder="متن کد…"
        rows={6}
        dir="ltr"
        spellCheck={false}
        className="resize-y bg-muted/40 text-left font-mono text-xs leading-6"
      />
    </div>
  );
}
