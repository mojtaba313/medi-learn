"use client";

import type { LucideIcon } from "lucide-react";
import {
  Code2,
  Heading2,
  ImageIcon,
  Lightbulb,
  List,
  Minus,
  Quote,
  Table2,
  Type,
} from "lucide-react";
import type { BlockType, ContentBlock } from "@/lib/content-blocks";
import type { EditorAsset } from "@/lib/editor-blocks";
import { HeadingBlockEditor } from "./blocks/heading-block-editor";
import { ParagraphBlockEditor } from "./blocks/paragraph-block-editor";
import { ListBlockEditor } from "./blocks/list-block-editor";
import { ImageBlockEditor } from "./blocks/image-block-editor";
import { TableBlockEditor } from "./blocks/table-block-editor";
import { CalloutBlockEditor } from "./blocks/callout-block-editor";
import { QuoteBlockEditor } from "./blocks/quote-block-editor";
import { CodeBlockEditor } from "./blocks/code-block-editor";
import { DividerBlockEditor } from "./blocks/divider-block-editor";

export const BLOCK_META: Record<
  BlockType,
  { label: string; hint: string; icon: LucideIcon }
> = {
  heading: { label: "تیتر", hint: "عنوان بخش", icon: Heading2 },
  paragraph: { label: "پاراگراف", hint: "متن آزاد", icon: Type },
  list: { label: "فهرست", hint: "نقطه‌ای یا شماره‌دار", icon: List },
  image: { label: "تصویر", hint: "آپلود، جایگزینی و زیرنویس", icon: ImageIcon },
  table: { label: "جدول", hint: "سطر و ستون دلخواه", icon: Table2 },
  callout: { label: "کادر نکته", hint: "اطلاع، هشدار، نکته", icon: Lightbulb },
  quote: { label: "نقل‌قول", hint: "با ذکر منبع", icon: Quote },
  code: { label: "کد", hint: "متن تک‌فاصله", icon: Code2 },
  divider: { label: "جداکننده", hint: "خط بین بخش‌ها", icon: Minus },
};

export const BLOCK_PALETTE_ORDER: BlockType[] = [
  "paragraph",
  "heading",
  "list",
  "image",
  "table",
  "callout",
  "quote",
  "code",
  "divider",
];

interface BlockEditorProps {
  block: ContentBlock;
  onChange: (next: ContentBlock) => void;
  noteId: string;
  assets: EditorAsset[];
  onAssetSaved: (asset: EditorAsset) => void;
}

export function BlockEditor({
  block,
  onChange,
  noteId,
  assets,
  onAssetSaved,
}: BlockEditorProps) {
  switch (block.type) {
    case "heading":
      return <HeadingBlockEditor block={block} onChange={onChange} />;
    case "paragraph":
      return <ParagraphBlockEditor block={block} onChange={onChange} />;
    case "list":
      return <ListBlockEditor block={block} onChange={onChange} />;
    case "image":
      return (
        <ImageBlockEditor
          block={block}
          onChange={onChange}
          noteId={noteId}
          assets={assets}
          onAssetSaved={onAssetSaved}
        />
      );
    case "table":
      return <TableBlockEditor block={block} onChange={onChange} />;
    case "callout":
      return <CalloutBlockEditor block={block} onChange={onChange} />;
    case "quote":
      return <QuoteBlockEditor block={block} onChange={onChange} />;
    case "code":
      return <CodeBlockEditor block={block} onChange={onChange} />;
    case "divider":
      return <DividerBlockEditor />;
  }
}
