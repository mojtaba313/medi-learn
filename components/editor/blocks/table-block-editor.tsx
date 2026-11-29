"use client";

import { Columns3, Rows3, Trash2 } from "lucide-react";
import { Input } from "@/components/ui/input";
import type { ContentBlock } from "@/lib/content-blocks";
import type { BlockEditorProps } from "./types";

type TableBlock = Extract<ContentBlock, { type: "table" }>;

export function TableBlockEditor({ block, onChange }: BlockEditorProps<TableBlock>) {
  const columns = Math.max(
    block.headers.length,
    ...block.rows.map((row) => row.length),
    0,
  );

  const updateHeader = (index: number, value: string) => {
    onChange({
      ...block,
      headers: block.headers.map((header, i) => (i === index ? value : header)),
    });
  };

  const updateCell = (rowIndex: number, cellIndex: number, value: string) => {
    onChange({
      ...block,
      rows: block.rows.map((row, i) =>
        i === rowIndex ? row.map((cell, j) => (j === cellIndex ? value : cell)) : row,
      ),
    });
  };

  const addColumn = () => {
    const headers = [...block.headers, `ستون ${columns + 1}`];
    const rows = block.rows.map((row) => [...row, ""]);
    onChange({ ...block, headers, rows });
  };

  const removeColumn = (index: number) => {
    if (columns <= 1) return;
    onChange({
      ...block,
      headers: block.headers.filter((_, i) => i !== index),
      rows: block.rows.map((row) => row.filter((_, i) => i !== index)),
    });
  };

  const addRow = () => {
    onChange({
      ...block,
      rows: [...block.rows, Array.from({ length: columns }, () => "")],
    });
  };

  const removeRow = (index: number) => {
    onChange({
      ...block,
      rows: block.rows.length > 1 ? block.rows.filter((_, i) => i !== index) : [Array.from({ length: columns }, () => "")],
    });
  };

  return (
    <div className="space-y-2">
      <div className="overflow-x-auto rounded-xl border border-border/60">
        <table className="w-full min-w-[28rem] border-collapse text-sm">
          <thead>
            <tr>
              {Array.from({ length: columns }, (_, index) => (
                <th key={index} className="border border-border/60 bg-muted/30 p-1">
                  <div className="flex items-center gap-1">
                    <Input
                      value={block.headers[index] ?? ""}
                      onChange={(event) => updateHeader(index, event.target.value)}
                      placeholder={`ستون ${index + 1}`}
                      className="h-8 border-transparent bg-transparent text-xs font-semibold shadow-none focus-visible:border-input"
                    />
                    {columns > 1 && (
                      <button
                        type="button"
                        onClick={() => removeColumn(index)}
                        title="حذف ستون"
                        className="shrink-0 rounded p-1 text-muted-foreground hover:text-destructive"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    )}
                  </div>
                </th>
              ))}
              <th className="w-8 border border-border/60" />
            </tr>
          </thead>
          <tbody>
            {block.rows.map((row, rowIndex) => (
              <tr key={rowIndex}>
                {Array.from({ length: columns }, (_, cellIndex) => (
                  <td key={cellIndex} className="border border-border/60 p-1">
                    <Input
                      value={row[cellIndex] ?? ""}
                      onChange={(event) =>
                        updateCell(rowIndex, cellIndex, event.target.value)
                      }
                      className="h-8 border-transparent bg-transparent text-xs shadow-none focus-visible:border-input"
                    />
                  </td>
                ))}
                <td className="border border-border/60 text-center">
                  <button
                    type="button"
                    onClick={() => removeRow(rowIndex)}
                    title="حذف سطر"
                    className="rounded p-1 text-muted-foreground hover:text-destructive"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={addRow}
          className="inline-flex items-center gap-1 rounded-lg border border-dashed border-border px-2.5 py-1.5 text-xs text-muted-foreground hover:border-primary/40 hover:text-primary"
        >
          <Rows3 className="h-3.5 w-3.5" />
          افزودن سطر
        </button>
        <button
          type="button"
          onClick={addColumn}
          className="inline-flex items-center gap-1 rounded-lg border border-dashed border-border px-2.5 py-1.5 text-xs text-muted-foreground hover:border-primary/40 hover:text-primary"
        >
          <Columns3 className="h-3.5 w-3.5" />
          افزودن ستون
        </button>
      </div>
    </div>
  );
}
