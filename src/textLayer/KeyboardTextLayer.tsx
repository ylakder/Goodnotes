import { useEffect, useRef } from "react";
import {
  PAGE_HEIGHT,
  PAGE_WIDTH,
  TEXT_FONT_SIZE,
  getBlockGeometry,
  lineHeightFor,
  snapLineIndex,
  type PageTemplateId,
  type TextBlock,
  type TextDirection,
} from "./textLayout";

export type TextDraft = {
  pageIndex: number;
  block: TextBlock;
  isNew: boolean;
};

type KeyboardTextLayerProps = {
  pageIndex: number;
  active: boolean;
  blocks: TextBlock[];
  template: PageTemplateId;
  draft: TextDraft | null;
  defaultDirection: TextDirection;
  onDraftChange: (block: TextBlock) => void;
  onCreate: (lineIndex: number, x: number) => void;
  onEdit: (block: TextBlock) => void;
  onCommit: () => void;
};

export function KeyboardTextLayer({
  pageIndex,
  active,
  blocks,
  template,
  draft,
  defaultDirection,
  onDraftChange,
  onCreate,
  onEdit,
  onCommit,
}: KeyboardTextLayerProps) {
  const layerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const lineHeight = lineHeightFor(template);
  const draftBlock = draft && draft.pageIndex === pageIndex ? draft.block : null;
  const editingId = draftBlock?.id ?? null;

  useEffect(() => {
    if (!draftBlock) return;
    const input = inputRef.current;
    if (!input) return;
    input.focus({ preventScroll: true });
    const end = input.value.length;
    input.setSelectionRange(end, end);
    // Only re-focus when the edited block changes, not on every keystroke.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draftBlock?.id]);

  function handlePointerDown(event: React.PointerEvent<HTMLDivElement>) {
    if (!active || event.button !== 0) return;
    const target = event.target as HTMLElement;
    if (target.closest(".editor-text-input")) return;
    // Keep focus on the textarea that is about to mount for a new block.
    event.preventDefault();
    const layer = layerRef.current;
    if (!layer) return;
    const blockElement = target.closest<HTMLElement>(".editor-text-block");
    if (blockElement) {
      const block = blocks.find((item) => item.id === blockElement.dataset.blockId);
      if (!block) return;
      if (editingId !== block.id) onEdit(block);
      return;
    }
    if (draft) onCommit();
    const rect = layer.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const x = ((event.clientX - rect.left) / rect.width) * PAGE_WIDTH;
    const y = ((event.clientY - rect.top) / rect.height) * PAGE_HEIGHT;
    onCreate(snapLineIndex(y, template), x);
  }

  return (
    <div
      ref={layerRef}
      className={`editor-text-layer${active ? " is-active" : ""}`}
      data-text-page-index={pageIndex}
      onPointerDown={handlePointerDown}
    >
      {blocks.map((block) => {
        if (block.id === editingId) return null;
        const geometry = getBlockGeometry(block, template, defaultDirection);
        return (
          <div
            key={block.id}
            className="editor-text-block"
            data-block-id={block.id}
            style={{
              top: geometry.top,
              left: geometry.left,
              width: geometry.width,
              direction: geometry.direction,
              color: block.color,
            }}
          >
            {block.content.split("\n").map((line, index) => (
              <div
                key={index}
                className="editor-text-line"
                dir="auto"
                style={{ height: lineHeight, lineHeight: `${lineHeight}px` }}
              >
                {line || " "}
              </div>
            ))}
          </div>
        );
      })}
      {draftBlock && (() => {
        const geometry = getBlockGeometry(draftBlock, template, defaultDirection);
        const lineCount = Math.max(1, draftBlock.content.split("\n").length);
        return (
          <textarea
            ref={inputRef}
            className="editor-text-input"
            value={draftBlock.content}
            wrap="off"
            spellCheck={false}
            aria-label="Page text"
            style={{
              top: geometry.top,
              left: geometry.left,
              width: geometry.width,
              height: lineCount * lineHeight,
              lineHeight: `${lineHeight}px`,
              fontSize: TEXT_FONT_SIZE,
              direction: geometry.direction,
              color: draftBlock.color,
            }}
            onChange={(event) => onDraftChange({ ...draftBlock, content: event.target.value })}
            onBlur={onCommit}
            onKeyDown={(event) => {
              if (event.key === "Escape") {
                event.preventDefault();
                event.stopPropagation();
                onCommit();
              }
            }}
          />
        );
      })()}
    </div>
  );
}
