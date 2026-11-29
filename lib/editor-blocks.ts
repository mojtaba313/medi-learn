import {
  splitBlocksByHeadings,
  type BlockType,
  type ContentBlock,
} from "@/lib/content-blocks";

export interface EditorAsset {
  assetId: string;
  fileName: string;
  mimeType: string;
  size: number;
  width: number | null;
  height: number | null;
  /** Cache-busting token used only by the editor preview. */
  version?: number;
}

export interface EditorLesson {
  key: string;
  title: string;
  blocks: ContentBlock[];
}

export const BLOCK_TYPE_LABELS: Record<BlockType, string> = {
  heading: "تیتر",
  paragraph: "پاراگراف",
  list: "فهرست",
  image: "تصویر",
  table: "جدول",
  callout: "کادر نکته",
  quote: "نقل‌قول",
  code: "کد",
  divider: "جداکننده",
};

export function newBlockId() {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return `block-${crypto.randomUUID()}`;
  }
  return `block-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

export function createBlock(type: BlockType): ContentBlock {
  const id = newBlockId();
  switch (type) {
    case "heading":
      return { id, type: "heading", level: 3, text: "" };
    case "paragraph":
      return { id, type: "paragraph", text: "" };
    case "list":
      return { id, type: "list", ordered: false, items: [""] };
    case "image":
      return { id, type: "image", assetId: "", alt: "", caption: "" };
    case "table":
      return {
        id,
        type: "table",
        headers: ["ستون ۱", "ستون ۲"],
        rows: [["", ""]],
      };
    case "callout":
      return { id, type: "callout", tone: "info", title: "", text: "" };
    case "quote":
      return { id, type: "quote", text: "", cite: "" };
    case "code":
      return { id, type: "code", language: "", text: "" };
    case "divider":
      return { id, type: "divider" };
  }
}

/** Turns stored flat blocks into editable lessons (one h2 per lesson). */
export function blocksToLessons(
  blocks: ContentBlock[],
  noteId: string,
  noteTitle: string,
): EditorLesson[] {
  return splitBlocksByHeadings(blocks, noteId, noteTitle).map((lesson) => ({
    key: lesson.id,
    title: lesson.title,
    blocks: lesson.blocks.map((block) => ({ ...block })),
  }));
}

/** Serializes editable lessons back to the flat block array stored on a note. */
export function lessonsToBlocks(lessons: EditorLesson[]): ContentBlock[] {
  const blocks: ContentBlock[] = [];
  for (const lesson of lessons) {
    const title = lesson.title.trim() || "درس بدون عنوان";
    blocks.push({
      id: `lesson-heading-${lesson.key}`.slice(0, 200),
      type: "heading",
      level: 2,
      text: title,
    });
    if (lesson.blocks.length === 0) {
      blocks.push({ id: newBlockId(), type: "paragraph", text: "" });
    } else {
      blocks.push(...lesson.blocks);
    }
  }
  return blocks;
}

export function createLesson(title = "درس جدید"): EditorLesson {
  const key =
    typeof crypto !== "undefined" && "randomUUID" in crypto
      ? `lesson-${crypto.randomUUID()}`
      : `lesson-${Date.now().toString(36)}`;
  return {
    key,
    title,
    blocks: [{ id: newBlockId(), type: "paragraph", text: "" }],
  };
}

export function lessonCharCount(lesson: EditorLesson): number {
  return lesson.blocks.reduce((total, block) => {
    switch (block.type) {
      case "heading":
      case "paragraph":
      case "callout":
      case "quote":
      case "code":
        return total + block.text.length;
      case "list":
        return total + block.items.join("").length;
      case "image":
        return total + (block.caption?.length ?? 0);
      case "table":
        return (
          total +
          block.headers.join("").length +
          block.rows.reduce(
            (sum, row) => sum + row.join("").length,
            0,
          )
        );
      case "divider":
        return total;
    }
  }, 0);
}
