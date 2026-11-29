import type { ContentBlock } from "@/lib/content-blocks";
import type { EditorAsset } from "@/lib/editor-blocks";

export interface BlockEditorProps<T extends ContentBlock> {
  block: T;
  onChange: (next: T) => void;
}

export interface ImageBlockEditorProps extends BlockEditorProps<
  Extract<ContentBlock, { type: "image" }>
> {
  noteId: string;
  assets: EditorAsset[];
  onAssetSaved: (asset: EditorAsset) => void;
}
