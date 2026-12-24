import { describe, expect, it } from "vitest";
import {
  PAGE_HEIGHT,
  PAGE_WIDTH,
  TEXT_MARGIN_X,
  baselineOffset,
  clampAnchorX,
  clampPageX,
  detectDirection,
  firstStrongDirection,
  getBaseline,
  getBlockGeometry,
  getTextStorageKey,
  lineHeightFor,
  loadTextByPage,
  maxLineIndex,
  minLineIndex,
  normalizeTextPages,
  serializeTextPages,
  snapLineIndex,
  type TextBlock,
} from "./textLayout";

describe("line metrics", () => {
  it("matches the template line heights", () => {
    expect(lineHeightFor("ruled")).toBe(32);
    expect(lineHeightFor("cornell")).toBe(32);
    expect(lineHeightFor("narrow-ruled")).toBe(24);
    expect(lineHeightFor("blank")).toBe(32);
  });

  it("snaps clicks to ruled baselines and clamps to the page", () => {
    expect(snapLineIndex(110, "ruled")).toBe(3);
    expect(getBaseline(snapLineIndex(110, "ruled"), "ruled")).toBe(96);
    expect(snapLineIndex(60, "ruled")).toBe(minLineIndex("ruled"));
    expect(snapLineIndex(5000, "ruled")).toBe(maxLineIndex("ruled"));
    expect(snapLineIndex(-50, "narrow-ruled")).toBe(minLineIndex("narrow-ruled"));
    const snapped = snapLineIndex(200, "narrow-ruled");
    expect(snapped).toBe(Math.round(200 / 24));
    expect(getBaseline(snapped, "narrow-ruled")).toBe(snapped * 24);
  });

  it("keeps the last line inside the page", () => {
    expect(getBaseline(maxLineIndex("ruled"), "ruled")).toBeLessThanOrEqual(PAGE_HEIGHT);
    expect(getBaseline(maxLineIndex("narrow-ruled"), "narrow-ruled")).toBeLessThanOrEqual(PAGE_HEIGHT);
  });
});

describe("bidi direction", () => {
  it("picks the first strong character", () => {
    expect(firstStrongDirection("123 سلام")).toBe("rtl");
    expect(firstStrongDirection("123 hello")).toBe("ltr");
    expect(firstStrongDirection("123 !?")).toBeNull();
    expect(detectDirection("مختلط English", "ltr")).toBe("rtl");
    expect(detectDirection("English ثم عربي", "rtl")).toBe("ltr");
    expect(detectDirection("", "rtl")).toBe("rtl");
  });
});

describe("block geometry", () => {
  const ruled = "ruled" as const;
  const rightEdge = PAGE_WIDTH - TEXT_MARGIN_X;

  it("keeps a fresh click on the page before direction is known", () => {
    expect(clampPageX(-20)).toBe(TEXT_MARGIN_X);
    expect(clampPageX(5000)).toBe(rightEdge);
    expect(clampPageX(700)).toBe(700);
  });

  it("anchors RTL text to the right edge and flows left", () => {
    const block: TextBlock = { id: "a", lineIndex: 4, x: 700, content: "مرحبا", color: "#000" };
    const geometry = getBlockGeometry(block, ruled);
    expect(geometry.direction).toBe("rtl");
    expect(geometry.left).toBe(TEXT_MARGIN_X);
    expect(geometry.left + geometry.width).toBe(700);
    expect(geometry.top).toBe(getBaseline(4, ruled) - baselineOffset(ruled));
  });

  it("anchors LTR text to the left edge and flows right", () => {
    const block: TextBlock = { id: "b", lineIndex: 3, x: 120, content: "hello", color: "#000" };
    const geometry = getBlockGeometry(block, ruled);
    expect(geometry.direction).toBe("ltr");
    expect(geometry.left).toBe(120);
    expect(geometry.left + geometry.width).toBe(rightEdge);
  });

  it("clamps anchors so every block keeps a usable width", () => {
    expect(clampAnchorX(0, "rtl")).toBe(TEXT_MARGIN_X + 140);
    expect(clampAnchorX(5000, "ltr")).toBe(rightEdge - 140);
    const rtlAtLeft = getBlockGeometry({ lineIndex: 3, x: 0, content: "عربي" }, ruled);
    expect(rtlAtLeft.width).toBeGreaterThanOrEqual(140);
  });
});

describe("storage", () => {
  function installLocalStorage() {
    const data = new Map<string, string>();
    const storage = {
      getItem: (key: string) => data.get(key) ?? null,
      setItem: (key: string, value: string) => { data.set(key, value); },
      removeItem: (key: string) => { data.delete(key); },
      clear: () => data.clear(),
    };
    Object.defineProperty(globalThis, "localStorage", { configurable: true, value: storage });
    return data;
  }

  it("round-trips valid blocks and pads missing pages", () => {
    installLocalStorage();
    const pages: TextBlock[][] = [
      [{ id: "t1", lineIndex: 5, x: 700, content: "سطر\nسطر ثان", color: "#111111" }],
      [],
      [{ id: "t2", lineIndex: 3, x: 90, content: "line", color: "#222222" }],
    ];
    localStorage.setItem(getTextStorageKey(7), serializeTextPages(pages));
    expect(loadTextByPage(7, 4)).toEqual([...pages, []]);
    expect(loadTextByPage(7, 2)).toEqual(pages.slice(0, 2));
  });

  it("drops corrupt entries and survives invalid JSON", () => {
    installLocalStorage();
    const normalized = normalizeTextPages([
      [{ id: "ok", lineIndex: 3.4, x: 100, content: "x" }, { id: "bad", lineIndex: 3, x: 1, content: "" }, null, "nope"],
    ], 1);
    expect(normalized).toEqual([[{ id: "ok", lineIndex: 3, x: 100, content: "x", color: "#1F2937" }]]);
    localStorage.setItem(getTextStorageKey(9), "{not json");
    expect(loadTextByPage(9, 1)).toEqual([[]]);
  });
});
