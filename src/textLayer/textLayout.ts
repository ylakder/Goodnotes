export type TextDirection = "rtl" | "ltr";

export type PageTemplateId =
  | "blank"
  | "ruled"
  | "narrow-ruled"
  | "grid"
  | "dotted"
  | "graph"
  | "cornell";

/** One keyboard-written text block, positioned in page units (794 x 1123). */
export type TextBlock = {
  id: string;
  /** Baseline number counted from the top of the page (1 = first line height). */
  lineIndex: number;
  /** Boundary edge where the caret starts: right edge for RTL, left edge for LTR. */
  x: number;
  content: string;
  color: string;
};

export const PAGE_WIDTH = 794;
export const PAGE_HEIGHT = 1123;
export const TEXT_MARGIN_X = 56;
export const TEXT_FONT_SIZE = 21;
export const TEXT_MIN_WIDTH = 140;
const PAGE_RIGHT = PAGE_WIDTH - TEXT_MARGIN_X;
const FIRST_BASELINE_MIN = 72;

const STRONG_RTL = /[\u0590-\u08FF\uFB1D-\uFDFF\uFE70-\uFEFF]/;
const STRONG_LTR = /[A-Za-z\u00C0-\u024F]/;

export function lineHeightFor(template: PageTemplateId): number {
  return template === "narrow-ruled" ? 24 : 32;
}

export function getBaseline(lineIndex: number, template: PageTemplateId): number {
  return lineIndex * lineHeightFor(template);
}

/** Offset from a line's top edge to the text baseline inside a line box. */
export function baselineOffset(template: PageTemplateId): number {
  const lh = lineHeightFor(template);
  return lh / 2 + TEXT_FONT_SIZE * 0.35;
}

export function minLineIndex(template: PageTemplateId): number {
  return Math.max(1, Math.ceil(FIRST_BASELINE_MIN / lineHeightFor(template)));
}

export function maxLineIndex(template: PageTemplateId): number {
  const lh = lineHeightFor(template);
  return Math.max(minLineIndex(template), Math.floor((PAGE_HEIGHT - 24) / lh));
}

/** Nearest ruled/virtual line baseline for a page-unit y coordinate. */
export function snapLineIndex(y: number, template: PageTemplateId): number {
  const lh = lineHeightFor(template);
  const wanted = Math.round(y / lh);
  return Math.min(maxLineIndex(template), Math.max(minLineIndex(template), wanted));
}

export function firstStrongDirection(text: string): TextDirection | null {
  for (const char of text) {
    if (STRONG_RTL.test(char)) return "rtl";
    if (STRONG_LTR.test(char)) return "ltr";
  }
  return null;
}

export function detectDirection(text: string, fallback: TextDirection = "ltr"): TextDirection {
  return firstStrongDirection(text) ?? fallback;
}

/** Keeps a click's page x inside the page margins before its direction is known. */
export function clampPageX(x: number): number {
  return Math.min(PAGE_RIGHT, Math.max(TEXT_MARGIN_X, x));
}

export function clampAnchorX(x: number, direction: TextDirection): number {
  if (direction === "rtl") {
    return Math.min(PAGE_RIGHT, Math.max(TEXT_MARGIN_X + TEXT_MIN_WIDTH, x));
  }
  return Math.min(PAGE_RIGHT - TEXT_MIN_WIDTH, Math.max(TEXT_MARGIN_X, x));
}

export type TextBlockGeometry = {
  top: number;
  left: number;
  width: number;
  direction: TextDirection;
};

export function getBlockGeometry(
  block: Pick<TextBlock, "lineIndex" | "x" | "content">,
  template: PageTemplateId,
  fallbackDirection: TextDirection = "ltr",
): TextBlockGeometry {
  const direction = detectDirection(block.content, fallbackDirection);
  const anchorX = clampAnchorX(block.x, direction);
  const top = getBaseline(block.lineIndex, template) - baselineOffset(template);
  if (direction === "rtl") {
    return { top, left: TEXT_MARGIN_X, width: anchorX - TEXT_MARGIN_X, direction };
  }
  return { top, left: anchorX, width: PAGE_RIGHT - anchorX, direction };
}

export function getTextStorageKey(notebookId: number): string {
  return `goodnotes-text-${notebookId}`;
}

function emptyPages(pageCount: number): TextBlock[][] {
  return Array.from({ length: Math.max(0, pageCount) }, () => []);
}

function normalizeBlock(value: unknown): TextBlock | null {
  if (!value || typeof value !== "object") return null;
  const raw = value as Partial<TextBlock>;
  if (typeof raw.id !== "string" || typeof raw.content !== "string") return null;
  if (raw.content.length === 0 || !Number.isFinite(raw.lineIndex) || !Number.isFinite(raw.x)) {
    return null;
  }
  return {
    id: raw.id,
    lineIndex: Math.max(1, Math.round(raw.lineIndex as number)),
    x: raw.x as number,
    content: raw.content,
    color: typeof raw.color === "string" && raw.color ? raw.color : "#1F2937",
  };
}

/** Validates stored text pages and trims/pads them to the notebook page count. */
export function normalizeTextPages(raw: unknown, pageCount: number): TextBlock[][] {
  const pages = emptyPages(pageCount);
  if (!Array.isArray(raw)) return pages;
  for (let index = 0; index < pages.length; index += 1) {
    const page = raw[index];
    if (!Array.isArray(page)) continue;
    pages[index] = page
      .map(normalizeBlock)
      .filter((block): block is TextBlock => block !== null);
  }
  return pages;
}

export function loadTextByPage(notebookId: number, pageCount: number): TextBlock[][] {
  try {
    const saved = localStorage.getItem(getTextStorageKey(notebookId));
    return normalizeTextPages(saved ? JSON.parse(saved) : null, pageCount);
  } catch (error) {
    console.error("Could not load page text:", error);
    return emptyPages(pageCount);
  }
}

/** Serialises text pages, preserving null/undefined pages as empty arrays. */
export function serializeTextPages(pages: TextBlock[][]): string {
  return JSON.stringify(pages.map((page) => page ?? []));
}
