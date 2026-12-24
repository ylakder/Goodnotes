import { useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  Plus,
  FileText,
  ZoomIn,
  ZoomOut,
  RotateCcw,
  PenLine,
  Pen,
  Brush,
  Highlighter,
  Pencil,
  Check,
  Settings2,
  SlidersHorizontal,
  MousePointer2,
  Eraser,
  Undo2,
  Redo2,
  ChevronDown,
  Star,
  X,
  Bookmark,
  Save,
  CheckCircle2,
  Download,
  Menu,
  Type,
} from "lucide-react";
import type { CSSProperties, PointerEvent as ReactPointerEvent } from "react";
import { getStroke } from "perfect-freehand";
import { getDocument, GlobalWorkerOptions, type PDFDocumentProxy } from "pdfjs-dist";
import { flushOfflineDatabase } from "./offlineDatabase";
import { KeyboardTextLayer, type TextDraft } from "./textLayer/KeyboardTextLayer";
import {
  clampPageX,
  getTextStorageKey,
  loadTextByPage,
  serializeTextPages,
  type TextBlock,
} from "./textLayer/textLayout";
import { loadPdfBytes } from "./pdfStorage";
import "./NotebookEditor.css";
import { translate, type AppLanguage } from "./i18n";
import type { PageTemplate } from "./types";

GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url).toString();

type PdfBookmark = { id: string; page: number; createdAt: number };
type NotebookEditorProps = {
  notebookId: number;
  title: string;
  isPdf?: boolean;
  pdfPath?: string;
  theme?: "light" | "dark";
  language?: AppLanguage;
  onBack: () => void;
  onPageCountChange?: (count: number) => void;
  onDirtyChange?: (dirty: boolean) => void;
  onSaveHandlerChange?: (handler: (() => Promise<boolean>) | null) => void;
};

type Point = {
  x: number;
  y: number;
  pressure?: number;
};

type InkTool = "fountain" | "ballpoint" | "brush" | "highlighter" | "pencil" | "laser";

type LineStyle = "solid" | "dashed" | "dotted";
type ShapeKind =
  | "line"
  | "arrow"
  | "curve"
  | "circle"
  | "ellipse"
  | "triangle"
  | "rectangle"
  | "polygon"
  | "parallelogram"
  | "trapezoid"
  | "pentagon"
  | "hexagon";

const PAGE_TEMPLATE_OPTIONS: { id: PageTemplate; label: string }[] = [
  { id: "blank", label: "Blank" },
  { id: "ruled", label: "Ruled" },
  { id: "narrow-ruled", label: "Narrow ruled" },
  { id: "grid", label: "Grid" },
  { id: "dotted", label: "Dotted" },
  { id: "graph", label: "Graph" },
  { id: "cornell", label: "Cornell" },
];

function loadPageTemplates(
  notebookId: number,
  pageCount: number,
): PageTemplate[] {
  try {
    const saved = localStorage.getItem(
      `goodnotes-page-templates-${notebookId}`,
    );
    if (saved) {
      const parsed: unknown = JSON.parse(saved);
      if (Array.isArray(parsed)) {
        return Array.from({ length: pageCount }, (_, index) => {
          const value = parsed[index];
          return PAGE_TEMPLATE_OPTIONS.some((option) => option.id === value)
            ? (value as PageTemplate)
            : "blank";
        });
      }
    }
  } catch (error) {
    console.error("Could not load page templates:", error);
  }
  return Array.from({ length: pageCount }, () => "blank");
}

function getPageTemplateStyle(
  template: PageTemplate,
  zoom: number,
): CSSProperties {
  const scale = zoom / 100;
  const ruled = `repeating-linear-gradient(to bottom, transparent 0px, transparent ${31 * scale}px, rgba(91, 132, 190, 0.23) ${31 * scale}px, rgba(91, 132, 190, 0.23) ${32 * scale}px)`;
  const narrowRuled = `repeating-linear-gradient(to bottom, transparent 0px, transparent ${23 * scale}px, rgba(91, 132, 190, 0.22) ${23 * scale}px, rgba(91, 132, 190, 0.22) ${24 * scale}px)`;
  const grid = [
    `repeating-linear-gradient(to right, transparent 0px, transparent ${23 * scale}px, rgba(112, 139, 174, 0.19) ${23 * scale}px, rgba(112, 139, 174, 0.19) ${24 * scale}px)`,
    `repeating-linear-gradient(to bottom, transparent 0px, transparent ${23 * scale}px, rgba(112, 139, 174, 0.19) ${23 * scale}px, rgba(112, 139, 174, 0.19) ${24 * scale}px)`,
  ].join(", ");
  const dotted = `radial-gradient(circle, rgba(105, 130, 164, 0.42) ${0.8 * scale}px, transparent ${1 * scale}px)`;
  const graph = [
    `repeating-linear-gradient(to right, transparent 0px, transparent ${19 * scale}px, rgba(112, 139, 174, 0.13) ${19 * scale}px, rgba(112, 139, 174, 0.13) ${20 * scale}px)`,
    `repeating-linear-gradient(to bottom, transparent 0px, transparent ${19 * scale}px, rgba(112, 139, 174, 0.13) ${19 * scale}px, rgba(112, 139, 174, 0.13) ${20 * scale}px)`,
    `repeating-linear-gradient(to right, transparent 0px, transparent ${99 * scale}px, rgba(94, 126, 170, 0.22) ${99 * scale}px, rgba(94, 126, 170, 0.22) ${100 * scale}px)`,
    `repeating-linear-gradient(to bottom, transparent 0px, transparent ${99 * scale}px, rgba(94, 126, 170, 0.22) ${99 * scale}px, rgba(94, 126, 170, 0.22) ${100 * scale}px)`,
  ].join(", ");
  const cornell = [
    ruled,
    `linear-gradient(to right, transparent 0px, transparent ${139 * scale}px, rgba(205, 93, 93, 0.34) ${139 * scale}px, rgba(205, 93, 93, 0.34) ${140 * scale}px)`,
    `linear-gradient(to bottom, transparent 0px, transparent ${850 * scale}px, rgba(205, 93, 93, 0.34) ${850 * scale}px, rgba(205, 93, 93, 0.34) ${851 * scale}px)`,
  ].join(", ");

  const backgroundImage: Record<PageTemplate, string> = {
    blank: "none",
    ruled,
    "narrow-ruled": narrowRuled,
    grid,
    dotted,
    graph,
    cornell,
  };
  const backgroundSize: Record<PageTemplate, string> = {
    blank: "auto",
    ruled: "100% 100%",
    "narrow-ruled": "100% 100%",
    grid: "100% 100%",
    dotted: `${18 * scale}px ${18 * scale}px`,
    graph: "100% 100%",
    cornell: "100% 100%",
  };
  return {
    backgroundImage: backgroundImage[template],
    backgroundSize: backgroundSize[template],
    // Warm ivory paper inspired by Goodnotes, with a subtle yellow tint.
    backgroundColor: "#F4EBD5",
  };
}

type Stroke = {
  points: Point[];
  color: string;
  width: number;
  tool?: InkTool;
  opacity?: number;
  lineStyle?: LineStyle;
  straightLine?: boolean;
  simulatePressure?: boolean;
  shapeKind?: ShapeKind;
  /** Whether this recognized circle/rectangle receives a translucent fill. */
  fillShape?: boolean;
};

type ToolSettings = {
  color: string;
  colors: string[];
  favoriteColors: string[];
  width: number;
  opacity: number;
  thicknessPresets: number[];
  lineStyle: LineStyle;
  stabilization: number;
  straightLine: boolean;
};

type AllToolSettings = Record<InkTool, ToolSettings>;

const PAGE_WIDTH = 794;
const PAGE_HEIGHT = 1123;
const SHAPE_RECOGNITION_IDLE_MS = 500;
const SHAPE_RECOGNITION_TIMER_MS = SHAPE_RECOGNITION_IDLE_MS;
const SHAPE_HOLD_DEADZONE_PX = 5;

const TOOL_INFO = [
  {
    id: "fountain",
    name: "Fountain Pen",
    shortName: "Fountain",
    description: "Expressive ink for everyday writing",
    icon: PenLine,
  },
  {
    id: "ballpoint",
    name: "Ball Pen",
    shortName: "Ball Pen",
    description: "Consistent and precise writing",
    icon: Pen,
  },
  {
    id: "brush",
    name: "Brush Pen",
    shortName: "Brush",
    description: "Bold strokes and lettering",
    icon: Brush,
  },
  {
    id: "highlighter",
    name: "Highlighter",
    shortName: "Highlight",
    description: "Transparent highlighting",
    icon: Highlighter,
  },
  {
    id: "pencil",
    name: "Pencil",
    shortName: "Pencil",
    description: "Soft sketching and shading",
    icon: Pencil,
  },
  {
    id: "laser",
    name: "Laser Pointer",
    shortName: "Laser",
    description: "A temporary pointer trail that fades away",
    icon: MousePointer2,
  },
] as const;

const DEFAULT_COLORS = [
  "#20202A",
  "#5551A8",
  "#3676D9",
  "#16866E",
  "#D74757",
  "#E58A32",
  "#D2B42F",
  "#9857BD",
  "#E47FA8",
  "#85858F",
];

const DEFAULT_SETTINGS: AllToolSettings = {
  fountain: {
    color: "#20202A",
    colors: [...DEFAULT_COLORS],
    favoriteColors: DEFAULT_COLORS.slice(0, 4),
    width: 2.5,
    opacity: 100,
    thicknessPresets: [1.5, 2.5, 4],
    lineStyle: "solid",
    stabilization: 25,
    straightLine: false,
  },
  ballpoint: {
    color: "#20202A",
    colors: [...DEFAULT_COLORS],
    favoriteColors: DEFAULT_COLORS.slice(0, 4),
    width: 2,
    opacity: 100,
    thicknessPresets: [1, 2, 3],
    lineStyle: "solid",
    stabilization: 15,
    straightLine: false,
  },
  brush: {
    color: "#20202A",
    colors: [...DEFAULT_COLORS],
    favoriteColors: DEFAULT_COLORS.slice(0, 4),
    width: 3,
    opacity: 100,
    thicknessPresets: [2, 3, 5],
    lineStyle: "solid",
    stabilization: 20,
    straightLine: false,
  },
  highlighter: {
    color: "#E8D34D",
    colors: ["#E8D34D", "#A9D66E", "#7BC7E8", "#EFA2C2", "#C2A0E8", "#F3B477"],
    favoriteColors: ["#E8D34D", "#A9D66E", "#7BC7E8", "#EFA2C2"],
    width: 5,
    opacity: 35,
    thicknessPresets: [4, 7, 10],
    lineStyle: "solid",
    stabilization: 35,
    straightLine: false,
  },
  pencil: {
    color: "#777777",
    colors: [...DEFAULT_COLORS],
    favoriteColors: DEFAULT_COLORS.slice(0, 4),
    width: 2,
    opacity: 65,
    thicknessPresets: [1, 2, 3],
    lineStyle: "solid",
    stabilization: 20,
    straightLine: false,
  },
  laser: {
    color: "#F12B45",
    colors: [...DEFAULT_COLORS, "#F12B45"],
    favoriteColors: ["#F12B45", "#3676D9", "#16866E", "#E58A32"],
    width: 3.5,
    opacity: 100,
    thicknessPresets: [2.5, 3.5, 5],
    lineStyle: "solid",
    stabilization: 10,
    straightLine: false,
  },
};

function getStorageKey(notebookId: number) {
  return `goodnotes-notebook-${notebookId}`;
}

function getStrokesStorageKey(notebookId: number) {
  return `goodnotes-drawings-${notebookId}`;
}

// Ink writes are debounced: serialising a whole notebook on every eraser sample
// or stroke is expensive. The pending snapshot is flushed on save, unmount and page hide.
const STROKES_WRITE_DELAY_MS = 350;
type PendingStrokesWrite = { key: string; value: Stroke[][] };
type PendingTextWrite = { key: string; value: TextBlock[][] };
type PendingWrite<T> = { key: string; value: T };

function flushPendingWrite<T>(
  pendingRef: { current: PendingWrite<T> | null },
  timerRef: { current: ReturnType<typeof setTimeout> | null },
) {
  if (timerRef.current) clearTimeout(timerRef.current);
  timerRef.current = null;
  const pending = pendingRef.current;
  pendingRef.current = null;
  if (!pending) return;
  try {
    const value = Array.isArray(pending.value) && pending.key.startsWith("goodnotes-text-")
      ? serializeTextPages(pending.value as TextBlock[][])
      : JSON.stringify(pending.value);
    localStorage.setItem(pending.key, value);
  } catch (error) {
    console.error("Could not save notebook content:", error);
  }
}

function flushPendingStrokesWrite(
  pendingRef: { current: PendingStrokesWrite | null },
  timerRef: { current: ReturnType<typeof setTimeout> | null },
) {
  flushPendingWrite(pendingRef, timerRef);
}

function flushPendingTextWrite(
  pendingRef: { current: PendingTextWrite | null },
  timerRef: { current: ReturnType<typeof setTimeout> | null },
) {
  flushPendingWrite(pendingRef, timerRef);
}

function getSettingsStorageKey() {
  return "goodnotes-writing-tool-settings";
}

function loadPages(notebookId: number): string[] {
  try {
    const saved = localStorage.getItem(getStorageKey(notebookId));

    if (saved) {
      const parsed: unknown = JSON.parse(saved);

      if (
        Array.isArray(parsed) &&
        parsed.every((page) => typeof page === "string")
      ) {
        return parsed.length > 0 ? parsed : [""];
      }
    }
  } catch (error) {
    console.error("Could not load notebook pages:", error);
  }

  return [""];
}

function loadStrokesByPage(notebookId: number): Stroke[][] {
  try {
    const saved = localStorage.getItem(getStrokesStorageKey(notebookId));

    if (saved) {
      const parsed: unknown = JSON.parse(saved);

      if (Array.isArray(parsed)) {
        return parsed.map((page) => (Array.isArray(page) ? page : []));
      }
    }
  } catch (error) {
    console.error("Could not load notebook drawings:", error);
  }

  return [];
}

function loadToolSettings(): AllToolSettings {
  try {
    const saved = localStorage.getItem(getSettingsStorageKey());

    if (saved) {
      const parsed = JSON.parse(saved);

      const result = { ...DEFAULT_SETTINGS };

      for (const tool of Object.keys(DEFAULT_SETTINGS) as InkTool[]) {
        if (parsed[tool]) {
          result[tool] = {
            ...DEFAULT_SETTINGS[tool],
            ...parsed[tool],
            colors: Array.isArray(parsed[tool].colors)
              ? parsed[tool].colors.slice(0, 24)
              : [...DEFAULT_SETTINGS[tool].colors],
            favoriteColors: Array.isArray(parsed[tool].favoriteColors)
              ? parsed[tool].favoriteColors.filter((color: unknown): color is string => typeof color === "string").slice(0, 4)
              : (Array.isArray(parsed[tool].colors) ? parsed[tool].colors.slice(0, 4) : [...DEFAULT_SETTINGS[tool].favoriteColors]),
            thicknessPresets: Array.isArray(parsed[tool].thicknessPresets)
              ? parsed[tool].thicknessPresets.slice(0, 3)
              : [...DEFAULT_SETTINGS[tool].thicknessPresets],
          };
        }
      }

      return result;
    }
  } catch (error) {
    console.error("Could not load pen settings:", error);
  }

  return JSON.parse(JSON.stringify(DEFAULT_SETTINGS));
}

function normalizePressure(value: number, pointerType: string): number {
  // Browsers commonly report 0 for devices that do not expose pressure.
  // Keep a stable neutral pressure instead of making the stroke disappear.
  if (!Number.isFinite(value) || value <= 0)
    return pointerType === "pen" ? 0.5 : 0.5;
  return Math.max(0.05, Math.min(1, value));
}

function getPointFromPointerEvent(
  event: Pick<PointerEvent, "clientX" | "clientY" | "pressure" | "pointerType">,
  element: SVGSVGElement,
): Point {
  const rect = element.getBoundingClientRect();
  const width = Math.max(1, rect.width);
  const height = Math.max(1, rect.height);
  return {
    x: Math.max(
      0,
      Math.min(PAGE_WIDTH, ((event.clientX - rect.left) / width) * PAGE_WIDTH),
    ),
    y: Math.max(
      0,
      Math.min(
        PAGE_HEIGHT,
        ((event.clientY - rect.top) / height) * PAGE_HEIGHT,
      ),
    ),
    pressure: normalizePressure(event.pressure, event.pointerType),
  };
}

function getPointerSamples(event: ReactPointerEvent<SVGSVGElement>): Point[] {
  let nativeSamples: PointerEvent[] = [];
  try {
    const coalesced = event.nativeEvent.getCoalescedEvents?.();
    if (coalesced && coalesced.length > 0) nativeSamples = coalesced;
  } catch {
    // Some Electron/browser + tablet-driver combinations expose the method
    // but throw when it is called. The main pointer event remains sufficient.
  }
  if (nativeSamples.length === 0) nativeSamples = [event.nativeEvent];

  const points = nativeSamples.map((sample) =>
    getPointFromPointerEvent(sample, event.currentTarget),
  );
  const last = points[points.length - 1];
  const current = getPointFromPointerEvent(
    event.nativeEvent,
    event.currentTarget,
  );
  if (!last || pointDistance(last, current) > 0.02) points.push(current);
  return points;
}

function smoothOutlineToPath(outline: [number, number][]): string {
  if (outline.length < 3) return "";

  // perfect-freehand returns a polygonal outline. Quadratic segments through
  // its vertices remove tiny angular bites along the ink edges while keeping
  // the original outline geometry and stroke width.
  const midpoint = (
    a: [number, number],
    b: [number, number],
  ): [number, number] => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];

  const start = midpoint(outline[outline.length - 1], outline[0]);
  let path = `M ${start[0]} ${start[1]}`;
  for (let index = 0; index < outline.length; index += 1) {
    const current = outline[index];
    const next = outline[(index + 1) % outline.length];
    const end = midpoint(current, next);
    path += ` Q ${current[0]} ${current[1]} ${end[0]} ${end[1]}`;
  }
  return `${path} Z`;
}

function strokeToPath(stroke: Stroke): string {
  const points = stroke.points;
  if (points.length === 0) return "";

  if (stroke.straightLine && points.length > 1) {
    const tool = stroke.tool ?? "ballpoint";
    const multipliers: Record<InkTool, number> = {
      fountain: 1.05,
      ballpoint: 1,
      brush: 1.75,
      highlighter: 3.8,
      pencil: 1.15,
      laser: 1,
    };
    const thinning: Record<InkTool, number> = {
      // Handwriting pens use a stable line weight: no pressure taper at either end.
      fountain: 0,
      ballpoint: 0,
      brush: 0.78,
      highlighter: 0.03,
      pencil: 0.38,
      laser: 0,
    };
    const outline = getStroke(
      points.map(
        (point) => [point.x, point.y, 0.5] as [number, number, number],
      ),
      {
        size: stroke.width * multipliers[tool],
        thinning: thinning[tool],
        smoothing: tool === "pencil" ? 0.82 : 0.72,
        streamline: tool === "fountain" ? 0.58 : 0.42,
        simulatePressure: false,
        start: { cap: true, taper: false },
        end: { cap: true, taper: false },
        last: true,
      },
    );
    return smoothOutlineToPath(outline);
  }

  const tool = stroke.tool ?? "ballpoint";
  const multipliers: Record<InkTool, number> = {
    fountain: 1.05,
    ballpoint: 1,
    brush: 1.75,
    highlighter: 3.8,
    pencil: 1.15,
    laser: 1,
  };
  const thinning: Record<InkTool, number> = {
    // Fountain and ballpoint are intended for handwriting, so pressure changes
    // do not make their centerline thinner or create pointed entry/exit tips.
    fountain: 0,
    ballpoint: 0,
    brush: 0.78,
    highlighter: 0.03,
    pencil: 0.38,
    laser: 0,
  };
  const isUniformWritingPen = tool === "fountain" || tool === "ballpoint";

  const outline = getStroke(
    points.map(
      (point) =>
        [
          point.x,
          point.y,
          isUniformWritingPen ? 0.5 : (point.pressure ?? 0.5),
        ] as [number, number, number],
    ),
    {
      size: stroke.width * multipliers[tool],
      thinning: thinning[tool],
      smoothing: tool === "pencil" ? 0.82 : 0.72,
      streamline: tool === "fountain" ? 0.58 : 0.42,
      simulatePressure: isUniformWritingPen
        ? false
        : (stroke.simulatePressure ?? true),
      start: { cap: true, taper: false },
      end: { cap: true, taper: false },
      last: true,
    },
  );

  return smoothOutlineToPath(outline);
}

// Cache completed stroke geometry. During live drawing React re-renders the page;
// previously completed strokes should not run perfect-freehand again on every frame.
const strokePathCache = new WeakMap<Stroke, string>();

function getCachedStrokePath(stroke: Stroke): string {
  const cached = strokePathCache.get(stroke);
  if (cached !== undefined) return cached;
  const path = strokeToPath(stroke);
  strokePathCache.set(stroke, path);
  return path;
}

// Centerline geometry is also immutable once a stroke is committed. Cache it
// separately so dashed lines and recognized shapes do not rebuild long SVG
// path strings whenever the editor renders for cursor or toolbar changes.
const centerlinePathCache = new WeakMap<Stroke, string>();
const polygonPathCache = new WeakMap<Stroke, string>();

function strokeCenterlineToPath(stroke: Stroke): string {
  const cached = centerlinePathCache.get(stroke);
  if (cached !== undefined) return cached;
  const path = stroke.points
    .map((point, index) => `${index === 0 ? "M" : "L"} ${point.x} ${point.y}`)
    .join(" ");
  centerlinePathCache.set(stroke, path);
  return path;
}

/** True for every closed, straight-edged polygon shape. */
function isClosedPolygonShape(kind: ShapeKind | undefined): boolean {
  return (
    kind === "triangle" ||
    kind === "rectangle" ||
    kind === "polygon" ||
    kind === "parallelogram" ||
    kind === "trapezoid" ||
    kind === "pentagon" ||
    kind === "hexagon"
  );
}

/** Closed polygon centerline: SVG stroke keeps one constant width on every side. */
function polygonCenterlineToPath(stroke: Stroke): string {
  const cached = polygonPathCache.get(stroke);
  if (cached !== undefined) return cached;
  const centerline = strokeCenterlineToPath(stroke);
  const path = centerline ? `${centerline} Z` : "";
  polygonPathCache.set(stroke, path);
  return path;
}

function canReceiveShapeHighlight(kind: ShapeKind): boolean {
  return kind === "circle" || kind === "ellipse" || kind === "rectangle";
}

function pointDistance(a: Point, b: Point): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

// Compare page-space points in actual CSS pixels. The drawing viewBox is scaled
// to the visible page, so a fixed page-space threshold would vary with zoom.
function screenPointDistance(
  a: Point,
  b: Point,
  element: SVGSVGElement,
): number {
  const rect = element.getBoundingClientRect();
  const scaleX = rect.width / PAGE_WIDTH;
  const scaleY = rect.height / PAGE_HEIGHT;
  return Math.hypot((a.x - b.x) * scaleX, (a.y - b.y) * scaleY);
}

function getPathLength(points: Point[]): number {
  let length = 0;
  for (let index = 1; index < points.length; index += 1) {
    length += pointDistance(points[index - 1], points[index]);
  }
  return length;
}

function distanceFromSegment(point: Point, start: Point, end: Point): number {
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  const denominator = dx * dx + dy * dy;
  if (denominator === 0) return pointDistance(point, start);
  const t = Math.max(
    0,
    Math.min(
      1,
      ((point.x - start.x) * dx + (point.y - start.y) * dy) / denominator,
    ),
  );
  return pointDistance(point, { x: start.x + t * dx, y: start.y + t * dy });
}

function simplifyPoints(points: Point[], tolerance: number): Point[] {
  if (points.length <= 2) return points;
  let farthestIndex = -1;
  let farthestDistance = 0;
  for (let index = 1; index < points.length - 1; index += 1) {
    const distance = distanceFromSegment(
      points[index],
      points[0],
      points[points.length - 1],
    );
    if (distance > farthestDistance) {
      farthestDistance = distance;
      farthestIndex = index;
    }
  }
  if (farthestDistance <= tolerance || farthestIndex < 0) {
    return [points[0], points[points.length - 1]];
  }
  const left = simplifyPoints(points.slice(0, farthestIndex + 1), tolerance);
  const right = simplifyPoints(points.slice(farthestIndex), tolerance);
  return [...left.slice(0, -1), ...right];
}

function smoothCurvePoints(points: Point[]): Point[] {
  if (points.length < 3) return points.map((point) => ({ ...point }));

  // First remove the small direction changes caused by hand movement. Keep
  // the endpoints fixed so the curve still meets the exact points the user
  // intended, while blending interior control points toward a weighted mean.
  let controls = points.map((point) => ({ ...point }));
  const smoothingPasses = points.length >= 7 ? 3 : 2;
  for (let pass = 0; pass < smoothingPasses; pass += 1) {
    const next = controls.map((point) => ({ ...point }));
    for (let index = 1; index < controls.length - 1; index += 1) {
      const previous = controls[index - 1];
      const current = controls[index];
      const following = controls[index + 1];
      const averageX = previous.x * 0.25 + current.x * 0.5 + following.x * 0.25;
      const averageY = previous.y * 0.25 + current.y * 0.5 + following.y * 0.25;
      // A partial blend preserves the broad mathematical contour instead of
      // shrinking the whole curve toward its chord.
      next[index] = {
        x: current.x * 0.28 + averageX * 0.72,
        y: current.y * 0.28 + averageY * 0.72,
        pressure: current.pressure ?? 0.5,
      };
    }
    controls = next;
  }

  // Interpolate the cleaned controls with a cubic Catmull-Rom spline. This
  // produces a continuously smooth path rather than a rounded polyline, and
  // also works for S-curves and curved arrow shafts.
  const result: Point[] = [{ ...controls[0] }];
  const steps = 9;
  for (let index = 0; index < controls.length - 1; index += 1) {
    const p0 = controls[Math.max(0, index - 1)];
    const p1 = controls[index];
    const p2 = controls[index + 1];
    const p3 = controls[Math.min(controls.length - 1, index + 2)];
    for (let step = 1; step <= steps; step += 1) {
      const t = step / steps;
      const t2 = t * t;
      const t3 = t2 * t;
      const interpolate = (a: number, b: number, c: number, d: number) =>
        0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
      result.push({
        x: interpolate(p0.x, p1.x, p2.x, p3.x),
        y: interpolate(p0.y, p1.y, p2.y, p3.y),
        pressure: p1.pressure ?? 0.5,
      });
    }
  }
  // Avoid spline overshoot at the final endpoint.
  result[result.length - 1] = { ...controls[controls.length - 1] };
  return result;
}

/**
 * Gently removes high-frequency pen jitter from a completed freehand stroke.
 * Endpoints and deliberate corners are kept intact; pressure is preserved.
 */
function smoothInkStroke(stroke: Stroke): Stroke {
  const points = stroke.points;
  if (
    points.length < 7 ||
    stroke.shapeKind ||
    (stroke.lineStyle && stroke.lineStyle !== "solid") ||
    stroke.tool === "highlighter"
  ) {
    return stroke;
  }

  const smoothed = points.map((point) => ({ ...point }));
  let changed = false;

  for (let index = 1; index < points.length - 1; index += 1) {
    const previous = points[index - 1];
    const current = points[index];
    const next = points[index + 1];

    const incomingX = previous.x - current.x;
    const incomingY = previous.y - current.y;
    const outgoingX = next.x - current.x;
    const outgoingY = next.y - current.y;
    const incomingLength = Math.hypot(incomingX, incomingY);
    const outgoingLength = Math.hypot(outgoingX, outgoingY);
    if (incomingLength < 0.001 || outgoingLength < 0.001) continue;

    const cosine = Math.max(
      -1,
      Math.min(
        1,
        (incomingX * outgoingX + incomingY * outgoingY) /
          (incomingLength * outgoingLength),
      ),
    );
    const cornerAngle = (Math.acos(cosine) * 180) / Math.PI;

    // A small interior angle is likely an intentional letter corner or loop.
    if (cornerAngle < 145) continue;

    const targetX = (previous.x + current.x * 2 + next.x) / 4;
    const targetY = (previous.y + current.y * 2 + next.y) / 4;
    let deltaX = (targetX - current.x) * 0.62;
    let deltaY = (targetY - current.y) * 0.62;
    const displacement = Math.hypot(deltaX, deltaY);

    // Avoid moving a point far enough to alter the writer's intended shape.
    if (displacement > 1.35) {
      const scale = 1.35 / displacement;
      deltaX *= scale;
      deltaY *= scale;
    }
    if (Math.hypot(deltaX, deltaY) < 0.035) continue;

    smoothed[index] = {
      ...current,
      x: current.x + deltaX,
      y: current.y + deltaY,
    };
    changed = true;
  }

  return changed ? { ...stroke, points: smoothed } : stroke;
}

function getBoundingBox(points: Point[]) {
  const xs = points.map((point) => point.x);
  const ys = points.map((point) => point.y);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);
  return {
    minX,
    maxX,
    minY,
    maxY,
    width: maxX - minX,
    height: maxY - minY,
    diagonal: Math.hypot(maxX - minX, maxY - minY),
  };
}

function resampleStroke(points: Point[], spacing: number): Point[] {
  if (points.length < 2) return points.slice();
  const result: Point[] = [{ ...points[0] }];
  let carry = 0;
  let previous = points[0];

  for (let index = 1; index < points.length; index += 1) {
    const current = points[index];
    const segmentLength = pointDistance(previous, current);
    if (segmentLength < 0.001) continue;
    let travelled = spacing - carry;

    while (travelled <= segmentLength) {
      const ratio = travelled / segmentLength;
      result.push({
        x: previous.x + (current.x - previous.x) * ratio,
        y: previous.y + (current.y - previous.y) * ratio,
        pressure:
          (previous.pressure ?? 0.5) +
          ((current.pressure ?? 0.5) - (previous.pressure ?? 0.5)) * ratio,
      });
      travelled += spacing;
    }

    carry = (carry + segmentLength) % spacing;
    previous = current;
  }

  const last = points[points.length - 1];
  if (pointDistance(result[result.length - 1], last) > spacing * 0.35) {
    result.push({ ...last });
  }
  return result;
}

function percentile(values: number[], fraction: number): number {
  if (!values.length) return Infinity;
  const sorted = [...values].sort((a, b) => a - b);
  const index = Math.min(
    sorted.length - 1,
    Math.max(0, Math.ceil(fraction * sorted.length) - 1),
  );
  return sorted[index];
}

function getLoopCorners(
  points: Point[],
  diagonal: number,
  toleranceScale = 1,
): Point[] {
  // Work with a genuinely closed contour: the duplicated terminal sample is
  // not a vertex and must never be counted as an extra corner.
  const loop = points.slice();
  if (
    loop.length > 2 &&
    pointDistance(loop[0], loop[loop.length - 1]) <=
      Math.max(8, diagonal * 0.15)
  ) {
    loop.pop();
  }
  if (loop.length < 6) return [];

  const perimeter = getPathLength([...loop, loop[0]]);
  if (perimeter < diagonal * 1.35) return [];

  // RDP is applied to two arcs so the coincident beginning/end of a closed
  // contour cannot collapse the entire shape into a single segment. The
  // tolerance scales with the actual perimeter, not the page zoom.
  let oppositeIndex = 1;
  let oppositeDistance = 0;
  for (let index = 1; index < loop.length; index += 1) {
    const distance = pointDistance(loop[0], loop[index]);
    if (distance > oppositeDistance) {
      oppositeDistance = distance;
      oppositeIndex = index;
    }
  }

  const tolerance = Math.max(2, perimeter * 0.04 * toleranceScale);
  const firstArc = simplifyPoints(loop.slice(0, oppositeIndex + 1), tolerance);
  const secondArc = simplifyPoints(
    [...loop.slice(oppositeIndex), loop[0]],
    tolerance,
  );
  const joined = [...firstArc.slice(0, -1), ...secondArc.slice(0, -1)];
  let corners: Point[] = [];
  const minimumGap = Math.max(2, diagonal * 0.012);
  for (const point of joined) {
    if (
      !corners.length ||
      pointDistance(corners[corners.length - 1], point) > minimumGap
    ) {
      corners.push(point);
    }
  }
  if (
    corners.length > 1 &&
    pointDistance(corners[0], corners[corners.length - 1]) <= minimumGap
  ) {
    corners.pop();
  }

  // Remove near-collinear points by their actual included angle. A straight
  // side with Wacom tremor produces angles close to 180 degrees; it is not a
  // real polygon vertex. Never reduce a valid contour below three vertices.
  let changed = true;
  let passes = 0;
  while (changed && corners.length > 3 && passes < 12) {
    changed = false;
    passes += 1;
    let removeIndex = -1;
    let largestAngle = (150 * Math.PI) / 180;
    for (let index = 0; index < corners.length; index += 1) {
      const previous = corners[(index + corners.length - 1) % corners.length];
      const current = corners[index];
      const next = corners[(index + 1) % corners.length];
      const ax = previous.x - current.x;
      const ay = previous.y - current.y;
      const bx = next.x - current.x;
      const by = next.y - current.y;
      const denominator = Math.hypot(ax, ay) * Math.hypot(bx, by);
      if (denominator < 1e-6) {
        removeIndex = index;
        break;
      }
      const angle = Math.acos(
        Math.max(-1, Math.min(1, (ax * bx + ay * by) / denominator)),
      );
      if (angle > largestAngle) {
        largestAngle = angle;
        removeIndex = index;
      }
    }
    if (removeIndex >= 0) {
      corners = corners.filter((_, index) => index !== removeIndex);
      changed = true;
    }
  }

  return corners;
}

function getPrincipalAxes(points: Point[]) {
  const center = points.reduce(
    (sum, point) => ({
      x: sum.x + point.x / points.length,
      y: sum.y + point.y / points.length,
    }),
    { x: 0, y: 0 },
  );
  let xx = 0;
  let yy = 0;
  let xy = 0;
  for (const point of points) {
    const dx = point.x - center.x;
    const dy = point.y - center.y;
    xx += dx * dx;
    yy += dy * dy;
    xy += dx * dy;
  }
  const angle = 0.5 * Math.atan2(2 * xy, xx - yy);
  return {
    center,
    axisX: { x: Math.cos(angle), y: Math.sin(angle) },
    axisY: { x: -Math.sin(angle), y: Math.cos(angle) },
  };
}

function solveThreeByThree(
  matrix: number[][],
  values: number[],
): number[] | null {
  const rows = matrix.map((row, index) => [...row, values[index]]);
  for (let column = 0; column < 3; column += 1) {
    let pivot = column;
    for (let row = column + 1; row < 3; row += 1) {
      if (Math.abs(rows[row][column]) > Math.abs(rows[pivot][column]))
        pivot = row;
    }
    if (Math.abs(rows[pivot][column]) < 1e-9) return null;
    [rows[column], rows[pivot]] = [rows[pivot], rows[column]];
    const divisor = rows[column][column];
    for (let item = column; item < 4; item += 1) rows[column][item] /= divisor;
    for (let row = 0; row < 3; row += 1) {
      if (row === column) continue;
      const factor = rows[row][column];
      for (let item = column; item < 4; item += 1)
        rows[row][item] -= factor * rows[column][item];
    }
  }
  return [rows[0][3], rows[1][3], rows[2][3]];
}

function makeCircleCandidate(
  points: Point[],
): { points: Point[]; error: number; radius: number } | null {
  const origin = points.reduce(
    (sum, point) => ({
      x: sum.x + point.x / points.length,
      y: sum.y + point.y / points.length,
    }),
    { x: 0, y: 0 },
  );
  let xx = 0;
  let yy = 0;
  let xy = 0;
  let x = 0;
  let y = 0;
  let xxx = 0;
  let yyy = 0;
  let xyy = 0;
  let yxx = 0;
  for (const point of points) {
    // Solve in a translated coordinate system to avoid an ill-conditioned
    // circle fit when page coordinates are several hundred units from zero.
    const px = point.x - origin.x;
    const py = point.y - origin.y;
    const squared = px * px + py * py;
    xx += px * px;
    yy += py * py;
    xy += px * py;
    x += px;
    y += py;
    xxx += px * squared;
    yyy += py * squared;
    xyy += px * py * py;
    yxx += py * px * px;
  }
  const count = points.length;
  const solution = solveThreeByThree(
    [
      [xx, xy, x],
      [xy, yy, y],
      [x, y, count],
    ],
    [
      xxx + xyy,
      yxx + yyy,
      points.reduce((sum, point) => {
        const px = point.x - origin.x;
        const py = point.y - origin.y;
        return sum + px * px + py * py;
      }, 0),
    ],
  );
  if (!solution) return null;
  const localCenterX = solution[0] / 2;
  const localCenterY = solution[1] / 2;
  const centerX = localCenterX + origin.x;
  const centerY = localCenterY + origin.y;
  const constant = solution[2];
  const radiusSquared =
    constant + localCenterX * localCenterX + localCenterY * localCenterY;
  if (!Number.isFinite(radiusSquared) || radiusSquared <= 0) return null;
  const radius = Math.sqrt(radiusSquared);
  if (radius < 5) return null;

  const errors = points.map(
    (point) =>
      Math.abs(pointDistance(point, { x: centerX, y: centerY }) - radius) /
      radius,
  );
  const error = percentile(errors, 0.9);
  const circle: Point[] = [];
  for (let index = 0; index <= 96; index += 1) {
    const angle = (index / 96) * Math.PI * 2;
    circle.push({
      x: centerX + Math.cos(angle) * radius,
      y: centerY + Math.sin(angle) * radius,
      pressure: 0.5,
    });
  }
  return { points: circle, error, radius };
}

function fitEllipse(
  points: Point[],
): { points: Point[]; error: number; ratio: number } | null {
  const { center, axisX, axisY } = getPrincipalAxes(points);
  const projected = points.map((point) => {
    const dx = point.x - center.x;
    const dy = point.y - center.y;
    return { x: dx * axisX.x + dy * axisX.y, y: dx * axisY.x + dy * axisY.y };
  });
  const minX = Math.min(...projected.map((point) => point.x));
  const maxX = Math.max(...projected.map((point) => point.x));
  const minY = Math.min(...projected.map((point) => point.y));
  const maxY = Math.max(...projected.map((point) => point.y));
  const radiusX = (maxX - minX) / 2;
  const radiusY = (maxY - minY) / 2;
  if (radiusX < 5 || radiusY < 5) return null;

  const localCenterX = (minX + maxX) / 2;
  const localCenterY = (minY + maxY) / 2;
  const errors = projected.map((point) => {
    const normalized = Math.sqrt(
      ((point.x - localCenterX) / radiusX) ** 2 +
        ((point.y - localCenterY) / radiusY) ** 2,
    );
    return Math.abs(normalized - 1);
  });
  const error = percentile(errors, 0.9);
  const ratio = Math.min(radiusX, radiusY) / Math.max(radiusX, radiusY);
  const ellipse: Point[] = [];
  for (let index = 0; index <= 96; index += 1) {
    const angle = (index / 96) * Math.PI * 2;
    const localX = localCenterX + Math.cos(angle) * radiusX;
    const localY = localCenterY + Math.sin(angle) * radiusY;
    ellipse.push({
      x: center.x + axisX.x * localX + axisY.x * localY,
      y: center.y + axisX.y * localX + axisY.y * localY,
      pressure: 0.5,
    });
  }
  return { points: ellipse, error, ratio };
}

function makeRotatedRectangle(points: Point[], angle: number): Point[] {
  const axisX = { x: Math.cos(angle), y: Math.sin(angle) };
  const axisY = { x: -Math.sin(angle), y: Math.cos(angle) };
  const projected = points.map((point) => ({
    x: point.x * axisX.x + point.y * axisX.y,
    y: point.x * axisY.x + point.y * axisY.y,
  }));
  const minX = Math.min(...projected.map((point) => point.x));
  const maxX = Math.max(...projected.map((point) => point.x));
  const minY = Math.min(...projected.map((point) => point.y));
  const maxY = Math.max(...projected.map((point) => point.y));
  const corners = [
    { x: minX, y: minY },
    { x: maxX, y: minY },
    { x: maxX, y: maxY },
    { x: minX, y: maxY },
  ];
  const result = corners.map((point) => ({
    x: point.x * axisX.x + point.y * axisY.x,
    y: point.x * axisX.y + point.y * axisY.y,
    pressure: 0.5,
  }));
  return [...result, result[0]];
}

function distanceToPolyline(point: Point, line: Point[]): number {
  let minimum = Infinity;
  for (let index = 1; index < line.length; index += 1) {
    minimum = Math.min(
      minimum,
      distanceFromSegment(point, line[index - 1], line[index]),
    );
  }
  return minimum;
}

function candidateFitError(
  input: Point[],
  candidate: Point[],
  diagonal: number,
): number {
  const sourceLoop = [...input, input[0]];
  const candidateLoop =
    candidate[0] === candidate[candidate.length - 1]
      ? candidate
      : [...candidate, candidate[0]];
  const sourceToCandidate = percentile(
    input.map((point) => distanceToPolyline(point, candidateLoop)),
    0.9,
  );
  const candidateToSource = percentile(
    candidate
      .slice(0, -1)
      .map((point) => distanceToPolyline(point, sourceLoop)),
    0.9,
  );
  return (
    (sourceToCandidate * 0.62 + candidateToSource * 0.38) /
    Math.max(diagonal, 1)
  );
}

/**
 * Recognize a one-stroke arrow whose shaft is a genuine curve.
 * Gesture: draw the curved shaft to its tip, draw one wing, return near the
 * tip, then draw the opposite wing. The local tangent at the tip (rather than
 * the tail-to-tip chord) determines which way the arrowhead should face.
 */
function recognizeCurvedArrow(
  points: Point[],
  diagonal: number,
): Point[] | null {
  if (points.length < 12 || diagonal < 30) return null;

  const simplified = simplifyPoints(points, Math.max(1.1, diagonal * 0.009));
  if (simplified.length < 7 || simplified.length > 64) return null;

  type Candidate = { points: Point[]; score: number };
  let best: Candidate | null = null;

  // One continuous gesture: curved shaft -> tip -> first wing -> return
  // close to tip -> second wing. The return need not land exactly on the tip.
  for (let i = 3; i < simplified.length - 3; i += 1) {
    const progress = i / (simplified.length - 1);
    if (progress < 0.28 || progress > 0.86) continue;

    for (let j = i + 2; j < simplified.length - 1; j += 1) {
      const rawTip = simplified[i];
      const returnPoint = simplified[j];
      const returnDistance = pointDistance(rawTip, returnPoint);
      if (returnDistance > Math.max(7, diagonal * 0.16)) continue;

      const tip: Point = {
        x: (rawTip.x + returnPoint.x) / 2,
        y: (rawTip.y + returnPoint.y) / 2,
        pressure: 0.5,
      };
      const shaft = simplified.slice(0, i + 1);
      if (shaft.length < 4) continue;

      const shaftLength = getPathLength(shaft);
      const chordLength = pointDistance(shaft[0], tip);
      if (shaftLength < diagonal * 0.3 || chordLength < diagonal * 0.22) continue;

      const bend = percentile(
        shaft.map((point) => distanceFromSegment(point, shaft[0], tip)),
        0.9,
      );
      const bendRatio = shaftLength / Math.max(chordLength, 1);
      // This recognizer is only for curved-shaft arrows. Straight arrows are
      // left to the original recognizer below.
      if (bendRatio < 1.018 && bend < diagonal * 0.025) continue;

      let firstWing = simplified[i + 1];
      let firstWingDistance = pointDistance(firstWing, tip);
      for (let k = i + 2; k < j; k += 1) {
        const distance = pointDistance(simplified[k], tip);
        if (distance > firstWingDistance) {
          firstWing = simplified[k];
          firstWingDistance = distance;
        }
      }

      let secondWing = simplified[j + 1];
      let secondWingDistance = pointDistance(secondWing, tip);
      for (let k = j + 2; k < simplified.length; k += 1) {
        const distance = pointDistance(simplified[k], tip);
        if (distance > secondWingDistance) {
          secondWing = simplified[k];
          secondWingDistance = distance;
        }
      }

      const minWing = Math.max(5, diagonal * 0.025);
      const maxWing = chordLength * 0.72;
      if (
        firstWingDistance < minWing ||
        secondWingDistance < minWing ||
        firstWingDistance > maxWing ||
        secondWingDistance > maxWing
      ) continue;

      // Use the tangent immediately before the tip. This works for a curved
      // shaft, unlike comparing both wings with the tail-to-tip chord.
      const tangentPoint = shaft[Math.max(0, shaft.length - 2)];
      const backDirection = {
        x: tangentPoint.x - tip.x,
        y: tangentPoint.y - tip.y,
      };
      const firstVector = { x: firstWing.x - tip.x, y: firstWing.y - tip.y };
      const secondVector = { x: secondWing.x - tip.x, y: secondWing.y - tip.y };
      const angleBetween = (a: Point, b: Point) => {
        const denominator = Math.hypot(a.x, a.y) * Math.hypot(b.x, b.y);
        return denominator > 0.001
          ? Math.acos(Math.max(-1, Math.min(1, (a.x * b.x + a.y * b.y) / denominator)))
          : Math.PI;
      };
      const angleA = angleBetween(backDirection, firstVector);
      const angleB = angleBetween(backDirection, secondVector);
      if (angleA < 0.18 || angleB < 0.18 || angleA > 2.15 || angleB > 2.15) continue;

      const crossA = backDirection.x * firstVector.y - backDirection.y * firstVector.x;
      const crossB = backDirection.x * secondVector.y - backDirection.y * secondVector.x;
      if (crossA * crossB >= 0) continue;

      const lengthBalance =
        Math.abs(firstWingDistance - secondWingDistance) /
        Math.max(firstWingDistance, secondWingDistance, 1);
      const angleBalance = Math.abs(angleA - angleB) / Math.PI;
      const score =
        returnDistance / diagonal + lengthBalance * 0.1 + angleBalance * 0.06;

      if (!best || score < best.score) {
        const shaftControl = simplifyPoints(shaft, Math.max(1.4, diagonal * 0.014));
        const smoothShaft = smoothCurvePoints(shaftControl);
        const normalizedHead = [
          { ...firstWing, pressure: 0.5 },
          { ...tip, pressure: 0.5 },
          { ...secondWing, pressure: 0.5 },
        ];
        best = {
          points: [...smoothShaft.slice(0, -1), { ...tip, pressure: 0.5 }, ...normalizedHead],
          score,
        };
      }
    }
  }

  return best?.points ?? null;
}

function recognizeArrow(points: Point[], diagonal: number): Point[] | null {
  if (points.length < 12 || diagonal < 35) return null;

  // Tablet input often contains small oscillations, and users rarely return
  // to precisely the same tip coordinate. Simplify more gently and allow a
  // wider range of samples than the original strict recognizer.
  const simplified = simplifyPoints(points, Math.max(1.2, diagonal * 0.008));
  if (simplified.length < 5 || simplified.length > 32) return null;

  type ArrowCandidate = {
    tip: Point;
    tail: Point;
    firstWing: Point;
    secondWing: Point;
    score: number;
  };
  let best: ArrowCandidate | null = null;
  const tail = simplified[0];

  // Expected one-stroke gesture:
  // tail -> tip -> first wing -> approximately back to tip -> second wing.
  // The return point is allowed to miss the tip by up to 11% of the arrow's
  // diagonal; the actual wing is selected from the whole excursion, not just
  // its first noisy sample.
  for (let i = 1; i < simplified.length - 3; i += 1) {
    if (i < simplified.length * 0.08 || i > simplified.length * 0.78) continue;

    for (let j = i + 2; j < simplified.length - 1; j += 1) {
      const returnDistance = pointDistance(simplified[i], simplified[j]);
      if (returnDistance > diagonal * 0.11) continue;

      const tip = {
        x: (simplified[i].x + simplified[j].x) / 2,
        y: (simplified[i].y + simplified[j].y) / 2,
        pressure: 0.5,
      };

      let firstWing = simplified[i + 1];
      let firstWingDistance = pointDistance(firstWing, tip);
      for (let k = i + 2; k < j; k += 1) {
        const distance = pointDistance(simplified[k], tip);
        if (distance > firstWingDistance) {
          firstWing = simplified[k];
          firstWingDistance = distance;
        }
      }

      let secondWing = simplified[j + 1];
      let secondWingDistance = pointDistance(secondWing, tip);
      for (let k = j + 2; k < simplified.length; k += 1) {
        const distance = pointDistance(simplified[k], tip);
        if (distance > secondWingDistance) {
          secondWing = simplified[k];
          secondWingDistance = distance;
        }
      }

      const stemLength = pointDistance(tail, tip);
      if (stemLength < diagonal * 0.35) continue;
      if (
        firstWingDistance < diagonal * 0.045 ||
        secondWingDistance < diagonal * 0.045
      )
        continue;
      if (
        firstWingDistance > stemLength * 0.58 ||
        secondWingDistance > stemLength * 0.58
      )
        continue;

      const v1 = { x: tail.x - tip.x, y: tail.y - tip.y };
      const v2 = { x: firstWing.x - tip.x, y: firstWing.y - tip.y };
      const v3 = { x: secondWing.x - tip.x, y: secondWing.y - tip.y };
      const vectorAngle = (a: Point, b: Point) => {
        const denominator = Math.hypot(a.x, a.y) * Math.hypot(b.x, b.y);
        return denominator > 0
          ? Math.acos(
              Math.max(-1, Math.min(1, (a.x * b.x + a.y * b.y) / denominator)),
            )
          : Math.PI;
      };
      const wingAngleA = vectorAngle(v1, v2);
      const wingAngleB = vectorAngle(v1, v3);

      // Both wings must point generally back toward the tail, but they should
      // sit on opposite sides of the stem. These broad limits tolerate an
      // uneven hand-drawn arrowhead without accepting a simple bent line.
      if (
        wingAngleA < 0.12 ||
        wingAngleB < 0.12 ||
        wingAngleA > 1.68 ||
        wingAngleB > 1.68
      )
        continue;
      const crossA = v1.x * v2.y - v1.y * v2.x;
      const crossB = v1.x * v3.y - v1.y * v3.x;
      if (crossA * crossB >= 0) continue;

      const wingLengthBalance =
        Math.abs(firstWingDistance - secondWingDistance) /
        Math.max(firstWingDistance, secondWingDistance, 1);
      const angleBalance = Math.abs(wingAngleA - wingAngleB) / Math.PI;
      const score =
        returnDistance / diagonal +
        wingLengthBalance * 0.12 +
        angleBalance * 0.08;
      if (!best || score < best.score) {
        best = { tip, tail, firstWing, secondWing, score };
      }
    }
  }

  if (!best) return null;
  return [best.tail, best.tip, best.firstWing, best.tip, best.secondWing].map(
    (point) => ({
      ...point,
      pressure: 0.5,
    }),
  );
}

type PreparedRecognitionPath = {
  points: Point[];
  diagonal: number;
  pathLength: number;
  isClosed: boolean;
};

/** Layer 1: normalize pointer samples without altering the visible freehand stroke. */
function prepareRecognitionPath(
  inputPoints: Point[],
): PreparedRecognitionPath | null {
  if (inputPoints.length < 3) return null;

  const finite = inputPoints.filter(
    (point) => Number.isFinite(point.x) && Number.isFinite(point.y),
  );
  const deduplicated: Point[] = [];
  for (const point of finite) {
    const previous = deduplicated[deduplicated.length - 1];
    if (!previous || pointDistance(previous, point) >= 0.12) {
      deduplicated.push({ ...point, pressure: point.pressure ?? 0.5 });
    }
  }
  if (deduplicated.length < 3) return null;

  const initialBounds = getBoundingBox(deduplicated);
  const diagonal = initialBounds.diagonal;
  if (diagonal < 18) return null;

  // Remove only isolated sampling spikes: a point must be far from the chord
  // between its neighbours AND both adjacent segments must be anomalously long.
  // This avoids smoothing away genuine polygon corners or small handwriting detail.
  const segmentLengths: number[] = [];
  for (let index = 1; index < deduplicated.length; index += 1) {
    const length = pointDistance(deduplicated[index - 1], deduplicated[index]);
    if (length > 0.05) segmentLengths.push(length);
  }
  const typicalStep = percentile(segmentLengths, 0.5);
  const spikeLimit = Math.max(3, diagonal * 0.025);
  const cleaned: Point[] = [deduplicated[0]];
  for (let index = 1; index < deduplicated.length - 1; index += 1) {
    const previous = deduplicated[index - 1];
    const current = deduplicated[index];
    const next = deduplicated[index + 1];
    const incoming = pointDistance(previous, current);
    const outgoing = pointDistance(current, next);
    const chordDeviation = distanceFromSegment(current, previous, next);
    const isolatedSpike =
      typicalStep > 0 &&
      incoming > typicalStep * 2.8 &&
      outgoing > typicalStep * 2.8 &&
      chordDeviation > spikeLimit;
    if (!isolatedSpike) cleaned.push(current);
  }
  cleaned.push(deduplicated[deduplicated.length - 1]);

  const bounds = getBoundingBox(cleaned);
  const pathLength = getPathLength(cleaned);
  if (bounds.diagonal < 18 || pathLength < 26) return null;
  const points = resampleStroke(cleaned, Math.max(0.8, bounds.diagonal / 180));
  if (points.length < 3) return null;

  const closingDistance = pointDistance(points[0], points[points.length - 1]);
  const isClosed =
    closingDistance <= Math.max(10, bounds.diagonal * 0.105) &&
    pathLength >= bounds.diagonal * 1.48;
  return { points, diagonal: bounds.diagonal, pathLength, isClosed };
}

/** Detect concentrated direction changes, not the gradual curvature of a circle. */
function countSharpContourCorners(points: Point[]): number {
  if (points.length < 18) return 0;
  const window = Math.max(2, Math.floor(points.length * 0.018));
  const threshold = 0.72; // about 41 degrees of direction change
  const hits: number[] = [];
  for (let index = 0; index < points.length; index += 1) {
    const previous = points[(index - window + points.length) % points.length];
    const current = points[index];
    const next = points[(index + window) % points.length];
    const ax = previous.x - current.x;
    const ay = previous.y - current.y;
    const bx = next.x - current.x;
    const by = next.y - current.y;
    const denominator = Math.hypot(ax, ay) * Math.hypot(bx, by);
    if (denominator < 0.001) continue;
    const interior = Math.acos(
      Math.max(-1, Math.min(1, (ax * bx + ay * by) / denominator)),
    );
    if (Math.PI - interior >= threshold) hits.push(index);
  }
  if (!hits.length) return 0;

  const clusters: number[][] = [];
  for (const index of hits) {
    const current = clusters[clusters.length - 1];
    if (!current || index - current[current.length - 1] > window * 2)
      clusters.push([index]);
    else current.push(index);
  }
  if (clusters.length > 1) {
    const first = clusters[0];
    const last = clusters[clusters.length - 1];
    if (first[0] + points.length - last[last.length - 1] <= window * 2) {
      clusters[0] = [...last, ...first];
      clusters.pop();
    }
  }
  return clusters.length;
}

/** Fit an infinite line to a noisy side using orthogonal least squares (TLS). */
function fitSideLine(
  points: Point[],
): { point: Point; direction: Point; error: number } | null {
  if (points.length < 4) return null;
  const center = points.reduce(
    (sum, point) => ({
      x: sum.x + point.x / points.length,
      y: sum.y + point.y / points.length,
    }),
    { x: 0, y: 0 },
  );
  let xx = 0;
  let yy = 0;
  let xy = 0;
  for (const point of points) {
    const dx = point.x - center.x;
    const dy = point.y - center.y;
    xx += dx * dx;
    yy += dy * dy;
    xy += dx * dy;
  }
  const angle = 0.5 * Math.atan2(2 * xy, xx - yy);
  const direction = { x: Math.cos(angle), y: Math.sin(angle) };
  const normal = { x: -direction.y, y: direction.x };
  const errors = points.map((point) =>
    Math.abs((point.x - center.x) * normal.x + (point.y - center.y) * normal.y),
  );
  return { point: center, direction, error: percentile(errors, 0.9) };
}

function intersectFittedLines(
  first: { point: Point; direction: Point },
  second: { point: Point; direction: Point },
): Point | null {
  const cross =
    first.direction.x * second.direction.y -
    first.direction.y * second.direction.x;
  if (Math.abs(cross) < 0.12) return null;
  const dx = second.point.x - first.point.x;
  const dy = second.point.y - first.point.y;
  const t = (dx * second.direction.y - dy * second.direction.x) / cross;
  const x = first.point.x + t * first.direction.x;
  const y = first.point.y + t * first.direction.y;
  if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
  return { x, y, pressure: 0.5 };
}

/**
 * Polygon reconstruction: fit every noisy edge independently, then intersect
 * adjacent fitted lines. This straightens the sides instead of merely moving
 * the original corner samples onto a guessed rectangle.
 */
function reconstructPolygonFromSides(
  points: Point[],
  vertices: Point[],
  diagonal: number,
): { points: Point[]; error: number } | null {
  if (vertices.length < 3 || vertices.length > 8) return null;
  const loop = points.slice();
  if (
    loop.length > 2 &&
    pointDistance(loop[0], loop[loop.length - 1]) <=
      Math.max(8, diagonal * 0.15)
  )
    loop.pop();
  const indices = vertices.map((vertex) => {
    let bestIndex = 0;
    let bestDistance = Infinity;
    for (let index = 0; index < loop.length; index += 1) {
      const distance = pointDistance(vertex, loop[index]);
      if (distance < bestDistance) {
        bestDistance = distance;
        bestIndex = index;
      }
    }
    return bestIndex;
  });
  if (new Set(indices).size !== indices.length) return null;
  const lines: { point: Point; direction: Point; error: number }[] = [];
  for (let side = 0; side < indices.length; side += 1) {
    const start = indices[side];
    const end = indices[(side + 1) % indices.length];
    const segment: Point[] = [];
    let index = start;
    let guard = 0;
    while (guard++ <= loop.length) {
      segment.push(loop[index]);
      if (index === end) break;
      index = (index + 1) % loop.length;
    }
    const fitted = fitSideLine(segment);
    if (!fitted || fitted.error > Math.max(4.5, diagonal * 0.035)) return null;
    lines.push(fitted);
  }
  const refined: Point[] = [];
  for (let index = 0; index < lines.length; index += 1) {
    const intersection = intersectFittedLines(
      lines[(index + lines.length - 1) % lines.length],
      lines[index],
    );
    if (!intersection) return null;
    if (pointDistance(intersection, vertices[index]) > diagonal * 0.22)
      return null;
    refined.push(intersection);
  }
  const candidate = [...refined, refined[0]];
  const error = candidateFitError(points, candidate, diagonal);
  if (error > 0.115) return null;
  return { points: candidate, error };
}

/** Layer 2: rank shape hypotheses and reject ambiguous fits. */
function recognizeHeldShape(
  inputPoints: Point[],
): { kind: ShapeKind; points: Point[] } | null {
  const prepared = prepareRecognitionPath(inputPoints);
  if (!prepared) return null;
  const { points, diagonal, pathLength, isClosed } = prepared;
  const first = points[0];
  const last = points[points.length - 1];
  if (isClosed && points.length >= 6) {
    const cornerVariants = [
      getLoopCorners(points, diagonal, 1),
      ...[1.2, 1.45, 1.75, 2.1, 2.45].map((scale) =>
        getLoopCorners(points, diagonal, scale),
      ),
    ].filter(
      (variant, index, all) =>
        variant.length >= 3 &&
        all.findIndex(
          (other) =>
            other.length === variant.length &&
            other.every(
              (point, pointIndex) =>
                pointDistance(point, variant[pointIndex]) < 0.5,
            ),
        ) === index,
    );

    const getCornerAngles = (vertices: Point[]) =>
      vertices.map((corner, index) => {
        const previous =
          vertices[(index + vertices.length - 1) % vertices.length];
        const next = vertices[(index + 1) % vertices.length];
        const ax = previous.x - corner.x;
        const ay = previous.y - corner.y;
        const bx = next.x - corner.x;
        const by = next.y - corner.y;
        const denominator = Math.hypot(ax, ay) * Math.hypot(bx, by);
        return denominator > 0.001
          ? Math.acos(
              Math.max(-1, Math.min(1, (ax * bx + ay * by) / denominator)),
            )
          : 0;
      });

    // Curved-shape candidates are evaluated before committing a weak polygon
    // approximation. RDP can reduce a hand-drawn circle to 4-6 broad segments;
    // using the simplified corner count as a hard gate therefore rejects real
    // circles. A circle/ellipse is accepted only when its geometric fit is
    // strong, so square and triangular contours still fail these tests.
    const sharpCornerCount = countSharpContourCorners(points);
    const hasPolygonEvidence = sharpCornerCount >= 3 && sharpCornerCount <= 8;
    const circle = makeCircleCandidate(points);
    const circleErrorLimit = hasPolygonEvidence ? 0.028 : 0.055;
    const circleScoreLimit = hasPolygonEvidence ? 0.045 : 0.075;
    if (circle && circle.error <= circleErrorLimit) {
      const circleScore = candidateFitError(points, circle.points, diagonal);
      if (circleScore <= circleScoreLimit) {
        return { kind: "circle", points: circle.points };
      }
    }

    const ellipse = fitEllipse(points);
    // Any smooth, closed oval-like gesture is normalized to a true circle.
    // This prevents a hand-drawn "egg" from being preserved as an ellipse.
    // Polygonal contours are protected by the same corner-evidence gate used
    // by circle fitting above.
    if (ellipse && ellipse.error <= 0.14 && !hasPolygonEvidence) {
      const center = ellipse.points.slice(0, -1).reduce(
        (sum, point) => ({
          x: sum.x + point.x / (ellipse.points.length - 1),
          y: sum.y + point.y / (ellipse.points.length - 1),
        }),
        { x: 0, y: 0 },
      );
      const radius =
        ellipse.points.slice(0, -1).reduce(
          (sum, point) => sum + pointDistance(point, center),
          0,
        ) / (ellipse.points.length - 1);
      if (Number.isFinite(radius) && radius >= 5) {
        const regularCircle: Point[] = [];
        for (let index = 0; index <= 96; index += 1) {
          const angle = (index / 96) * Math.PI * 2;
          regularCircle.push({
            x: center.x + Math.cos(angle) * radius,
            y: center.y + Math.sin(angle) * radius,
            pressure: 0.5,
          });
        }
        return { kind: "circle", points: regularCircle };
      }
    }

    // Only after curved candidates fail their strict fit thresholds do we
    // classify polygon corners. This preserves true circles without allowing
    // square/triangle strokes to be swallowed by a loose circular heuristic.
    const polygonVariants = cornerVariants
      .filter((variant) => variant.length >= 3 && variant.length <= 6)
      .map((vertices) => {
        const reconstructed = reconstructPolygonFromSides(
          points,
          vertices,
          diagonal,
        );
        return {
          vertices,
          refinedPoints: reconstructed?.points ?? [...vertices, vertices[0]],
          score:
            reconstructed?.error ??
            candidateFitError(points, [...vertices, vertices[0]], diagonal),
          sidesFitted: Boolean(reconstructed),
        };
      })
      .sort((a, b) => a.score - b.score);

    const triangle = polygonVariants.find(
      ({ vertices, score, sidesFitted }) => {
        if (vertices.length !== 3 || score > 0.105 || !sidesFitted)
          return false;
        const angles = getCornerAngles(vertices);
        return angles.every((angle) => angle > 0.16 && angle < Math.PI - 0.08);
      },
    );
    if (triangle) {
      return { kind: "triangle", points: triangle.refinedPoints };
    }

    const quadrilateral = polygonVariants.find(
      ({ vertices, sidesFitted }) => vertices.length === 4 && sidesFitted,
    );
    if (quadrilateral) {
      const vertices = quadrilateral.vertices;
      const sideVectors = vertices.map((point, index) => {
        const next = vertices[(index + 1) % vertices.length];
        return { x: next.x - point.x, y: next.y - point.y };
      });
      const parallelError = (a: Point, b: Point) =>
        Math.abs(a.x * b.y - a.y * b.x) /
        Math.max(Math.hypot(a.x, a.y) * Math.hypot(b.x, b.y), 1);
      const oppositePairAParallel = parallelError(sideVectors[0], sideVectors[2]) < 0.20;
      const oppositePairBParallel = parallelError(sideVectors[1], sideVectors[3]) < 0.20;
      const cornerCosines = vertices.map((corner, index) => {
        const previous = vertices[(index + 3) % 4];
        const next = vertices[(index + 1) % 4];
        const a = { x: previous.x - corner.x, y: previous.y - corner.y };
        const b = { x: next.x - corner.x, y: next.y - corner.y };
        return Math.abs(
          (a.x * b.x + a.y * b.y) /
          Math.max(Math.hypot(a.x, a.y) * Math.hypot(b.x, b.y), 1),
        );
      });
      const isRightAngled = cornerCosines.every((cosine) => cosine <= 0.24);

      if (isRightAngled) {
        const principal = getPrincipalAxes(vertices);
        const edgeAngles = vertices.map((corner, index) => {
          const next = vertices[(index + 1) % vertices.length];
          return Math.atan2(next.y - corner.y, next.x - corner.x);
        });
        const candidateAngles = [
          Math.atan2(principal.axisX.y, principal.axisX.x),
          ...edgeAngles,
        ];
        let bestRectangle: { points: Point[]; score: number } | null = null;
        const testedAngles: number[] = [];
        for (const angle of candidateAngles) {
          const normalized =
            ((angle % (Math.PI / 2)) + Math.PI / 2) % (Math.PI / 2);
          if (testedAngles.some((value) => Math.abs(value - normalized) < 0.025))
            continue;
          testedAngles.push(normalized);
          const candidate = makeRotatedRectangle(points, angle);
          const score = candidateFitError(points, candidate, diagonal);
          if (!bestRectangle || score < bestRectangle.score)
            bestRectangle = { points: candidate, score };
        }
        if (bestRectangle && bestRectangle.score <= 0.18) {
          return { kind: "rectangle", points: bestRectangle.points };
        }
      }

      // Do not force every four-sided contour into a rectangle. Preserve the
      // fitted geometry and explicitly classify its parallel-side structure.
      if (quadrilateral.score <= 0.13) {
        if (oppositePairAParallel && oppositePairBParallel) {
          return { kind: "parallelogram", points: quadrilateral.refinedPoints };
        }
        if (oppositePairAParallel || oppositePairBParallel) {
          return { kind: "trapezoid", points: quadrilateral.refinedPoints };
        }
        return { kind: "polygon", points: quadrilateral.refinedPoints };
      }
    }

    const simplePolygon = polygonVariants.find(
      ({ vertices, score, sidesFitted }) =>
        vertices.length >= 5 &&
        vertices.length <= 6 &&
        score <= 0.105 &&
        sidesFitted,
    );
    if (simplePolygon) {
      const kind: ShapeKind =
        simplePolygon.vertices.length === 5
          ? "pentagon"
          : simplePolygon.vertices.length === 6
            ? "hexagon"
            : "polygon";
      return { kind, points: simplePolygon.refinedPoints };
    }

    return null;
  }

  // Open strokes: detect a curved arrow before a plain arrow or line.
  const curvedArrow = recognizeCurvedArrow(points, diagonal);
  if (curvedArrow) return { kind: "arrow", points: curvedArrow };
  const arrow = recognizeArrow(points, diagonal);
  if (arrow) return { kind: "arrow", points: arrow };

  const openChordLength = pointDistance(first, last);
  const curveLengthRatio = pathLength / Math.max(openChordLength, 1);
  const curveDeviation =
    percentile(
      points.map((point) => distanceFromSegment(point, first, last)),
      0.9,
    ) / Math.max(diagonal, 1);

  // Recognize smooth open curves BEFORE line fitting. Previously the line
  // detector accepted shallow parabolas and arcs first, making the curve
  // detector unreachable for many normal mathematical curves.
  if (
    pathLength >= 34 &&
    points.length >= 8 &&
    openChordLength >= diagonal * 0.12 &&
    curveLengthRatio >= 1.001 &&
    curveLengthRatio <= 2.8 &&
    curveDeviation >= 0.018
  ) {
    let sharpTurns = 0;
    let measuredTurns = 0;
    let positiveTurns = 0;
    let negativeTurns = 0;
    let previousTurnSign = 0;
    let turnSignChanges = 0;
    const step = Math.max(2, Math.floor(points.length / 24));
    for (let index = step; index < points.length - step; index += step) {
      const a = points[index - step];
      const b = points[index];
      const c = points[index + step];
      const v1 = { x: a.x - b.x, y: a.y - b.y };
      const v2 = { x: c.x - b.x, y: c.y - b.y };
      const denominator = Math.hypot(v1.x, v1.y) * Math.hypot(v2.x, v2.y);
      if (denominator < 0.001) continue;
      const interior = Math.acos(
        Math.max(-1, Math.min(1, (v1.x * v2.x + v1.y * v2.y) / denominator)),
      );
      measuredTurns += 1;
      if (interior < 1.18) sharpTurns += 1;
      const cross = v1.x * v2.y - v1.y * v2.x;
      const turnSign = Math.abs(cross) > denominator * 0.0008 ? Math.sign(cross) : 0;
      if (turnSign > 0) positiveTurns += 1;
      if (turnSign < 0) negativeTurns += 1;
      if (turnSign !== 0) {
        if (previousTurnSign !== 0 && turnSign !== previousTurnSign) {
          turnSignChanges += 1;
        }
        previousTurnSign = turnSign;
      }
    }

    const totalSignedTurns = positiveTurns + negativeTurns;
    const dominantTurnShare =
      totalSignedTurns > 0
        ? Math.max(positiveTurns, negativeTurns) / totalSignedTurns
        : 0;
    // Reject angular zig-zags and random pen tremor. A parabola/arc has a
    // mostly consistent turning direction; a broad S-curve has at most a few
    // deliberate inflection points. Draw & Hold supplies the intent signal.
    if (
      measuredTurns > 0 &&
      sharpTurns / measuredTurns < 0.28 &&
      (dominantTurnShare >= 0.62 || turnSignChanges <= 2)
    ) {
      const curveControlPoints = simplifyPoints(
        points,
        Math.max(1.4, diagonal * 0.016),
      );
      return {
        kind: "curve",
        points: smoothCurvePoints(curveControlPoints),
      };
    }
  }

  // Fit a straight line only after curved paths have had a chance to match.
  const principal = getPrincipalAxes(points);
  const firstProjection =
    (first.x - principal.center.x) * principal.axisX.x +
    (first.y - principal.center.y) * principal.axisX.y;
  const lastProjection =
    (last.x - principal.center.x) * principal.axisX.x +
    (last.y - principal.center.y) * principal.axisX.y;
  const lineStart = {
    x: principal.center.x + principal.axisX.x * firstProjection,
    y: principal.center.y + principal.axisX.y * firstProjection,
    pressure: 0.5,
  };
  const lineEnd = {
    x: principal.center.x + principal.axisX.x * lastProjection,
    y: principal.center.y + principal.axisX.y * lastProjection,
    pressure: 0.5,
  };
  const lineError =
    percentile(
      points.map((point) => distanceFromSegment(point, lineStart, lineEnd)),
      0.9,
    ) / diagonal;
  if (
    pathLength >= 24 &&
    lineError <= 0.035 &&
    pathLength / Math.max(pointDistance(lineStart, lineEnd), 1) <= 1.35
  ) {
    return { kind: "line", points: [lineStart, lineEnd] };
  }

  return null;
}

function getStrokeAppearance(stroke: Stroke) {
  const tool = stroke.tool ?? "ballpoint";
  const defaultOpacity: Record<InkTool, number> = {
    fountain: 1,
    ballpoint: 1,
    brush: 0.94,
    highlighter: 0.3,
    pencil: 0.62,
    laser: 1,
  };

  return {
    opacity: stroke.opacity ?? defaultOpacity[tool],
    blend: tool === "highlighter" ? ("multiply" as const) : ("normal" as const),
  };
}

type EditableShape = {
  kind: ShapeKind;
  points: Point[];
  center: Point;
  originPoint: Point;
  lastPointerPoint: Point;
  initialRadius: number;
  initialAngle: number;
};

/** Layer 3: turn a recognized candidate into a live, transformable shape model. */
function createEditableShape(
  recognized: { kind: ShapeKind; points: Point[] },
  originPoint: Point,
): EditableShape {
  const bounds = getBoundingBox(recognized.points);
  const center = {
    x: (bounds.minX + bounds.maxX) / 2,
    y: (bounds.minY + bounds.maxY) / 2,
    pressure: 0.5,
  };
  const initialVector = {
    x: originPoint.x - center.x,
    y: originPoint.y - center.y,
  };
  return {
    kind: recognized.kind,
    points: recognized.points.map((point) => ({ ...point })),
    center,
    originPoint: { ...originPoint },
    lastPointerPoint: { ...originPoint },
    initialRadius: Math.max(1, Math.hypot(initialVector.x, initialVector.y)),
    initialAngle: Math.atan2(initialVector.y, initialVector.x),
  };
}

function NotebookEditor({
  notebookId,
  title,
  isPdf = false,
  pdfPath,
  language = "en",
  theme = "light",
  onBack,
  onPageCountChange,
  onDirtyChange,
  onSaveHandlerChange,
}: NotebookEditorProps) {
  const tx = (value: string) => translate(value, language);
  const isArabic = language === "ar";
  const [pages, setPages] = useState<string[]>(() => loadPages(notebookId));
  const [pdfDocument, setPdfDocument] = useState<PDFDocumentProxy | null>(null);
  const [pdfLoadError, setPdfLoadError] = useState<string | null>(null);
  const [pdfInitialPageReady, setPdfInitialPageReady] = useState(false);
  const [pdfInitialPageError, setPdfInitialPageError] = useState<string | null>(null);
  const pdfCanvasRefs = useRef<Map<number, HTMLCanvasElement>>(new Map());
  const pdfRenderedPagesRef = useRef<Set<number>>(new Set());
  const pdfRenderingPagesRef = useRef<Set<number>>(new Set());
  const pdfRenderTasksRef = useRef<Map<number, { cancel: () => void; promise: Promise<void> }>>(new Map());
  const pageWrapperRefs = useRef<Map<number, HTMLDivElement>>(new Map());
  const pagesScrollRef = useRef<HTMLDivElement | null>(null);
  const scrollFrameRef = useRef<number | null>(null);
  const currentPageRef = useRef(1);
  const restoredPositionForRef = useRef<number | null>(null);
  const [currentPage, setCurrentPage] = useState(1);
  const [pageNumberInput, setPageNumberInput] = useState("1");
  const [isDirty, setIsDirty] = useState(false);
  const dirtyVersionRef = useRef(0);
  const [isSaving, setIsSaving] = useState(false);
  const saveNotebookNowRef = useRef<() => Promise<boolean>>(async () => false);
  const saveInFlightRef = useRef<Promise<boolean> | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [exportDialogOpen, setExportDialogOpen] = useState(false);
  const [exportFrom, setExportFrom] = useState("1");
  const [exportTo, setExportTo] = useState("1");
  const [exportError, setExportError] = useState<string | null>(null);
  const [printPageRange, setPrintPageRange] = useState<{ from: number; to: number } | null>(null);
  const [isPreparingExport, setIsPreparingExport] = useState(false);
  const [pdfBookmarks, setPdfBookmarks] = useState<PdfBookmark[]>(() => {
    try { return JSON.parse(localStorage.getItem(`goodnotes-pdf-bookmarks-${notebookId}`) || "[]") as PdfBookmark[]; }
    catch { return []; }
  });
  const [showPdfBookmarksPanel, setShowPdfBookmarksPanel] = useState(false);

  useEffect(() => {
    window.goodnotes?.setWindowTheme?.(theme);
  }, [theme]);
  const [pageTemplates, setPageTemplates] = useState<PageTemplate[]>(() =>
    loadPageTemplates(notebookId, loadPages(notebookId).length),
  );

  const [strokesByPage, setStrokesByPage] = useState<Stroke[][]>(() =>
    loadStrokesByPage(notebookId),
  );

  const [zoom, setZoom] = useState<number | null>(null);
  const currentZoom = zoom ?? 150;

  const [interactionMode, setInteractionMode] = useState<"draw" | "erase">("draw");
  const [eraserDiameter, setEraserDiameter] = useState<number>(() => {
    try {
      const saved = Number(localStorage.getItem("goodnotes-eraser-diameter"));
      return Number.isFinite(saved) && saved >= 8 && saved <= 72 ? saved : 24;
    } catch {
      return 24;
    }
  });
  const [selectedInkTool, setSelectedInkTool] = useState<InkTool>("fountain");

  useEffect(() => {
    try {
      localStorage.setItem("goodnotes-eraser-diameter", String(eraserDiameter));
    } catch (error) {
      console.warn("Could not save eraser diameter:", error);
    }
  }, [eraserDiameter]);

  const [toolSettings, setToolSettings] =
    useState<AllToolSettings>(loadToolSettings);

  const [activeStroke, setActiveStroke] = useState<Stroke | null>(null);
  const pendingStrokesWriteRef = useRef<PendingStrokesWrite | null>(null);
  const strokesWriteTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [laserTrails, setLaserTrails] = useState<(Stroke & { pageIndex: number })[]>([]);
  const [laserTrailFading, setLaserTrailFading] = useState(false);
  const laserTrailTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [cursorPosition, setCursorPosition] = useState<
    (Point & { pageIndex: number }) | null
  >(null);
  const strokesByPageRef = useRef<Stroke[][]>(strokesByPage);
  type HistorySnapshot = { strokes: Stroke[][]; text: TextBlock[][] };
  const undoStackRef = useRef<HistorySnapshot[]>([]);
  const redoStackRef = useRef<HistorySnapshot[]>([]);
  const [historyVersion, setHistoryVersion] = useState(0);
  const eraserGestureRecordedRef = useRef(false);
  const activeStrokeRef = useRef<Stroke | null>(null);
  const renderFrameRef = useRef<number | null>(null);
  const queuedCursorRef = useRef<(Point & { pageIndex: number }) | null>(null);
  const activePointerIdRef = useRef<number | null>(null);
  const activePointerTypeRef = useRef<string>("mouse");
  const drawingPageIndexRef = useRef(0);

  const [loadedNotebookId, setLoadedNotebookId] = useState(notebookId);
  const [hasLoadedNotebook, setHasLoadedNotebook] = useState(false);

  const [showAdvancedSettings, setShowAdvancedSettings] = useState(false);
  const [showColorLibrary, setShowColorLibrary] = useState(false);
  const [colorMenuPosition, setColorMenuPosition] = useState({ top: 0, left: 0 });
  const colorMenuButtonRef = useRef<HTMLButtonElement | null>(null);
  const [holdToSnapShape] = useState<boolean>(
    () => localStorage.getItem("goodnotes-draw-and-hold") !== "false",
  );
  const [fillSnappedShapes] = useState<boolean>(
    () => localStorage.getItem("goodnotes-shape-highlight-fill") === "true",
  );
  const [textMode, setTextMode] = useState(false);
  const [textByPage, setTextByPage] = useState<TextBlock[][]>(() =>
    loadTextByPage(notebookId, pages.length),
  );
  const textByPageRef = useRef<TextBlock[][]>(textByPage);
  const [textDraft, setTextDraft] = useState<TextDraft | null>(null);
  const textDraftRef = useRef<TextDraft | null>(null);
  const pendingTextWriteRef = useRef<PendingTextWrite | null>(null);
  const textWriteTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [autoSmoothInk] = useState<boolean>(
    () => localStorage.getItem("goodnotes-auto-cleanup") !== "false",
  );
  const pendingShapeRef = useRef<{ kind: ShapeKind; points: Point[] } | null>(
    null,
  );
  const recognitionTimerRef = useRef<ReturnType<typeof setTimeout> | null>(
    null,
  );
  const autoCleanupTimerRef = useRef<ReturnType<typeof setTimeout> | null>(
    null,
  );
  const autoCleanupBatchRef = useRef<{
    pageIndex: number;
    strokeIndices: number[];
    lastStrokeAt: number;
  } | null>(null);
  const lastMovementAtRef = useRef(0);
  const lastRecognitionAnchorRef = useRef<Point | null>(null);
  const shapeAdjustmentRef = useRef<EditableShape | null>(null);
  const activeSettings = toolSettings[selectedInkTool];

  const activeTool = TOOL_INFO.find((tool) => tool.id === selectedInkTool)!;

  const ActiveToolIcon = activeTool.icon;

  function markNotebookDirty() {
    dirtyVersionRef.current += 1;
    setIsDirty(true);
  }

  async function saveNotebookNow(): Promise<boolean> {
    if (saveInFlightRef.current) return saveInFlightRef.current;
    if (!isDirty) return true;

    const saveTask = (async () => {
      let versionToSave = dirtyVersionRef.current;
      setIsSaving(true);
      setSaveError(null);
      try {
        // Let React's persistence effects enqueue the latest snapshots before flushing IndexedDB.
        await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
        flushPendingStrokesWrite(pendingStrokesWriteRef, strokesWriteTimerRef);
        flushPendingTextWrite(pendingTextWriteRef, textWriteTimerRef);
        versionToSave = dirtyVersionRef.current;
        await flushOfflineDatabase(undefined, { waitForTasks: false });
        if (dirtyVersionRef.current !== versionToSave) {
          // A last edit arrived during the flush. Capture and flush that newer version too.
          await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
          flushPendingStrokesWrite(pendingStrokesWriteRef, strokesWriteTimerRef);
          versionToSave = dirtyVersionRef.current;
          await flushOfflineDatabase(undefined, { waitForTasks: false });
        }
        if (dirtyVersionRef.current === versionToSave) {
          setIsDirty(false);
          return true;
        }
        setSaveError(tx("New changes are still waiting to be saved. Please try again."));
        return false;
      } catch (error) {
        console.error("Could not save notebook changes:", error);
        setSaveError(tx("Save failed. Your changes are still here; try again."));
        return false;
      } finally {
        setIsSaving(false);
      }
    })();

    saveInFlightRef.current = saveTask;
    try {
      return await saveTask;
    } finally {
      if (saveInFlightRef.current === saveTask) saveInFlightRef.current = null;
    }
  }

  saveNotebookNowRef.current = saveNotebookNow;

  useEffect(() => {
    onDirtyChange?.(isDirty);
  }, [isDirty, onDirtyChange]);

  useEffect(() => {
    onSaveHandlerChange?.(() => saveNotebookNowRef.current());
    return () => onSaveHandlerChange?.(null);
  }, [notebookId, onSaveHandlerChange]);

  function toggleCurrentBookmark() {
    const existing = pdfBookmarks.find((bookmark) => bookmark.page === currentPage);
    setPdfBookmarks((current) => existing
      ? current.filter((bookmark) => bookmark.page !== currentPage)
      : [...current, { id: `${Date.now()}-${currentPage}`, page: currentPage, createdAt: Date.now() }].sort((a, b) => a.page - b.page));
    markNotebookDirty();
  }

  function goToPage(requestedPage: number) {
    const page = Math.max(1, Math.min(pages.length || 1, Math.trunc(requestedPage)));
    const wrapper = pageWrapperRefs.current.get(page - 1);
    const scroller = pagesScrollRef.current;
    if (!wrapper || !scroller) return;
    const scrollTop = wrapper.getBoundingClientRect().top - scroller.getBoundingClientRect().top + scroller.scrollTop - 24;
    scroller.scrollTo({ top: Math.max(0, scrollTop), behavior: "smooth" });
    currentPageRef.current = page;
    setCurrentPage(page);
    setPageNumberInput(String(page));
    try {
      localStorage.setItem(`goodnotes-reading-position-${notebookId}`, String(page));
    } catch (error) {
      console.warn("Could not save reading position:", error);
    }
  }

  function handlePagesScroll() {
    if (scrollFrameRef.current !== null) return;
    scrollFrameRef.current = window.requestAnimationFrame(() => {
      scrollFrameRef.current = null;
      const scroller = pagesScrollRef.current;
      if (!scroller) return;
      const viewport = scroller.getBoundingClientRect();
      const center = viewport.top + viewport.height * 0.42;
      let closestPage = 0;
      let closestDistance = Number.POSITIVE_INFINITY;
      pageWrapperRefs.current.forEach((element, index) => {
        const rect = element.getBoundingClientRect();
        if (rect.bottom <= viewport.top || rect.top >= viewport.bottom) return;
        const distance = Math.abs(
          rect.top + Math.min(rect.height, viewport.height) * 0.35 - center,
        );
        if (distance < closestDistance) {
          closestDistance = distance;
          closestPage = index;
        }
      });
      const page = closestPage + 1;
      // Avoid React renders and IndexedDB writes for every pixel of scrolling.
      if (page === currentPageRef.current) return;
      currentPageRef.current = page;
      setCurrentPage(page);
      setPageNumberInput(String(page));
      try {
        localStorage.setItem(`goodnotes-reading-position-${notebookId}`, String(page));
      } catch (error) {
        console.warn("Could not save reading position:", error);
      }
    });
  }

  // Restore the last page only after the page list (and, for PDFs, PDF.js) is ready.
  useEffect(() => {
    if (!hasLoadedNotebook || loadedNotebookId !== notebookId || pages.length === 0) return;
    if (isPdf && !pdfDocument) return;
    if (restoredPositionForRef.current === notebookId) return;
    let savedPage = 1;
    try {
      const value = Number(localStorage.getItem(`goodnotes-reading-position-${notebookId}`));
      if (Number.isFinite(value) && value >= 1) savedPage = Math.min(pages.length, Math.trunc(value));
    } catch (error) {
      console.warn("Could not restore reading position:", error);
    }
    restoredPositionForRef.current = notebookId;
    currentPageRef.current = savedPage;
    setCurrentPage(savedPage);
    setPageNumberInput(String(savedPage));
    requestAnimationFrame(() => {
      const wrapper = pageWrapperRefs.current.get(savedPage - 1);
      const scroller = pagesScrollRef.current;
      if (!wrapper || !scroller) return;
      const top = wrapper.getBoundingClientRect().top - scroller.getBoundingClientRect().top + scroller.scrollTop - 24;
      scroller.scrollTo({ top: Math.max(0, top), behavior: "auto" });
    });
  }, [notebookId, loadedNotebookId, hasLoadedNotebook, pages.length, isPdf, pdfDocument]);

  useEffect(() => {
    let cancelled = false;
    let loadedDocument: PDFDocumentProxy | null = null;
    setPdfDocument(null);
    setPdfLoadError(null);
    setPdfInitialPageReady(!isPdf);
    setPdfInitialPageError(null);
    if (!isPdf) return;

    (async () => {
      try {
        const bytes = await loadPdfBytes(notebookId, pdfPath);
        if (!bytes || bytes.byteLength < 5) throw new Error("PDF data is missing or empty.");
        const header = new TextDecoder("ascii").decode(bytes.subarray(0, 5));
        if (header !== "%PDF-") throw new Error("The selected file is not a valid PDF document.");
        const document = await getDocument({ data: bytes.slice() }).promise;
        loadedDocument = document;
        if (cancelled) { await document.destroy(); return; }
        setPdfDocument(document);
        setPages(Array.from({ length: document.numPages }, () => ""));
        setPageTemplates(Array.from({ length: document.numPages }, () => "blank"));
      } catch (error) {
        console.error("Could not open PDF document:", error);
        if (!cancelled) setPdfLoadError(tx("Unable to read this PDF."));
      }
    })();

    return () => {
      cancelled = true;
      if (loadedDocument) void loadedDocument.destroy();
    };
  }, [notebookId, isPdf, pdfPath]);

  // Render PDF pages on demand. A long PDF should not allocate a full-size
  // canvas for every page before the user has even scrolled to them.
  useEffect(() => {
    if (!pdfDocument) return;
    let cancelled = false;
    const tasks = pdfRenderTasksRef.current;
    pdfRenderedPagesRef.current.clear();
    pdfRenderingPagesRef.current.clear();
    const initialPageIndex = Math.max(0, Math.min(pages.length - 1, currentPageRef.current - 1));
    setPdfInitialPageReady(false);
    setPdfInitialPageError(null);

    const renderPage = async (index: number) => {
      if (
        cancelled ||
        pdfRenderedPagesRef.current.has(index) ||
        pdfRenderingPagesRef.current.has(index)
      ) return;
      const canvas = pdfCanvasRefs.current.get(index);
      if (!canvas) {
        if (index === initialPageIndex) setPdfInitialPageError(tx("The page surface is not ready. Please return to the library and reopen the book."));
        return;
      }
      pdfRenderingPagesRef.current.add(index);
      try {
        const page = await pdfDocument.getPage(index + 1);
        if (cancelled) return;
        const base = page.getViewport({ scale: 1 });
        const scale = Math.min(2, Math.max(1, 1588 / base.width));
        const viewport = page.getViewport({ scale });
        const context = canvas.getContext("2d", { alpha: false });
        if (!context) {
          if (index === initialPageIndex) setPdfInitialPageError(tx("Could not prepare the page display surface."));
          return;
        }
        canvas.width = Math.floor(viewport.width);
        canvas.height = Math.floor(viewport.height);
        const task = page.render({ canvasContext: context, viewport });
        tasks.set(index, task);
        await task.promise;
        if (!cancelled) {
          pdfRenderedPagesRef.current.add(index);
          if (index === initialPageIndex) setPdfInitialPageReady(true);
        }
      } catch (error) {
        if (!cancelled) {
          console.error(`Could not render PDF page ${index + 1}:`, error);
          if (index === initialPageIndex) setPdfInitialPageError(tx("Could not render the page."));
        }
      } finally {
        tasks.delete(index);
        pdfRenderingPagesRef.current.delete(index);
      }
    };

    // Render the page the reader is returning to before revealing the book.
    void renderPage(initialPageIndex);

    const canvases = [...pdfCanvasRefs.current.entries()];
    if (typeof IntersectionObserver === "undefined") {
      void canvases.reduce(
        (chain, [index]) => chain.then(() => renderPage(index)),
        Promise.resolve(),
      );
    } else {
      const observer = new IntersectionObserver(
        (entries) => {
          for (const entry of entries) {
            if (!entry.isIntersecting) continue;
            const index = Number((entry.target as HTMLElement).dataset.pdfPageIndex);
            if (Number.isInteger(index)) void renderPage(index);
          }
        },
        { root: pagesScrollRef.current, rootMargin: "1100px 0px", threshold: 0.01 },
      );
      for (const [index, canvas] of canvases) {
        canvas.dataset.pdfPageIndex = String(index);
        observer.observe(canvas);
      }
      return () => {
        cancelled = true;
        observer.disconnect();
        for (const task of tasks.values()) task.cancel();
        tasks.clear();
        pdfRenderingPagesRef.current.clear();
      };
    }

    return () => {
      cancelled = true;
      for (const task of tasks.values()) task.cancel();
      tasks.clear();
      pdfRenderingPagesRef.current.clear();
    };
  }, [pdfDocument, pages.length]);

  useEffect(() => {
    restoredPositionForRef.current = null;
    setHasLoadedNotebook(false);
    currentPageRef.current = 1;
    setCurrentPage(1);
    setPageNumberInput("1");
    const loadedPages = loadPages(notebookId);
    setPages(loadedPages);
    setPageTemplates(loadPageTemplates(notebookId, loadedPages.length));
    const loadedDrawings = loadStrokesByPage(notebookId);
    try {
      setPdfBookmarks(JSON.parse(localStorage.getItem(`goodnotes-pdf-bookmarks-${notebookId}`) || "[]") as PdfBookmark[]);
    } catch { setPdfBookmarks([]); }
    setIsDirty(false);
    dirtyVersionRef.current = 0;
    setSaveError(null);
    setShowPdfBookmarksPanel(false);
    strokesByPageRef.current = loadedDrawings;
    setStrokesByPage(loadedDrawings);
    const loadedText = loadTextByPage(notebookId, loadedPages.length);
    textByPageRef.current = loadedText;
    setTextByPage(loadedText);
    textDraftRef.current = null;
    setTextDraft(null);
    setTextMode(false);
    if (textWriteTimerRef.current) clearTimeout(textWriteTimerRef.current);
    textWriteTimerRef.current = null;
    pendingTextWriteRef.current = null;
    undoStackRef.current = [];
    redoStackRef.current = [];
    setHistoryVersion((version) => version + 1);
    setZoom(null);
    setInteractionMode("draw");
    if (renderFrameRef.current !== null) {
      window.cancelAnimationFrame(renderFrameRef.current);
      renderFrameRef.current = null;
    }
    queuedCursorRef.current = null;
    activeStrokeRef.current = null;
    activePointerIdRef.current = null;
    pendingShapeRef.current = null;
    shapeAdjustmentRef.current = null;
    if (recognitionTimerRef.current) clearTimeout(recognitionTimerRef.current);
    recognitionTimerRef.current = null;
    if (autoCleanupTimerRef.current) clearTimeout(autoCleanupTimerRef.current);
    autoCleanupTimerRef.current = null;
    autoCleanupBatchRef.current = null;
    setActiveStroke(null);
    setLoadedNotebookId(notebookId);
    setHasLoadedNotebook(true);
  }, [notebookId]);

  useEffect(() => {
    if (loadedNotebookId !== notebookId) return;

    try {
      localStorage.setItem(getStorageKey(notebookId), JSON.stringify(pages));
    } catch (error) {
      console.error("Could not save notebook pages:", error);
    }

    onPageCountChange?.(pages.length);
  }, [pages, notebookId, loadedNotebookId, onPageCountChange]);

  useEffect(() => {
    if (loadedNotebookId !== notebookId) return;
    try {
      localStorage.setItem(
        `goodnotes-page-templates-${notebookId}`,
        JSON.stringify(pageTemplates),
      );
    } catch (error) {
      console.error("Could not save page templates:", error);
    }
  }, [pageTemplates, notebookId, loadedNotebookId]);

  useEffect(() => {
    if (loadedNotebookId !== notebookId) return;
    strokesByPageRef.current = strokesByPage;

    // A pending write for a previous notebook must land before a new one is queued.
    if (pendingStrokesWriteRef.current && pendingStrokesWriteRef.current.key !== getStrokesStorageKey(notebookId)) {
      flushPendingStrokesWrite(pendingStrokesWriteRef, strokesWriteTimerRef);
    }
    pendingStrokesWriteRef.current = { key: getStrokesStorageKey(notebookId), value: strokesByPage };
    if (strokesWriteTimerRef.current) clearTimeout(strokesWriteTimerRef.current);
    strokesWriteTimerRef.current = setTimeout(
      () => flushPendingStrokesWrite(pendingStrokesWriteRef, strokesWriteTimerRef),
      STROKES_WRITE_DELAY_MS,
    );
  }, [strokesByPage, notebookId, loadedNotebookId]);

  useEffect(() => {
    if (loadedNotebookId !== notebookId) return;
    textByPageRef.current = textByPage;
    if (pendingTextWriteRef.current && pendingTextWriteRef.current.key !== getTextStorageKey(notebookId)) {
      flushPendingTextWrite(pendingTextWriteRef, textWriteTimerRef);
    }
    pendingTextWriteRef.current = { key: getTextStorageKey(notebookId), value: textByPage };
    if (textWriteTimerRef.current) clearTimeout(textWriteTimerRef.current);
    textWriteTimerRef.current = setTimeout(
      () => flushPendingTextWrite(pendingTextWriteRef, textWriteTimerRef),
      STROKES_WRITE_DELAY_MS,
    );
  }, [textByPage, notebookId, loadedNotebookId]);

  useEffect(() => {
    const pendingStrokes = pendingStrokesWriteRef;
    const strokesTimer = strokesWriteTimerRef;
    const pendingText = pendingTextWriteRef;
    const textTimer = textWriteTimerRef;
    const flushNow = () => {
      flushPendingStrokesWrite(pendingStrokes, strokesTimer);
      flushPendingTextWrite(pendingText, textTimer);
    };
    window.addEventListener("pagehide", flushNow);
    return () => {
      window.removeEventListener("pagehide", flushNow);
      flushNow();
      if (laserTrailTimerRef.current) clearTimeout(laserTrailTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (!isPdf || loadedNotebookId !== notebookId || !hasLoadedNotebook) return;
    localStorage.setItem(`goodnotes-pdf-bookmarks-${notebookId}`, JSON.stringify(pdfBookmarks));
  }, [pdfBookmarks, notebookId, loadedNotebookId, isPdf, hasLoadedNotebook]);

  useEffect(() => {
    try {
      localStorage.setItem(
        getSettingsStorageKey(),
        JSON.stringify(toolSettings),
      );
    } catch (error) {
      console.error("Could not save pen settings:", error);
    }
  }, [toolSettings]);

  useEffect(() => {
    localStorage.setItem("goodnotes-draw-and-hold", String(holdToSnapShape));
  }, [holdToSnapShape]);

  useEffect(() => {
    localStorage.setItem(
      "goodnotes-shape-highlight-fill",
      String(fillSnappedShapes),
    );
  }, [fillSnappedShapes]);

  useEffect(() => {
    localStorage.setItem("goodnotes-auto-cleanup", String(autoSmoothInk));
  }, [autoSmoothInk]);

  useEffect(() => {
    return () => {
      if (recognitionTimerRef.current)
        clearTimeout(recognitionTimerRef.current);
      recognitionTimerRef.current = null;
      if (autoCleanupTimerRef.current)
        clearTimeout(autoCleanupTimerRef.current);
      autoCleanupTimerRef.current = null;
      autoCleanupBatchRef.current = null;
      if (renderFrameRef.current !== null) {
        window.cancelAnimationFrame(renderFrameRef.current);
        renderFrameRef.current = null;
      }
      if (scrollFrameRef.current !== null) {
        window.cancelAnimationFrame(scrollFrameRef.current);
        scrollFrameRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    function handleKeyboardShortcuts(event: KeyboardEvent) {
      if (!event.ctrlKey && !event.metaKey) return;

      const target = event.target as HTMLElement | null;
      // In drawing/eraser mode the textarea is read-only but may retain focus.
      // Do not mistake that state for text editing, or Ctrl+Z never reaches ink history.
      const isEditableTextTarget = Boolean(
        target?.isContentEditable ||
        (target instanceof HTMLTextAreaElement &&
          !target.readOnly &&
          !target.disabled) ||
        (target instanceof HTMLInputElement &&
          !target.readOnly &&
          !target.disabled),
      );
      // event.key changes with the active input language (e.g. Arabic), while
      // event.code identifies the physical Z/Y keys consistently across layouts.
      const physicalKey = event.code;
      if ((event.ctrlKey || event.metaKey) && (physicalKey === "KeyS" || event.key.toLowerCase() === "s")) {
        event.preventDefault();
        event.stopPropagation();
        saveNotebookNowRef.current();
        return;
      }

      // Keyboard-written text keeps its native editing keys (including Ctrl+Z).
      if (isEditableTextTarget) return;

      const isUndoKey =
        physicalKey === "KeyZ" ||
        (!physicalKey && event.key.toLowerCase() === "z");
      const isRedoKey =
        physicalKey === "KeyY" ||
        (!physicalKey && event.key.toLowerCase() === "y");

      if (isUndoKey && !event.shiftKey) {
        if (isEditableTextTarget) return;
        event.preventDefault();
        event.stopPropagation();
        undo();
        return;
      }

      if (isRedoKey || (isUndoKey && event.shiftKey)) {
        if (isEditableTextTarget) return;
        event.preventDefault();
        event.stopPropagation();
        redo();
        return;
      }

      if (event.key === "+" || event.key === "=") {
        event.preventDefault();
        setZoom((current) => Math.min(200, (current ?? 150) + 10));
      }

      if (event.key === "-") {
        event.preventDefault();
        setZoom((current) => Math.max(30, (current ?? 150) - 10));
      }

      if (event.key === "0") {
        event.preventDefault();
        setZoom(null);
      }
    }

    // Capture phase prevents browser/Electron handlers from swallowing the shortcut.
    window.addEventListener("keydown", handleKeyboardShortcuts, true);

    return () => {
      window.removeEventListener("keydown", handleKeyboardShortcuts, true);
    };
  }, []);

  function scheduleDrawingRender(
    cursor: (Point & { pageIndex: number }) | null,
  ) {
    queuedCursorRef.current = cursor;
    if (renderFrameRef.current !== null) return;
    renderFrameRef.current = window.requestAnimationFrame(() => {
      renderFrameRef.current = null;
      setActiveStroke(activeStrokeRef.current);
      setCursorPosition(queuedCursorRef.current);
    });
  }

  function updateActiveSettings(patch: Partial<ToolSettings>) {
    setToolSettings((current) => ({
      ...current,
      [selectedInkTool]: {
        ...current[selectedInkTool],
        ...patch,
      },
    }));
  }

  function selectColor(color: string) {
    updateActiveSettings({ color });
  }

  function saveColorPreset() {
    if (activeSettings.colors.length >= 24) return;
    if (activeSettings.colors.includes(activeSettings.color)) return;
    updateActiveSettings({ colors: [...activeSettings.colors, activeSettings.color] });
  }

  function toggleFavoriteColor(color: string) {
    const favorites = activeSettings.favoriteColors ?? [];
    if (favorites.includes(color)) {
      updateActiveSettings({ favoriteColors: favorites.filter((item) => item !== color) });
      return;
    }
    if (favorites.length >= 4) return;
    updateActiveSettings({ favoriteColors: [...favorites, color] });
  }

  function openColorLibrary() {
    const rect = colorMenuButtonRef.current?.getBoundingClientRect();
    if (rect) {
      setColorMenuPosition({
        top: Math.max(12, Math.min(rect.bottom + 8, window.innerHeight - 430)),
        left: Math.max(12, Math.min(rect.left, window.innerWidth - 270)),
      });
    }
    setShowColorLibrary((current) => !current);
  }

  function updateThicknessPreset(index: number) {
    const updated = [...activeSettings.thicknessPresets];
    updated[index] = activeSettings.width;

    updateActiveSettings({
      thicknessPresets: updated,
    });
  }

  function resetActiveToolSettings() {
    setToolSettings((current) => ({
      ...current,
      [selectedInkTool]: {
        ...DEFAULT_SETTINGS[selectedInkTool],
        colors: [...DEFAULT_SETTINGS[selectedInkTool].colors],
        favoriteColors: [...DEFAULT_SETTINGS[selectedInkTool].favoriteColors],
        thicknessPresets: [...DEFAULT_SETTINGS[selectedInkTool].thicknessPresets],
      },
    }));
  }

  // Committed page arrays, strokes and text blocks are immutable. A history
  // snapshot only needs new outer arrays; edits copy the changed page array.
  function snapshotHistory(): HistorySnapshot {
    return {
      strokes: strokesByPageRef.current.slice(),
      text: textByPageRef.current.slice(),
    };
  }

  function recordHistory() {
    undoStackRef.current.push(snapshotHistory());
    if (undoStackRef.current.length > 100) undoStackRef.current.shift();
    redoStackRef.current = [];
  }

  function commitStrokes(nextDrawings: Stroke[][]) {
    recordHistory();
    strokesByPageRef.current = nextDrawings;
    setStrokesByPage(nextDrawings);
    markNotebookDirty();
    setHistoryVersion((version) => version + 1);
  }

  function commitText(nextText: TextBlock[][]) {
    recordHistory();
    textByPageRef.current = nextText;
    setTextByPage(nextText);
    markNotebookDirty();
    setHistoryVersion((version) => version + 1);
  }

  function openTextDraft(next: TextDraft | null) {
    textDraftRef.current = next;
    setTextDraft(next);
  }

  function changeTextDraft(block: TextBlock) {
    const current = textDraftRef.current;
    if (!current) return;
    openTextDraft({ ...current, block });
  }

  /** Ends the current keyboard editing session as one undo step. Empty blocks are removed. */
  function commitTextDraft() {
    const draft = textDraftRef.current;
    if (!draft) return;
    openTextDraft(null);
    const { pageIndex, block } = draft;
    const content = block.content.replace(/[\s\u200B]+$/u, "");
    const pages = textByPageRef.current;
    const pageBlocks = pages[pageIndex] ?? [];
    const previous = pageBlocks.find((item) => item.id === block.id);
    let nextPage: TextBlock[];
    if (content.trim() === "") {
      if (!previous) return;
      nextPage = pageBlocks.filter((item) => item.id !== block.id);
    } else {
      const saved: TextBlock = { ...block, content };
      if (previous) {
        if (previous.content === saved.content) return;
        nextPage = pageBlocks.map((item) => (item.id === saved.id ? saved : item));
      } else {
        nextPage = [...pageBlocks, saved];
      }
    }
    const updated = pages.slice();
    while (updated.length <= pageIndex) updated.push([]);
    updated[pageIndex] = nextPage;
    commitText(updated);
  }

  function createTextDraft(pageIndex: number, lineIndex: number, x: number) {
    const block: TextBlock = {
      id: `t-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
      lineIndex,
      x: clampPageX(x),
      content: "",
      color: activeSettings.color,
    };
    openTextDraft({ pageIndex, block, isNew: true });
  }

  function editTextBlock(pageIndex: number, block: TextBlock) {
    if (textDraftRef.current) commitTextDraft();
    openTextDraft({ pageIndex, block: { ...block }, isNew: false });
  }

  function toggleTextMode() {
    if (textMode) {
      commitTextDraft();
      setTextMode(false);
      return;
    }
    if (activePointerIdRef.current !== null) return;
    commitTextDraft();
    cancelAutoCleanupBatch();
    setSelectedInkTool((current) => (current === "laser" ? "fountain" : current));
    setShowAdvancedSettings(false);
    setCursorPosition(null);
    setTextMode(true);
  }

  function undo() {
    if (activePointerIdRef.current !== null || textDraftRef.current) return;
    cancelAutoCleanupBatch();
    if (undoStackRef.current.length === 0) return;
    redoStackRef.current.push(snapshotHistory());
    const previous = undoStackRef.current.pop()!;
    strokesByPageRef.current = previous.strokes;
    setStrokesByPage(previous.strokes);
    textByPageRef.current = previous.text;
    setTextByPage(previous.text);
    markNotebookDirty();
    setHistoryVersion((version) => version + 1);
  }

  function redo() {
    if (activePointerIdRef.current !== null || textDraftRef.current) return;
    cancelAutoCleanupBatch();
    if (redoStackRef.current.length === 0) return;
    undoStackRef.current.push(snapshotHistory());
    const next = redoStackRef.current.pop()!;
    strokesByPageRef.current = next.strokes;
    setStrokesByPage(next.strokes);
    textByPageRef.current = next.text;
    setTextByPage(next.text);
    markNotebookDirty();
    setHistoryVersion((version) => version + 1);
  }


  function splitStrokeAtEraser(
    stroke: Stroke,
    eraserPoint: Point,
    radius: number,
  ): { fragments: Stroke[]; erased: boolean } {
    const points = stroke.points;
    if (points.length === 0) return { fragments: [stroke], erased: false };

    // Include half the ink width so the eraser removes the visible stroke edge,
    // not only its centerline.
    const effectiveRadius = radius + Math.max(0.5, stroke.width * 0.5);
    const isOutside = (point: Point) =>
      Math.hypot(point.x - eraserPoint.x, point.y - eraserPoint.y) > effectiveRadius;

    if (points.length === 1) {
      return isOutside(points[0])
        ? { fragments: [stroke], erased: false }
        : { fragments: [], erased: true };
    }

    const fragments: Stroke[] = [];
    let current: Point[] = [];
    let erased = false;
    const flush = () => {
      if (current.length >= 2) {
        fragments.push({
          ...stroke,
          points: current,
          // A cut shape is now ordinary ink; retaining shape metadata would
          // incorrectly close/fill each surviving fragment again.
          shapeKind: undefined,
          fillShape: false,
          straightLine: false,
        });
      }
      current = [];
    };

    // Subdivide long segments before testing them. This prevents fast Wacom
    // movements from leaving unerased gaps between pointer samples.
    for (let index = 1; index < points.length; index += 1) {
      const a = points[index - 1];
      const b = points[index];
      const length = Math.hypot(b.x - a.x, b.y - a.y);
      const step = Math.max(1.5, Math.min(4, effectiveRadius * 0.3));
      const samples = Math.max(1, Math.ceil(length / step));

      for (let sample = index === 1 ? 0 : 1; sample <= samples; sample += 1) {
        const t = sample / samples;
        const candidate: Point = {
          x: a.x + (b.x - a.x) * t,
          y: a.y + (b.y - a.y) * t,
          pressure:
            a.pressure !== undefined && b.pressure !== undefined
              ? a.pressure + (b.pressure - a.pressure) * t
              : (b.pressure ?? a.pressure),
        };

        if (isOutside(candidate)) {
          if (current.length === 0) current.push(candidate);
          else {
            const previous = current[current.length - 1];
            if (Math.hypot(candidate.x - previous.x, candidate.y - previous.y) > 0.01)
              current.push(candidate);
          }
        } else {
          erased = true;
          flush();
        }
      }
    }
    flush();

    if (!erased) return { fragments: [stroke], erased: false };
    return {
      fragments: fragments.filter((fragment) => fragment.points.length >= 2),
      erased: true,
    };
  }

  function eraseAtPoint(pageIndex: number, point: Point) {
    const current = strokesByPageRef.current;
    const pageStrokes = current[pageIndex] ?? [];
    const radius = eraserDiameter / 2;
    let changed = false;
    const remaining: Stroke[] = [];

    for (const stroke of pageStrokes) {
      const result = splitStrokeAtEraser(stroke, point, radius);
      if (result.erased) changed = true;
      remaining.push(...result.fragments);
    }

    if (!changed) return;

    // One undo snapshot per complete eraser gesture, even though many pointer
    // samples may update the page while the stylus is moving.
    if (!eraserGestureRecordedRef.current) {
      recordHistory();
      eraserGestureRecordedRef.current = true;
    }

    const updated = [...current];
    updated[pageIndex] = remaining;
    strokesByPageRef.current = updated;
    setStrokesByPage(updated);
    markNotebookDirty();
    setHistoryVersion((version) => version + 1);
  }

  async function exportSelectedPages() {
    const from = Number(exportFrom);
    const to = Number(exportTo);
    if (!Number.isInteger(from) || !Number.isInteger(to) || from < 1 || to < 1 || from > pages.length || to > pages.length) {
      setExportError(`${tx("Enter page numbers between")} 1 ${tx("and")} ${pages.length}.`);
      return;
    }
    if (from > to) {
      setExportError(tx("The first page cannot be greater than the last page."));
      return;
    }
    if (isPdf && !pdfDocument) {
      setExportError(tx("The PDF is still loading. Please try again when it has finished."));
      return;
    }

    setIsPreparingExport(true);
    setExportError(null);
    try {
      // Ensure every selected PDF canvas has actually been rendered before printing.
      if (isPdf && pdfDocument) {
        for (let pageIndex = from - 1; pageIndex < to; pageIndex += 1) {
          const canvas = pdfCanvasRefs.current.get(pageIndex);
          if (!canvas) throw new Error(`Page ${pageIndex + 1} is not ready yet.`);
          if (pdfRenderedPagesRef.current.has(pageIndex)) continue;
          const activeTask = pdfRenderTasksRef.current.get(pageIndex);
          if (activeTask) {
            await activeTask.promise;
            if (pdfRenderedPagesRef.current.has(pageIndex)) continue;
          }
          const page = await pdfDocument.getPage(pageIndex + 1);
          const base = page.getViewport({ scale: 1 });
          const scale = Math.min(2, Math.max(1, 1588 / base.width));
          const viewport = page.getViewport({ scale });
          const context = canvas.getContext("2d", { alpha: false });
          if (!context) throw new Error(`Could not prepare page ${pageIndex + 1}.`);
          canvas.width = Math.floor(viewport.width);
          canvas.height = Math.floor(viewport.height);
          await page.render({ canvasContext: context, viewport }).promise;
          pdfRenderedPagesRef.current.add(pageIndex);
        }
      }
      if (!window.goodnotes?.exportPagesToPdf) {
        throw new Error(tx("Direct PDF export is available in the Goodnotes desktop app."));
      }
      setExportDialogOpen(false);
      setPrintPageRange({ from, to });
      // Let React apply the selected page range and print-only layout before Electron captures it.
      await new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
      const result = await window.goodnotes.exportPagesToPdf();
      if (result?.canceled) {
        setPrintPageRange(null);
        return;
      }
      if (!result?.success) {
        throw new Error(result?.error || tx("The PDF could not be exported."));
      }
      setPrintPageRange(null);
    } catch (error) {
      console.error("Could not prepare PDF export:", error);
      setPrintPageRange(null);
      setExportError(tx("Could not prepare the selected pages."));
      setExportDialogOpen(true);
    } finally {
      setIsPreparingExport(false);
    }
  }

  function addPage() {
    setPages((currentPages) => [...currentPages, ""]);
    setPageTemplates((currentTemplates) => {
      const lastTemplate = currentTemplates[currentTemplates.length - 1];
      const inheritedTemplate =
        lastTemplate && lastTemplate !== "blank"
          ? lastTemplate
          : [...currentTemplates].reverse().find((template) => template !== "blank") ??
            lastTemplate ??
            "blank";
      return [...currentTemplates, inheritedTemplate];
    });
    const updated = [...strokesByPageRef.current, []];
    strokesByPageRef.current = updated;
    setStrokesByPage(updated);
    const updatedText = [...textByPageRef.current, []];
    textByPageRef.current = updatedText;
    setTextByPage(updatedText);
    markNotebookDirty();
  }

  function cancelAutoCleanupBatch() {
    if (autoCleanupTimerRef.current) clearTimeout(autoCleanupTimerRef.current);
    autoCleanupTimerRef.current = null;
    autoCleanupBatchRef.current = null;
  }

  function flushAutoCleanupBatch() {
    if (activePointerIdRef.current !== null) {
      autoCleanupTimerRef.current = setTimeout(flushAutoCleanupBatch, 250);
      return;
    }

    const batch = autoCleanupBatchRef.current;
    autoCleanupBatchRef.current = null;
    autoCleanupTimerRef.current = null;
    if (!batch || !autoSmoothInk || batch.strokeIndices.length === 0) return;

    const current = strokesByPageRef.current;
    const page = current[batch.pageIndex];
    if (!page) return;

    // Only the affected page needs a new array. All other pages and all
    // unchanged strokes remain shared with the previous history snapshot.
    const updated = [...current];
    updated[batch.pageIndex] = page.slice();
    let changed = false;
    for (const strokeIndex of batch.strokeIndices) {
      const stroke = updated[batch.pageIndex]?.[strokeIndex];
      if (!stroke) continue;
      const cleaned = smoothInkStroke(stroke);
      if (cleaned !== stroke) {
        updated[batch.pageIndex][strokeIndex] = cleaned;
        changed = true;
      }
    }

    // Auto-clean is a silent refinement of the just-drawn ink, not a separate
    // user action. Do not add it to the undo stack: Ctrl+Z should undo the
    // drawing itself rather than toggling between cleaned and uncleaned ink.
    if (changed) {
      strokesByPageRef.current = updated;
      setStrokesByPage(updated);
      markNotebookDirty();
      setHistoryVersion((version) => version + 1);
    }
  }

  function scheduleAutoCleanup(pageIndex: number, strokeIndex: number) {
    if (!autoSmoothInk) return;
    const now = Date.now();
    const batch = autoCleanupBatchRef.current;
    if (
      batch &&
      batch.pageIndex === pageIndex &&
      now - batch.lastStrokeAt <= 900
    ) {
      batch.strokeIndices.push(strokeIndex);
      batch.lastStrokeAt = now;
    } else {
      autoCleanupBatchRef.current = {
        pageIndex,
        strokeIndices: [strokeIndex],
        lastStrokeAt: now,
      };
    }

    if (autoCleanupTimerRef.current) clearTimeout(autoCleanupTimerRef.current);
    autoCleanupTimerRef.current = setTimeout(flushAutoCleanupBatch, 700);
  }

  function clearRecognitionTimer() {
    if (recognitionTimerRef.current) clearTimeout(recognitionTimerRef.current);
    recognitionTimerRef.current = null;
  }

  function armRecognitionTimer() {
    clearRecognitionTimer();
    if (!holdToSnapShape || interactionMode !== "draw" || !activeStrokeRef.current) return;
    recognitionTimerRef.current = setTimeout(() => {
      const currentStroke = activeStrokeRef.current;
      if (!currentStroke || activePointerIdRef.current === null || !holdToSnapShape)
        return;
      if (Date.now() - lastMovementAtRef.current < SHAPE_RECOGNITION_IDLE_MS)
        return;

      const recognized = recognizeHeldShape(currentStroke.points);
      if (!recognized) return;

      const originPoint = currentStroke.points[
        currentStroke.points.length - 1
      ] ??
        lastRecognitionAnchorRef.current ?? { x: 0, y: 0, pressure: 0.5 };
      pendingShapeRef.current = recognized;
      // Curved arrows contain a variable-length shaft and a distinct tip.
      // Keep their detected geometry intact rather than applying the legacy
      // straight-arrow drag transform (which assumes the tip is point[1]).
      shapeAdjustmentRef.current =
        recognized.kind === "arrow" && recognized.points.length > 5
          ? null
          : createEditableShape(recognized, originPoint);
      const snappedStroke: Stroke = {
        ...currentStroke,
        points: recognized.points,
        shapeKind: recognized.kind,
        fillShape:
          fillSnappedShapes && canReceiveShapeHighlight(recognized.kind),
        straightLine: recognized.kind === "line",
        simulatePressure: false,
      };
      activeStrokeRef.current = snappedStroke;
      setActiveStroke(snappedStroke);
      recognitionTimerRef.current = null;
    }, SHAPE_RECOGNITION_TIMER_MS);
  }

  function updateSnappedShape(pointerPoint: Point, element: SVGSVGElement) {
    const adjustment = shapeAdjustmentRef.current;
    if (!adjustment || !activeStrokeRef.current) return;
    if (
      screenPointDistance(adjustment.lastPointerPoint, pointerPoint, element) <
      1.5
    )
      return;
    adjustment.lastPointerPoint = { ...pointerPoint };

    let updatedPoints: Point[];
    if (adjustment.kind === "line" || adjustment.kind === "arrow") {
      const start = adjustment.points[0];
      const dx = pointerPoint.x - start.x;
      const dy = pointerPoint.y - start.y;
      const length = Math.hypot(dx, dy);
      let angle = Math.atan2(dy, dx);
      const snapAngle = Math.round(angle / (Math.PI / 4)) * (Math.PI / 4);
      const angleDifference = Math.atan2(
        Math.sin(angle - snapAngle),
        Math.cos(angle - snapAngle),
      );
      if (Math.abs(angleDifference) <= (3 * Math.PI) / 180) angle = snapAngle;
      const end = {
        x: start.x + Math.cos(angle) * length,
        y: start.y + Math.sin(angle) * length,
        pressure: 0.5,
      };
      if (adjustment.kind === "arrow") {
        const original = adjustment.points;
        const oldTip = original[1];
        const oldTail = original[0];
        const oldLength = Math.max(1, pointDistance(oldTail, oldTip));
        const scale = length / oldLength;
        const oldAngle = Math.atan2(oldTip.y - oldTail.y, oldTip.x - oldTail.x);
        const newAngle = Math.atan2(end.y - start.y, end.x - start.x);
        updatedPoints = original.map((point) => {
          const px = point.x - oldTail.x;
          const py = point.y - oldTail.y;
          const rotatedX =
            px * Math.cos(newAngle - oldAngle) -
            py * Math.sin(newAngle - oldAngle);
          const rotatedY =
            px * Math.sin(newAngle - oldAngle) +
            py * Math.cos(newAngle - oldAngle);
          return {
            x: start.x + rotatedX * scale,
            y: start.y + rotatedY * scale,
            pressure: 0.5,
          };
        });
      } else {
        updatedPoints = [start, end];
      }
    } else {
      const currentX = pointerPoint.x - adjustment.center.x;
      const currentY = pointerPoint.y - adjustment.center.y;
      const currentRadius = Math.max(1, Math.hypot(currentX, currentY));
      const scale = Math.max(
        0.15,
        Math.min(5, currentRadius / adjustment.initialRadius),
      );
      const currentAngle = Math.atan2(currentY, currentX);
      const rotation = currentAngle - adjustment.initialAngle;
      updatedPoints = adjustment.points.map((point) => {
        const dx = (point.x - adjustment.center.x) * scale;
        const dy = (point.y - adjustment.center.y) * scale;
        return {
          x:
            adjustment.center.x +
            dx * Math.cos(rotation) -
            dy * Math.sin(rotation),
          y:
            adjustment.center.y +
            dx * Math.sin(rotation) +
            dy * Math.cos(rotation),
          pressure: 0.5,
        };
      });
    }

    const updatedShape = { kind: adjustment.kind, points: updatedPoints };
    pendingShapeRef.current = updatedShape;
    const updatedStroke: Stroke = {
      ...activeStrokeRef.current,
      points: updatedPoints,
      shapeKind: adjustment.kind,
      straightLine: adjustment.kind === "line",
      simulatePressure: false,
    };
    activeStrokeRef.current = updatedStroke;
    scheduleDrawingRender({
      ...pointerPoint,
      pageIndex: drawingPageIndexRef.current,
    });
  }

  function startDrawing(event: ReactPointerEvent<SVGSVGElement>) {
    // Ignore secondary contacts (e.g. a second finger) so they cannot corrupt
    // an in-progress stylus stroke. This remains device/vendor independent.
    if (event.button !== 0 || !event.isPrimary) return;

    event.preventDefault();
    if (interactionMode === "draw" && selectedInkTool === "laser") {
      // Keep all marks from the current explanation visible while the user
      // continues writing. The inactivity countdown starts again on pointer-up.
      if (laserTrailTimerRef.current) {
        clearTimeout(laserTrailTimerRef.current);
        laserTrailTimerRef.current = null;
      }
      setLaserTrailFading(false);
    }
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      // Pointer capture is not available in a few embedded WebView builds;
      // the normal pointer event stream can still be used as a fallback.
    }

    activePointerIdRef.current = event.pointerId;
    activePointerTypeRef.current = event.pointerType || "mouse";

    const pageIndex = Number(event.currentTarget.dataset.pageIndex ?? 0);
    drawingPageIndexRef.current = pageIndex;
    const firstPoint = getPointFromPointerEvent(
      event.nativeEvent,
      event.currentTarget,
    );
    lastMovementAtRef.current = Date.now();
    lastRecognitionAnchorRef.current = firstPoint;
    pendingShapeRef.current = null;
    shapeAdjustmentRef.current = null;
    clearRecognitionTimer();
    setCursorPosition({ ...firstPoint, pageIndex });

    if (interactionMode === "erase") {
      cancelAutoCleanupBatch();
      eraserGestureRecordedRef.current = false;
      eraseAtPoint(pageIndex, firstPoint);
      return;
    }
    if (interactionMode !== "draw") return;

    const settings = toolSettings[selectedInkTool];
    const isPressureDevice = event.pointerType === "pen";
    const newStroke: Stroke = {
      points: [firstPoint],
      color: settings.color,
      width: settings.width,
      tool: selectedInkTool,
      opacity:
        selectedInkTool === "highlighter"
          ? Math.min(settings.opacity / 100, 0.65)
          : settings.opacity / 100,
      lineStyle: settings.lineStyle,
      straightLine: selectedInkTool === "highlighter" && settings.straightLine,
      // Pen devices use their pressure channel; mouse/touch use a stable
      // simulated pressure profile inside perfect-freehand.
      simulatePressure: !isPressureDevice,
    };

    activeStrokeRef.current = newStroke;
    setActiveStroke(newStroke);
    // Start the 500ms hold clock immediately. Small tablet jitter will not
    // restart it; only movement beyond the 5 CSS-pixel deadzone will.
    if (holdToSnapShape && selectedInkTool !== "laser") armRecognitionTimer();
  }

  function continueDrawing(event: ReactPointerEvent<SVGSVGElement>) {
    if (
      activePointerIdRef.current !== null &&
      event.pointerId !== activePointerIdRef.current
    )
      return;

    const pageIndex = Number(event.currentTarget.dataset.pageIndex ?? 0);
    const points = getPointerSamples(event);
    const latestPoint =
      points[points.length - 1] ??
      getPointFromPointerEvent(event.nativeEvent, event.currentTarget);
    scheduleDrawingRender({ ...latestPoint, pageIndex });

    if (interactionMode === "erase" && event.buttons !== 0) {
      event.preventDefault();
      for (const point of points) eraseAtPoint(pageIndex, point);
      return;
    }

    if (!activeStrokeRef.current || interactionMode !== "draw") return;
    event.preventDefault();

    // Once a shape has snapped, subsequent movement is never appended to its
    // geometry as raw ink. Editable shapes update from their handle; complex
    // curved arrows keep their detected shaft and head unchanged.
    if (pendingShapeRef.current) {
      event.preventDefault();
      if (shapeAdjustmentRef.current) {
        updateSnappedShape(latestPoint, event.currentTarget);
      }
      return;
    }

    const nextPoints = activeStrokeRef.current.points;
    const stabilization = toolSettings[selectedInkTool].stabilization / 100;
    const smoothingFactor = Math.max(0.22, 1 - stabilization * 0.72);
    let previousPoint = nextPoints[nextPoints.length - 1];
    let pointsAdded = false;

    // This array belongs only to the in-progress stroke. Append samples in place
    // to avoid copying the entire handwriting history on every pointer event.
    for (const rawPoint of points) {
      const distance = pointDistance(previousPoint, rawPoint);
      if (distance <= 0.035) continue;
      const smoothedPoint: Point = {
        x: previousPoint.x + (rawPoint.x - previousPoint.x) * smoothingFactor,
        y: previousPoint.y + (rawPoint.y - previousPoint.y) * smoothingFactor,
        pressure: rawPoint.pressure ?? 0.5,
      };
      if (pointDistance(smoothedPoint, previousPoint) > 0.035) {
        nextPoints.push(smoothedPoint);
        previousPoint = smoothedPoint;
        pointsAdded = true;
      }
    }

    if (pointsAdded) {
      const updatedStroke: Stroke = {
        ...activeStrokeRef.current,
        points: nextPoints,
      };
      activeStrokeRef.current = updatedStroke;
      // Paint at most once per display frame instead of forcing a full React
      // render for every high-frequency Wacom pointer sample.
      scheduleDrawingRender({ ...latestPoint, pageIndex });
    }

    // The hold detector has its own screen-space anchor. This is deliberately
    // separate from stroke sampling so fine handwriting detail is preserved.
    const anchor = lastRecognitionAnchorRef.current;
    if (
      anchor &&
      points.some(
        (point) =>
          screenPointDistance(anchor, point, event.currentTarget) >
          SHAPE_HOLD_DEADZONE_PX,
      )
    ) {
      lastMovementAtRef.current = Date.now();
      lastRecognitionAnchorRef.current = { ...latestPoint };
      if (holdToSnapShape && selectedInkTool !== "laser") armRecognitionTimer();
    }
  }

  function finishDrawing(
    event: ReactPointerEvent<SVGSVGElement>,
    cancelled = false,
  ) {
    if (
      activePointerIdRef.current !== null &&
      event.pointerId !== activePointerIdRef.current
    )
      return;

    if (!cancelled && pendingShapeRef.current && shapeAdjustmentRef.current) {
      const finalAdjustmentPoint = getPointFromPointerEvent(
        event.nativeEvent,
        event.currentTarget,
      );
      updateSnappedShape(finalAdjustmentPoint, event.currentTarget);
    }

    const completedStroke = activeStrokeRef.current;
    if (
      completedStroke &&
      !cancelled &&
      interactionMode === "draw" &&
      !pendingShapeRef.current
    ) {
      // Pointer-up can contain the final tablet sample even when no final
      // pointer-move was dispatched. Preserve it for freehand strokes only;
      // appending it to a closed snapped shape would create a stray tail.
      const finalPoint = getPointFromPointerEvent(
        event.nativeEvent,
        event.currentTarget,
      );
      const existingLast =
        completedStroke.points[completedStroke.points.length - 1];
      if (existingLast && pointDistance(existingLast, finalPoint) > 0.15) {
        const withEndpoint = {
          ...completedStroke,
          points: [...completedStroke.points, finalPoint],
        };
        activeStrokeRef.current = withEndpoint;
      }
    }

    clearRecognitionTimer();

    const strokeToCommit = activeStrokeRef.current;
    if (strokeToCommit?.tool === "laser") {
      // Laser marks are presentation-only: show briefly, then fade without
      // adding anything to notebook history or local drawing storage.
      if (!cancelled) {
        setLaserTrails((current) => [
          ...current,
          { ...strokeToCommit, pageIndex: drawingPageIndexRef.current },
        ]);
      }
      // OneNote-style temporary ink: retain every stroke made during the
      // explanation, then fade the complete group only after a longer pause.
      if (laserTrailTimerRef.current) clearTimeout(laserTrailTimerRef.current);
      if (laserTrails.length > 0 || !cancelled) {
        laserTrailTimerRef.current = setTimeout(() => {
          setLaserTrailFading(true);
          laserTrailTimerRef.current = setTimeout(() => {
            setLaserTrails([]);
            setLaserTrailFading(false);
            laserTrailTimerRef.current = null;
          }, 450);
        }, 3000);
      }
    } else if (strokeToCommit) {
      const heldAtEnd =
        Date.now() - lastMovementAtRef.current >= SHAPE_RECOGNITION_IDLE_MS;
      // A cancelled pointer gesture is saved as freehand ink; never snap it.
      const recognized =
        !cancelled && holdToSnapShape
          ? (pendingShapeRef.current ??
            (heldAtEnd ? recognizeHeldShape(strokeToCommit.points) : null))
          : null;
      const finalStroke: Stroke = recognized
        ? {
            ...strokeToCommit,
            points: recognized.points,
            shapeKind: recognized.kind,
            fillShape:
              fillSnappedShapes && canReceiveShapeHighlight(recognized.kind),
            straightLine: recognized.kind === "line",
          }
        : strokeToCommit;

      // Appending one stroke must not clone every previous point in the
      // notebook. Copy the page list and only the page receiving this stroke.
      const updatedDrawings = [...strokesByPageRef.current];
      while (updatedDrawings.length < pages.length) updatedDrawings.push([]);
      const pageIndex = drawingPageIndexRef.current;
      const updatedPage = (updatedDrawings[pageIndex] ?? []).slice();
      const strokeIndex = updatedPage.length;
      updatedPage.push(finalStroke);
      updatedDrawings[pageIndex] = updatedPage;
      commitStrokes(updatedDrawings);
      if (!cancelled && !finalStroke.shapeKind) scheduleAutoCleanup(pageIndex, strokeIndex);
    }

    activeStrokeRef.current = null;
    activePointerIdRef.current = null;
    pendingShapeRef.current = null;
    shapeAdjustmentRef.current = null;
    lastRecognitionAnchorRef.current = null;
    setActiveStroke(null);
    setCursorPosition(null);
    eraserGestureRecordedRef.current = false;

    try {
      if (event.currentTarget.hasPointerCapture(event.pointerId)) {
        event.currentTarget.releasePointerCapture(event.pointerId);
      }
    } catch {
      // Capture may already have been released by the browser/driver.
    }
  }

  function zoomIn() {
    setZoom((current) => Math.min(200, (current ?? 150) + 10));
  }

  function zoomOut() {
    setZoom((current) => Math.max(30, (current ?? 150) - 10));
  }

  function resetZoom() {
    setZoom(null);
  }

  void historyVersion;

  const paperStyle = {
    "--page-zoom": currentZoom / 100,
  } as CSSProperties;



  return (
    <div className={`editor-shell ${isArabic ? "editor-shell-rtl" : ""}`} dir={isArabic ? "rtl" : "ltr"}>
      <header className="editor-header">
        <button
          className="editor-back-button"
          onClick={onBack}
          title={tx("Back to library")}
        >
          <ArrowLeft size={19} />
          <span>{tx("Library")}</span>
        </button>

        <div className="editor-notebook-title">
          <FileText size={18} />
          <h1>{title}</h1>
        </div>

        <div className="editor-export-action">
          <button type="button" className="editor-tool-button" onClick={() => {
            setExportFrom(String(currentPage));
            setExportTo(String(currentPage));
            setExportError(null);
            setExportDialogOpen(true);
          }} title={tx("Export selected pages as PDF")}>
            <Download size={17} /><span>{tx("Export")}</span>
          </button>
        </div>

        <button
          type="button"
          className={`editor-save-button ${!isDirty && !isSaving ? "is-saved" : ""}`}
          onClick={() => void saveNotebookNow()}
          disabled={!isDirty || isSaving}
          title={tx("Save to database (Ctrl + S)")}
        >
          {isSaving ? <><span className="save-button-spinner" /> {tx("Saving")}</> : !isDirty ? <><CheckCircle2 size={16} /> {tx("Saved")}</> : <><span className="save-dirty-dot" aria-hidden="true" /><Save size={16} /> {tx("Save")}</>}
        </button>

      </header>

      <div className="editor-tools-bar">
        {isPdf && (
          <div className="pdf-reader-tools">
            <button type="button" className={`editor-tool-button bookmark-add-button ${pdfBookmarks.some((bookmark) => bookmark.page === currentPage) ? "is-selected" : ""}`} onClick={toggleCurrentBookmark} title={tx("Add or remove bookmark on this page")} aria-label={tx("Add or remove bookmark on this page")}>
              <Bookmark size={18} fill={pdfBookmarks.some((bookmark) => bookmark.page === currentPage) ? "currentColor" : "none"} />
            </button>
            <button type="button" className={`editor-tool-button bookmark-drawer-button ${showPdfBookmarksPanel ? "is-selected" : ""}`} onClick={() => setShowPdfBookmarksPanel(true)} title={tx("View bookmarks")} aria-label={tx("View bookmarks")}>
              <Menu size={20} />
              {pdfBookmarks.length > 0 && <span className="bookmark-count">{pdfBookmarks.length}</span>}
            </button>
          </div>
        )}
        <div className="editor-tool-modes">
          <button
            className={`editor-tool-button ${interactionMode === "draw" && !textMode ? "is-selected" : ""}`}
            onClick={() => {
              commitTextDraft();
              setTextMode(false);
              setInteractionMode("draw");
            }}
            title={tx("Freehand drawing")}
          >
            <Pencil size={17} />
            <span>{tx("Draw")}</span>
          </button>
          <button
            className={`editor-tool-button ${interactionMode === "erase" && !textMode ? "is-selected" : ""}`}
            onClick={() => {
              commitTextDraft();
              setTextMode(false);
              setInteractionMode("erase");
              setShowAdvancedSettings(false);
            }}
            title={tx("Erase complete strokes by touching them")}
          >
            <Eraser size={17} />
            <span>{tx("Eraser")}</span>
          </button>
          <button
            className={`editor-tool-button ${textMode ? "is-selected" : ""}`}
            onClick={toggleTextMode}
            title={tx("Type on the page lines")}
            aria-pressed={textMode}
          >
            <Type size={17} />
            <span>{tx("Text")}</span>
          </button>
          <span className="editor-history-divider" />
          <button
            className="editor-tool-button"
            onClick={undo}
            disabled={undoStackRef.current.length === 0}
            title={tx("Undo (Ctrl + Z)")}
          >
            <Undo2 size={17} />
            <span>{tx("Undo")}</span>
          </button>
          <button
            className="editor-tool-button"
            onClick={redo}
            disabled={redoStackRef.current.length === 0}
            title={tx("Redo (Ctrl + Y)")}
          >
            <Redo2 size={17} />
            <span>{tx("Redo")}</span>
          </button>
        </div>

        {interactionMode === "erase" && (
          <div className="eraser-size-control" title={tx("Adjust eraser diameter")}>
            <Eraser size={17} />
            <label htmlFor="eraser-diameter">{tx("Size")}</label>
            <input
              id="eraser-diameter"
              type="range"
              min="8"
              max="72"
              step="2"
              value={eraserDiameter}
              onChange={(event) => setEraserDiameter(Number(event.target.value))}
              aria-label={tx("Eraser diameter")}
            />
            <output>{eraserDiameter}px</output>
          </div>
        )}

        {interactionMode === "draw" && (
          <>
            <div className="pen-library-divider" />

            <div className="pen-library">
              {TOOL_INFO.map((tool) => {
                const Icon = tool.icon;

                return (
                  <button
                    key={tool.id}
                    className={`pen-preset ${
                      selectedInkTool === tool.id ? "is-active" : ""
                    }`}
                    onClick={() => {
                      commitTextDraft();
                      setTextMode(false);
                      setSelectedInkTool(tool.id);
                      setShowAdvancedSettings(false);
                    }}
                    title={tx(tool.description)}
                  >
                    <span className="pen-preset-icon">
                      <Icon size={20} strokeWidth={1.8} />
                    </span>
                    <span className="pen-preset-name">{tx(tool.shortName)}</span>
                  </button>
                );
              })}
            </div>

            <div className="toolbar-favorite-colors">
              <div className="pen-color-toolbar">
                <div className="pen-favorite-palette" aria-label={tx("Favorite pen colors")}>
                  {(activeSettings.favoriteColors ?? []).slice(0, 4).map((color) => (
                    <div className="pen-color-item favorite-toolbar-item" key={color}>
                      <button
                        className={`pen-color-swatch ${activeSettings.color === color ? "is-selected" : ""}`}
                        style={{ "--swatch-color": color } as CSSProperties}
                        onClick={() => selectColor(color)}
                        title={tx("Use color")}
                        aria-label={tx("Use favorite color")}
                      />
                    </div>
                  ))}
                </div>
                <button
                  ref={colorMenuButtonRef}
                  type="button"
                  className={`color-menu-toggle ${showColorLibrary ? "is-open" : ""}`}
                  onClick={openColorLibrary}
                  aria-label={tx("Open color library and manage favorites")}
                  aria-expanded={showColorLibrary}
                  title={tx("Color library and favorites")}
                >
                  <ChevronDown size={15} />
                </button>
                {showColorLibrary && (
                  <div className="color-library-popover" style={{ top: colorMenuPosition.top, left: colorMenuPosition.left }}>
                    <div className="color-library-heading">
                      <strong>{tx("Color library")}</strong>
                      <span>{tx("Choose a color or star up to four favorites")}</span>
                    </div>
                    <div className="color-library-section">
                      <div className="color-library-section-heading">
                        <strong>{tx("All colors")}</strong>
                        <span>{activeSettings.colors.length} {tx("saved")}</span>
                      </div>
                      <div className="color-library-grid">
                        {activeSettings.colors.map((color) => {
                          const isFavorite = (activeSettings.favoriteColors ?? []).includes(color);
                          return (
                            <div className={`color-library-item ${isFavorite ? "favorite-library-item" : ""}`} key={color}>
                              <button
                                className={`pen-color-swatch color-library-swatch ${activeSettings.color === color ? "is-selected" : ""}`}
                                style={{ "--swatch-color": color } as CSSProperties}
                                onClick={() => { selectColor(color); setShowColorLibrary(false); }}
                                title={`Select ${color}`}
                                aria-label={`Select color ${color}`}
                              />
                              <button
                                type="button"
                                className="favorite-color-button"
                                onClick={() => toggleFavoriteColor(color)}
                                disabled={!isFavorite && (activeSettings.favoriteColors ?? []).length >= 4}
                                title={tx(isFavorite ? "Remove from favorites" : "Add to favorites")}
                                aria-label={tx(isFavorite ? "Remove from favorites" : "Add to favorites")}
                              >
                                <Star size={10} fill={isFavorite ? "currentColor" : "none"} />
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                    <div className="custom-color-row">
                      <span>{tx("Custom color")}</span>
                      <label className="custom-color-button" title={tx("Choose a custom color")}>
                        <input type="color" value={activeSettings.color} onChange={(event) => selectColor(event.target.value)} />
                        <Plus size={15} />
                      </label>
                      <button
                        className="save-color-button"
                        onClick={saveColorPreset}
                        disabled={activeSettings.colors.length >= 24 || activeSettings.colors.includes(activeSettings.color)}
                        title={tx("Save current color to the library")}
                      >
                        <Check size={13} /> {tx("Save color")}
                      </button>
                    </div>
                    <div className="color-library-footer">
                      <span>{(activeSettings.favoriteColors ?? []).length}{tx("/4 favorites selected")}</span>
                      <button type="button" className="color-library-close" onClick={() => setShowColorLibrary(false)} aria-label={tx("Close color library")}><X size={14} /></button>
                    </div>
                  </div>
                )}
              </div>
            </div>

            <button
              className={`pen-settings-toggle ${
                showAdvancedSettings ? "is-active" : ""
              }`}
              onClick={() => setShowAdvancedSettings((current) => !current)}
              title={tx("Pen settings")} aria-label={tx("Open pen settings")}
            >
              <Settings2 size={18} />
            </button>
          </>
        )}
      </div>

      {interactionMode === "draw" && (
        <div className="pen-settings-panel">
          <div className="pen-settings-topline">
            <div className="active-pen-name">
              <span className="active-pen-icon">
                <ActiveToolIcon size={19} />
              </span>
              <div>
                <strong>{activeTool.name}</strong>
                <span>{activeTool.description}</span>
              </div>
            </div>

            <button
              className="reset-tool-button"
              onClick={resetActiveToolSettings}
              title={tx("Restore this tool's default settings")}
            >
              <RotateCcw size={13} />
              {tx("Reset tool")}
            </button>
          </div>

          <div className="pen-settings-main">
            <section className="pen-settings-section thickness-section">
              <div className="pen-settings-heading">
                <span>
                  <SlidersHorizontal size={13} />
                  {tx("THICKNESS")}
                </span>
                <strong>{activeSettings.width.toFixed(1)} px</strong>
              </div>

              <div className="thickness-presets">
                {activeSettings.thicknessPresets.map((thickness, index) => (
                  <button
                    key={index}
                    className="thickness-preset"
                    onClick={() => updateActiveSettings({ width: thickness })}
                    title={`Use ${thickness}px`}
                  >
                    <span
                      className="thickness-dot"
                      style={{
                        width: `${Math.max(3, thickness * 2)}px`,
                        height: `${Math.max(3, thickness * 2)}px`,
                      }}
                    />
                  </button>
                ))}

                <button
                  className="save-thickness-button"
                  onClick={() => updateThicknessPreset(0)}
                  title={tx("Save current thickness in first preset")}
                >
                  <Check size={12} />
                </button>
              </div>

              <input
                className="pen-range-input"
                type="range"
                min="1"
                max="12"
                step="0.5"
                value={activeSettings.width}
                onChange={(event) =>
                  updateActiveSettings({
                    width: Number(event.target.value),
                  })
                }
              />
            </section>

            <div className="pen-settings-divider" />

            <section className="pen-settings-section opacity-section">
              <div className="pen-settings-heading">
                <span>{tx("OPACITY")}</span>
                <strong>{activeSettings.opacity}%</strong>
              </div>

              <input
                className="pen-range-input"
                type="range"
                min="10"
                max="100"
                step="5"
                value={activeSettings.opacity}
                onChange={(event) =>
                  updateActiveSettings({
                    opacity: Number(event.target.value),
                  })
                }
              />
            </section>

            <div className="pen-settings-divider" />

            <section className="pen-settings-section line-style-section">
              <div className="pen-settings-heading">
                <span>{tx("STROKE STYLE")}</span>
              </div>

              <div className="line-style-options">
                {(
                  [
                    ["solid", tx("Solid")],
                    ["dashed", tx("Dashed")],
                    ["dotted", tx("Dotted")],
                  ] as [LineStyle, string][]
                ).map(([style, label]) => (
                  <button
                    key={style}
                    className={`line-style-button ${
                      activeSettings.lineStyle === style ? "is-selected" : ""
                    }`}
                    onClick={() => updateActiveSettings({ lineStyle: style })}
                    title={label}
                  >
                    {style === "solid" && (
                      <span className="line-sample solid" />
                    )}
                    {style === "dashed" && (
                      <span className="line-sample dashed" />
                    )}
                    {style === "dotted" && (
                      <span className="line-sample dotted" />
                    )}
                  </button>
                ))}
              </div>
            </section>
          </div>

        </div>
      )}

      {saveError && <div className="editor-save-error" role="alert">{saveError} <button type="button" onClick={() => void saveNotebookNow()}>{tx("Retry")}</button></div>}

      {showPdfBookmarksPanel && isPdf && (
        <div className="pdf-bookmarks-drawer-layer" onMouseDown={(event) => { if (event.target === event.currentTarget) setShowPdfBookmarksPanel(false); }}>
          <aside className="pdf-bookmarks-drawer" role="dialog" aria-modal="true" aria-label={tx("Bookmarks")}>
            <div className="pdf-bookmarks-drawer-heading">
              <div><strong>{tx("Bookmarks")}</strong><span>{pdfBookmarks.length}</span></div>
              <button type="button" onClick={() => setShowPdfBookmarksPanel(false)} aria-label={tx("Close bookmarks")}><X size={18} /></button>
            </div>
            <div className="pdf-bookmarks-drawer-list">
              {pdfBookmarks.length === 0 ? <p className="pdf-reader-empty">{tx("No bookmarks yet.")}</p> : pdfBookmarks.map((bookmark) => (
                <button type="button" className="pdf-bookmark-list-item" key={bookmark.id} onClick={() => { goToPage(bookmark.page); setShowPdfBookmarksPanel(false); }}>
                  <Bookmark size={16} /><span>{tx("Page")} {bookmark.page}</span><small>{tx("Go to page")}</small>
                </button>
              ))}
            </div>
          </aside>
        </div>
      )}

      {exportDialogOpen && (
        <div className="editor-note-modal-overlay" onMouseDown={(event) => { if (event.target === event.currentTarget) setExportDialogOpen(false); }}>
          <div className="editor-export-modal" role="dialog" aria-modal="true" aria-labelledby="editor-export-title">
            <div className="editor-note-modal-heading">
              <div><strong id="editor-export-title">{tx("Export pages")}</strong><small>{tx("Export the selected range as a PDF file.")}</small></div>
              <button type="button" onClick={() => setExportDialogOpen(false)} aria-label={tx("Close")}><X size={17} /></button>
            </div>
            <div className="editor-export-range">
              <label>{tx("From page")}
                <input type="number" min="1" max={pages.length} step="1" value={exportFrom} onChange={(event) => setExportFrom(event.target.value)} />
              </label>
              <span className="editor-export-range-separator">{tx("to")}</span>
              <label>{tx("To page")}
                <input type="number" min="1" max={pages.length} step="1" value={exportTo} onChange={(event) => setExportTo(event.target.value)} />
              </label>
            </div>
            <p className="editor-export-hint">{tx("Available pages:")} 1–{pages.length}. {tx("The current page is selected by default.")}</p>
            {exportError && <p className="editor-export-error" role="alert">{exportError}</p>}
            <div className="editor-note-modal-actions">
              <button type="button" onClick={() => setExportDialogOpen(false)}>{tx("Cancel")}</button>
              <button type="button" disabled={isPreparingExport} onClick={() => void exportSelectedPages()}>
                {isPreparingExport ? tx("Preparing…") : <><Download size={14} /> {tx("Export PDF")}</>}
              </button>
            </div>
          </div>
        </div>
      )}

      <main className="editor-workspace">
        <div className="editor-pages-scroll" ref={pagesScrollRef} onScroll={handlePagesScroll}>
          <div className="editor-pages-list">
            {pages.map((_, index) => {
              const pageStrokes = strokesByPage[index] ?? [];

              return (
                <div
                  className={`editor-page-wrapper${printPageRange && (index + 1 < printPageRange.from || index + 1 > printPageRange.to) ? " export-page-hidden" : ""}`}
                  key={index}
                  ref={(element) => {
                    if (element) pageWrapperRefs.current.set(index, element);
                    else pageWrapperRefs.current.delete(index);
                  }}
                >
                  <div className="editor-page-label">{tx("Page")} {index + 1}</div>

                  <div
                    className="editor-paper"
                    data-pdf-page-index={index}
                    style={{
                      ...paperStyle,
                      ...(isPdf ? {} : getPageTemplateStyle(
                        pageTemplates[index] ?? "blank",
                        currentZoom,
                      )),
                    }}
                  >
                    {isPdf && pdfDocument && (
                      <canvas
                        ref={(element) => {
                          if (element) pdfCanvasRefs.current.set(index, element);
                          else pdfCanvasRefs.current.delete(index);
                        }}
                        className="editor-pdf-page-canvas"
                        aria-label={`PDF page ${index + 1}`}
                      />
                    )}
                    {isPdf && pdfBookmarks.some((bookmark) => bookmark.page === index + 1) && (
                      <div className="pdf-page-bookmark-indicator" title={tx("Bookmarked page")}>
                        <Bookmark size={25} fill="currentColor" />
                      </div>
                    )}
                    {isPdf && !pdfDocument && (
                      <div className="editor-pdf-status">
                        {pdfLoadError ? `${tx("Could not load PDF:")} ${pdfLoadError}` : tx("Loading PDF…")}
                      </div>
                    )}
                    <svg
                      className={`editor-drawing-layer ${
                        (interactionMode === "draw" || interactionMode === "erase") && !textMode
                          ? "drawing-enabled"
                          : ""
                      }`}
                      data-page-index={index}
                      viewBox={`0 0 ${PAGE_WIDTH} ${PAGE_HEIGHT}`}
                      preserveAspectRatio="none"
                      onPointerDown={startDrawing}
                      onPointerMove={continueDrawing}
                      onPointerUp={(event) => finishDrawing(event, false)}
                      onPointerCancel={(event) => finishDrawing(event, true)}
                      onLostPointerCapture={(event) => {
                        if (activePointerIdRef.current === event.pointerId)
                          finishDrawing(event, true);
                      }}
                      onPointerLeave={() => {
                        if (!activeStrokeRef.current) setCursorPosition(null);
                      }}
                      style={{
                        cursor:
                          interactionMode === "draw" || interactionMode === "erase"
                            ? "none"
                            : "default",
                        touchAction: "none",
                      }}
                    >
                      {pageStrokes.map((stroke, strokeIndex) => {
                        const appearance = getStrokeAppearance(stroke);

                        return (
                          <path
                            key={strokeIndex}
                            d={
                              stroke.fillShape
                                ? polygonCenterlineToPath(stroke)
                                : stroke.lineStyle && stroke.lineStyle !== "solid"
                                  ? strokeCenterlineToPath(stroke)
                                  : stroke.shapeKind === "arrow"
                                    ? strokeCenterlineToPath(stroke)
                                    : isClosedPolygonShape(stroke.shapeKind)
                                      ? polygonCenterlineToPath(stroke)
                                      : getCachedStrokePath(stroke)
                            }
                            fill={
                              stroke.fillShape
                                ? stroke.color
                                : (stroke.lineStyle &&
                                    stroke.lineStyle !== "solid") ||
                                  stroke.shapeKind === "arrow" ||
                                  isClosedPolygonShape(stroke.shapeKind)
                                ? "none"
                                : stroke.color
                            }
                            fillOpacity={stroke.fillShape ? 0.22 : appearance.opacity}
                            stroke={
                              (stroke.lineStyle &&
                                stroke.lineStyle !== "solid") ||
                              stroke.shapeKind === "arrow" ||
                              isClosedPolygonShape(stroke.shapeKind) ||
                              stroke.fillShape
                                ? stroke.color
                                : "none"
                            }
                            strokeOpacity={appearance.opacity}
                            strokeWidth={
                              stroke.lineStyle && stroke.lineStyle !== "solid"
                                ? stroke.width *
                                  (stroke.tool === "brush" ? 1.75 : 1)
                                : stroke.fillShape ||
                                    stroke.shapeKind === "arrow" ||
                                    isClosedPolygonShape(stroke.shapeKind)
                                  ? stroke.width *
                                    {
                                      fountain: 1.05,
                                      ballpoint: 1,
                                      brush: 1.75,
                                      highlighter: 3.8,
                                      pencil: 1.15,
                                      laser: 1,
                                    }[stroke.tool ?? "ballpoint"]
                                  : 0
                            }
                            strokeDasharray={
                              stroke.lineStyle === "dashed"
                                ? "12 8"
                                : stroke.lineStyle === "dotted"
                                  ? "1 7"
                                  : undefined
                            }
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            style={{ mixBlendMode: appearance.blend }}
                          />
                        );
                      })}

                      {laserTrails.filter((trail) => trail.pageIndex === index).map((trail, trailIndex) => {
                        const trailPath = getCachedStrokePath(trail);
                        return (
                          <g
                            key={`laser-trail-${index}-${trailIndex}`}
                            pointerEvents="none"
                            style={{
                              opacity: laserTrailFading ? 0 : 1,
                              transition: "opacity 450ms ease-out",
                            }}
                          >
                            {/* A laser has a crisp saturated rim and a lighter, translucent core. */}
                            <path
                              d={trailPath}
                              fill={trail.color}
                              fillOpacity={0.34 * (trail.opacity ?? 1)}
                              stroke={trail.color}
                              strokeOpacity={0.98 * (trail.opacity ?? 1)}
                              strokeWidth={1.35}
                              strokeLinejoin="round"
                              filter={`drop-shadow(0 0 3px ${trail.color}) drop-shadow(0 0 7px ${trail.color})`}
                            />
                            <path
                              d={trailPath}
                              fill="#FFFFFF"
                              fillOpacity={0.24 * (trail.opacity ?? 1)}
                              stroke="none"
                            />
                          </g>
                        );
                      })}

                      {activeStroke &&
                        drawingPageIndexRef.current === index &&
                        (() => {
                          const appearance = getStrokeAppearance(activeStroke);

                          return (
                            <path
                              d={
                                activeStroke.fillShape
                                  ? polygonCenterlineToPath(activeStroke)
                                  : activeStroke.lineStyle &&
                                    activeStroke.lineStyle !== "solid"
                                    ? strokeCenterlineToPath(activeStroke)
                                    : activeStroke.shapeKind === "arrow"
                                      ? strokeCenterlineToPath(activeStroke)
                                      : isClosedPolygonShape(activeStroke.shapeKind)
                                        ? polygonCenterlineToPath(activeStroke)
                                        : strokeToPath(activeStroke)
                              }
                              fill={
                                activeStroke.fillShape
                                  ? activeStroke.color
                                  : (activeStroke.lineStyle &&
                                      activeStroke.lineStyle !== "solid") ||
                                    activeStroke.shapeKind === "arrow" ||
                                    isClosedPolygonShape(activeStroke.shapeKind)
                                  ? "none"
                                  : activeStroke.color
                              }
                              fillOpacity={
                                activeStroke.tool === "laser"
                                  ? 0.34 * appearance.opacity
                                  : activeStroke.fillShape
                                    ? 0.22
                                    : appearance.opacity
                              }
                              stroke={
                                activeStroke.tool === "laser"
                                  ? activeStroke.color
                                  : ((activeStroke.lineStyle &&
                                      activeStroke.lineStyle !== "solid") ||
                                    activeStroke.shapeKind === "arrow" ||
                                    isClosedPolygonShape(activeStroke.shapeKind) ||
                                    activeStroke.fillShape
                                      ? activeStroke.color
                                      : "none")
                              }
                              strokeOpacity={activeStroke.tool === "laser" ? 0.98 * appearance.opacity : appearance.opacity}
                              strokeWidth={
                                activeStroke.tool === "laser"
                                  ? 1.35
                                  : activeStroke.lineStyle &&
                                      activeStroke.lineStyle !== "solid"
                                    ? activeStroke.width *
                                      (activeStroke.tool === "brush" ? 1.75 : 1)
                                    : activeStroke.fillShape ||
                                        activeStroke.shapeKind === "arrow" ||
                                        isClosedPolygonShape(activeStroke.shapeKind)
                                      ? activeStroke.width *
                                        {
                                          fountain: 1.05,
                                          ballpoint: 1,
                                          brush: 1.75,
                                          highlighter: 3.8,
                                          pencil: 1.15,
                                          laser: 1,
                                        }[activeStroke.tool ?? "ballpoint"]
                                      : 0
                              }
                              strokeDasharray={
                                activeStroke.lineStyle === "dashed"
                                  ? "12 8"
                                  : activeStroke.lineStyle === "dotted"
                                    ? "1 7"
                                    : undefined
                              }
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              style={{
                                mixBlendMode: appearance.blend,
                                ...(activeStroke.tool === "laser"
                                  ? { filter: `drop-shadow(0 0 3px ${activeStroke.color}) drop-shadow(0 0 7px ${activeStroke.color})` }
                                  : {}),
                              }}
                            />
                          );
                        })()}

                      {cursorPosition && cursorPosition.pageIndex === index && (
                        <g
                          pointerEvents="none"
                          transform={`translate(${cursorPosition.x} ${cursorPosition.y})`}
                        >
                          {interactionMode === "erase" ? (
                            <>
                              <circle
                                r={eraserDiameter / 2}
                                fill="#8B8B98"
                                fillOpacity="0.12"
                                stroke="#5E5E6B"
                                strokeWidth="1.5"
                                strokeDasharray="4 3"
                              />
                              <circle r="2" fill="#5E5E6B" />
                            </>
                          ) : (
                            <>
                              <circle
                                r={Math.max(
                                  3,
                                  activeSettings.width *
                                    (selectedInkTool === "highlighter" ? 1.9 : 0.8),
                                )}
                                fill={activeSettings.color}
                                fillOpacity={
                                  selectedInkTool === "highlighter" ? 0.35 : 0.9
                                }
                                stroke="#FFFFFF"
                                strokeWidth="1.5"
                              />
                              <circle
                                r="1.1"
                                fill="#FFFFFF"
                                fillOpacity="0.9"
                              />
                            </>
                          )}
                        </g>
                      )}
                    </svg>
                    <KeyboardTextLayer
                      pageIndex={index}
                      active={textMode}
                      blocks={textByPage[index] ?? []}
                      template={pageTemplates[index] ?? "blank"}
                      draft={textDraft && textDraft.pageIndex === index ? textDraft : null}
                      defaultDirection={isArabic ? "rtl" : "ltr"}
                      onDraftChange={changeTextDraft}
                      onCreate={(lineIndex, x) => createTextDraft(index, lineIndex, x)}
                      onEdit={(block) => editTextBlock(index, block)}
                      onCommit={commitTextDraft}
                    />
                  </div>
                </div>
              );
            })}
            {!isPdf && (
              <button type="button" className="editor-add-page-end" onClick={addPage} title={tx("Add a new page")}>
                <Plus size={21} />
                <span>{tx("Add page")}</span>
              </button>
            )}
          </div>
        </div>

        <footer className="editor-zoom-bar">
          <div className="editor-page-navigation" aria-label={tx("Page navigation")}>
              <span className="editor-page-navigation-label">{tx("Page")}</span>
              <form
                className="editor-page-navigation-form"
                onSubmit={(event) => {
                  event.preventDefault();
                  const requested = Number(pageNumberInput);
                  if (Number.isInteger(requested) && requested >= 1 && requested <= pages.length) {
                    goToPage(requested);
                  } else {
                    setPageNumberInput(String(currentPage));
                  }
                }}
              >
                <input
                  className="editor-page-number-input"
                  type="text"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  maxLength={String(pages.length).length + 1}
                  value={pageNumberInput}
                  aria-label={tx("Enter page number and press Enter")}
                  onChange={(event) => setPageNumberInput(event.target.value.replace(/[^0-9]/g, ""))}
                  onBlur={() => {
                    if (!pageNumberInput.trim()) setPageNumberInput(String(currentPage));
                  }}
                />
                <span className="editor-page-total">/ {pages.length}</span>
              </form>
          </div>
          <div className="editor-zoom-controls">
            <button
              className="zoom-control-button"
              onClick={zoomOut}
              disabled={currentZoom <= 30}
              title={tx("Zoom out (Ctrl + -)")}
            >
              <ZoomOut size={17} />
            </button>

            <span className="zoom-percentage">{currentZoom}%</span>

            <button
              className="zoom-control-button"
              onClick={zoomIn}
              disabled={currentZoom >= 200}
              title={tx("Zoom in (Ctrl + +)")}
            >
              <ZoomIn size={17} />
            </button>

            <button
              className={`zoom-reset-button ${
                zoom === null ? "is-active" : ""
              }`}
              onClick={resetZoom}
              title={tx("Reset zoom (Ctrl + 0)")}
            >
              <RotateCcw size={15} />
              <span>{tx("Auto")}</span>
            </button>
          </div>

          <span className="zoom-shortcuts">
            {tx("Ctrl + Z: Undo · Ctrl + Y: Redo · Ctrl + + / -: Zoom")}
          </span>
        </footer>
      </main>
      {isPdf && (!pdfDocument || !pdfInitialPageReady) && (
        <div className="editor-pdf-opening-overlay" role="status" aria-live="polite">
          <div className="editor-pdf-opening-card">
            {(pdfLoadError || pdfInitialPageError) ? (
              <>
                <span className="editor-pdf-opening-error">!</span>
                <strong>{tx("Could not open this page")}</strong>
                <span>{pdfLoadError || pdfInitialPageError}</span>
                <button type="button" className="confirm-button" onClick={onBack}>{tx("Back to Library")}</button>
              </>
            ) : (
              <>
                <span className="editor-pdf-opening-spinner" />
                <strong>{tx("Preparing your page")}</strong>
                <span>{tx("The book will open as soon as the page is ready.")}</span>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export default NotebookEditor;
