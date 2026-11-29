"use client";

import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import type { ContentBlock } from "@/lib/content-blocks";
import type { BlockEditorProps } from "./types";

type CalloutBlock = Extract<ContentBlock, { type: "callout" }>;

const TONES: Array<{
  value: CalloutBlock["tone"];
  label: string;
  active: string;
}> = [
  { value: "info", label: "اطلاع", active: "border-teal-500/50 bg-teal-500/10 text-teal-700 dark:text-teal-300" },
  { value: "warning", label: "هشدار", active: "border-amber-500/50 bg-amber-500/10 text-amber-700 dark:text-amber-300" },
  { value: "success", label: "نکته کلیدی", active: "border-emerald-500/50 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300" },
  { value: "danger", label: "اخطار", active: "border-rose-500/50 bg-rose-500/10 text-rose-700 dark:text-rose-300" },
];

export function CalloutBlockEditor({
  block,
  onChange,
}: BlockEditorProps<CalloutBlock>) {
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-1.5">
        {TONES.map((tone) => (
          <button
            key={tone.value}
            type="button"
            onClick={() => onChange({ ...block, tone: tone.value })}
            className={cn(
              "rounded-lg border px-2.5 py-1 text-xs transition-colors",
              block.tone === tone.value
                ? tone.active
                : "border-border text-muted-foreground hover:bg-muted",
            )}
          >
            {tone.label}
          </button>
        ))}
      </div>
      <Input
        value={block.title ?? ""}
        onChange={(event) => onChange({ ...block, title: event.target.value })}
        placeholder="عنوان کوتاه (اختیاری)"
        className="h-9"
      />
      <Textarea
        value={block.text}
        onChange={(event) => onChange({ ...block, text: event.target.value })}
        placeholder="متن نکته یا هشدار…"
        rows={3}
        className="resize-y leading-7"
      />
    </div>
  );
}
