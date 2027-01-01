import { describe, expect, it } from "vitest";
import { EditorState, EditorSelection } from "@codemirror/state";
import { markdown, markdownLanguage } from "@codemirror/lang-markdown";
import { forceParsing } from "@codemirror/language";
import { EditorView } from "@codemirror/view";
import {
  buildLivePreviewDecorations,
  cursorTouchesRange,
  isMarkdownPreviewReady,
  markdownLivePreview,
  rangeOverlaps,
  refreshMarkdownPreview,
  refreshMarkdownPreviewEffect,
} from "./markdown-live-preview.js";
import { delimitedMarkRanges, syntaxNodeAtSpan } from "./markdown-syntax.js";
import { tableVisualModeFacet } from "./markdown-table-visual.js";

async function flushLivePreviewUpdates(): Promise<void> {
  await new Promise<void>((resolve) => queueMicrotask(() => queueMicrotask(resolve)));
  await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
}

function gfmState(
  doc: string,
  selection: ReturnType<typeof EditorSelection.cursor>,
) {
  return EditorState.create({
    doc,
    extensions: [markdown({ base: markdownLanguage })],
    selection,
  });
}

function decorationCount(state: EditorState): number {
  let count = 0;
  buildLivePreviewDecorations(state).between(0, state.doc.length, () => {
    count++;
  });
  return count;
}

function hiddenCount(state: EditorState): number {
  let count = 0;
  buildLivePreviewDecorations(state).between(0, state.doc.length, (_f, _t, deco) => {
    if (deco.spec.class === "cm-md-mark-hidden") count++;
  });
  return count;
}

function maxHiddenMarkEnd(state: EditorState): number {
  let max = 0;
  buildLivePreviewDecorations(state).between(0, state.doc.length, (_from, to, deco) => {
    if (deco.spec.class === "cm-md-mark-hidden") max = Math.max(max, to);
  });
  return max;
}

function hasHiddenMarkCovering(state: EditorState, pos: number): boolean {
  let found = false;
  buildLivePreviewDecorations(state).between(0, state.doc.length, (from, to, deco) => {
    if (
      deco.spec.class === "cm-md-mark-hidden" &&
      from <= pos &&
      pos < to
    ) {
      found = true;
    }
  });
  return found;
}

describe("rangeOverlaps", () => {
  it("is true when ranges partially overlap", () => {
    expect(rangeOverlaps(0, 5, 3, 8)).toBe(true);
  });

  it("is false when ranges only touch at an endpoint", () => {
    expect(rangeOverlaps(0, 5, 5, 10)).toBe(false);
  });
});

describe("cursorTouchesRange", () => {
  it("returns true when the cursor is inside the range", () => {
    expect(
      cursorTouchesRange([{ from: 5, to: 5 }], { from: 0, to: 10 }),
    ).toBe(true);
  });

  it("returns false when the cursor is outside the range", () => {
    expect(
      cursorTouchesRange([{ from: 20, to: 20 }], { from: 0, to: 10 }),
    ).toBe(false);
  });

  it("returns true when any selection range overlaps the span", () => {
    expect(
      cursorTouchesRange(
        [
          { from: 0, to: 0 },
          { from: 12, to: 15 },
        ],
        { from: 10, to: 20 },
      ),
    ).toBe(true);
  });
});

describe("delimitedMarkRanges", () => {
  it("finds emphasis marks for italic and bold spans", () => {
    const state = gfmState("*italic* and **bold**", EditorSelection.cursor(0));

    const em = syntaxNodeAtSpan(state, 0, 8, "Emphasis");
    const strong = syntaxNodeAtSpan(state, 13, 21, "StrongEmphasis");
    expect(delimitedMarkRanges(em!, "EmphasisMark")?.contentFrom).toBe(1);
    expect(delimitedMarkRanges(strong!, "EmphasisMark")?.contentFrom).toBe(15);
  });
});

describe("isMarkdownPreviewReady", () => {
  it("is ready for an empty document", () => {
    const state = gfmState("", EditorSelection.cursor(0));
    expect(isMarkdownPreviewReady(state)).toBe(true);
  });

  it("is ready once GFM has parsed a short document", () => {
    const state = gfmState("# Title", EditorSelection.cursor(0));
    expect(isMarkdownPreviewReady(state)).toBe(true);
  });

  it("is ready with a partial parse (does not require the full document)", () => {
    const doc = "# Title\n\n" + "Line with **bold**.\n\n".repeat(100);
    const state = gfmState(doc, EditorSelection.cursor(0));
    expect(isMarkdownPreviewReady(state)).toBe(true);
  });
});

describe("buildLivePreviewDecorations", () => {
  it("adds preview decorations when the cursor is outside formatted text", () => {
    const state = gfmState("Hello **Agricole** there", EditorSelection.cursor(0));
    expect(decorationCount(state)).toBeGreaterThan(0);
    expect(hiddenCount(state)).toBeGreaterThan(0);
  });

  it("hides delimiter decorations while the cursor is inside the span", () => {
    const state = gfmState("**Agricole**", EditorSelection.cursor(5));
    expect(hiddenCount(state)).toBe(0);
  });

  it("decorates headings and hides hash marks when the cursor is outside", () => {
    const doc = "# Title\n\nBody";
    const state = gfmState(doc, EditorSelection.cursor(doc.length));
    expect(hiddenCount(state)).toBeGreaterThan(0);
    let hasH1 = false;
    buildLivePreviewDecorations(state).between(0, state.doc.length, (_f, _t, deco) => {
      if (deco.spec.class === "cm-md-h1") hasH1 = true;
    });
    expect(hasH1).toBe(true);
  });

  it("hides the space after hash marks when the heading is inactive", () => {
    const doc = "# Title";
    const state = gfmState(doc, EditorSelection.cursor(doc.length));
    let hidesHeadingGap = false;
    buildLivePreviewDecorations(state).between(0, state.doc.length, (from, to, deco) => {
      if (deco.spec.class === "cm-md-mark-hidden" && from === 1 && to === 2) {
        hidesHeadingGap = true;
      }
    });
    expect(hidesHeadingGap).toBe(true);
  });

  it("does not throw for mixed block and inline markdown", () => {
    const doc = "> quote\n\n**bold** and [x](y)\n\n| h |\n|---|";
    const state = gfmState(doc, EditorSelection.cursor(0));
    expect(() => buildLivePreviewDecorations(state)).not.toThrow();
  });

  it("decorates tables and hides pipe delimiters when inactive", () => {
    const doc = "| a | b |\n|---|---|\n| 1 | 2 |";
    const state = gfmState(doc, EditorSelection.cursor(doc.length));
    expect(hiddenCount(state)).toBeGreaterThan(0);
  });

  it("hides strikethrough tildes when inactive", () => {
    const doc = "~~gone~~";
    const state = gfmState(doc, EditorSelection.cursor(doc.length));
    expect(hiddenCount(state)).toBeGreaterThan(0);
  });

  it("hides link and image markup when the cursor is outside", () => {
    const doc = "[text](https://x.test) and ![alt](pic.png)";
    const state = gfmState(doc, EditorSelection.cursor(doc.length));
    let linkStyle = false;
    let imageStyle = false;
    buildLivePreviewDecorations(state).between(0, state.doc.length, (_f, _t, deco) => {
      if (deco.spec.class === "cm-md-link") linkStyle = true;
      if (deco.spec.class === "cm-md-image-alt") imageStyle = true;
    });
    expect(linkStyle).toBe(true);
    expect(imageStyle).toBe(true);
    expect(hiddenCount(state)).toBeGreaterThan(0);
  });

  it("shows raw link syntax while the cursor is inside the link", () => {
    const doc = "[inside](https://x.test)";
    const state = gfmState(doc, EditorSelection.cursor(3));
    expect(hiddenCount(state)).toBe(0);
  });

  it("hides inline code backticks when inactive", () => {
    const doc = "run `npm test` now";
    const state = gfmState(doc, EditorSelection.cursor(doc.length));
    let inlineCode = false;
    buildLivePreviewDecorations(state).between(0, state.doc.length, (_f, _t, deco) => {
      if (deco.spec.class === "cm-md-inline-code") inlineCode = true;
    });
    expect(inlineCode).toBe(true);
    expect(hiddenCount(state)).toBeGreaterThan(0);
  });

  it("refreshMarkdownPreview rebuilds live-preview decorations", async () => {
    const doc = "Hello **world**";
    const state = gfmState(doc, EditorSelection.cursor(doc.length));
    const parent = document.createElement("div");
    const view = new EditorView({
      state,
      parent,
      extensions: [markdown({ base: markdownLanguage }), markdownLivePreview()],
    });

    refreshMarkdownPreview(view, { fullDocument: true });
    await flushLivePreviewUpdates();
    expect(hiddenCount(view.state)).toBeGreaterThan(0);
    view.destroy();
  });

  it("does not throw when refreshing a destroyed editor view", async () => {
    const state = gfmState("**x**", EditorSelection.cursor(0));
    const parent = document.createElement("div");
    const view = new EditorView({
      state,
      parent,
      extensions: [markdown({ base: markdownLanguage }), markdownLivePreview()],
    });
    view.destroy();
    expect(() => refreshMarkdownPreview(view, { fullDocument: true })).not.toThrow();
    await flushLivePreviewUpdates();
  });

  it("refreshes using viewport parse when fullDocument is omitted", async () => {
    const doc = `Intro\n\n${"**bold** paragraph.\n\n".repeat(400)}`;
    const state = gfmState(doc, EditorSelection.cursor(0));
    const parent = document.createElement("div");
    const view = new EditorView({
      state,
      parent,
      extensions: [markdown({ base: markdownLanguage }), markdownLivePreview()],
    });

    refreshMarkdownPreview(view);
    await flushLivePreviewUpdates();
    expect(hiddenCount(view.state)).toBeGreaterThan(0);
    view.destroy();
  });

  it("decorates blockquotes, fenced code, tasks, and horizontal rules", () => {
    const doc = "> quote\n\n```js\ncode\n```\n\n- [ ] todo\n\n---\n";
    const state = gfmState(doc, EditorSelection.cursor(doc.length));
    const classes = new Set<string>();
    buildLivePreviewDecorations(state).between(0, state.doc.length, (_f, _t, deco) => {
      if (deco.spec.class) classes.add(deco.spec.class);
    });
    expect(classes.has("cm-md-blockquote")).toBe(true);
    expect(classes.has("cm-md-fenced-code")).toBe(true);
    expect(classes.has("cm-md-hr")).toBe(true);
    expect(hiddenCount(state)).toBeGreaterThan(0);
  });

  it("renders a styled horizontal rule when the cursor is outside it", () => {
    const doc = "Before\n\n---\n\nAfter";
    const hrFrom = doc.indexOf("---");
    const state = gfmState(doc, EditorSelection.cursor(0));
    let hasHr = false;
    let hidesHrMarkup = false;
    buildLivePreviewDecorations(state).between(0, state.doc.length, (from, to, deco) => {
      if (deco.spec.class === "cm-md-hr") hasHr = true;
      if (
        deco.spec.class === "cm-md-mark-hidden" &&
        from === hrFrom &&
        to === hrFrom + 3
      ) {
        hidesHrMarkup = true;
      }
    });
    expect(hasHr).toBe(true);
    expect(hidesHrMarkup).toBe(false);
  });

  it("renders bullet widgets and hides list marks when inactive", () => {
    const doc = "- first item\n- second item";
    const state = gfmState(doc, EditorSelection.cursor(doc.length));
    let bulletWidgets = 0;
    let hidesListMark = false;
    buildLivePreviewDecorations(state).between(0, state.doc.length, (from, to, deco) => {
      if (deco.spec.widget) bulletWidgets++;
      if (deco.spec.class === "cm-md-mark-hidden" && from === 0 && to >= 2) {
        hidesListMark = true;
      }
    });
    expect(bulletWidgets).toBeGreaterThanOrEqual(2);
    expect(hidesListMark).toBe(true);
  });

  it("shows raw list markup while the cursor is on a list item", () => {
    const state = gfmState("- active item", EditorSelection.cursor(2));
    let bulletWidgets = 0;
    buildLivePreviewDecorations(state).between(0, state.doc.length, (_f, _t, deco) => {
      if (deco.spec.widget) bulletWidgets++;
    });
    expect(bulletWidgets).toBe(0);
  });

  it("shows raw --- markup while the cursor is on a horizontal rule", () => {
    const doc = "Before\n\n---\n\nAfter";
    const hrFrom = doc.indexOf("---");
    const state = gfmState(doc, EditorSelection.cursor(hrFrom + 1));
    let hasHr = false;
    let hidesHrMarkup = false;
    buildLivePreviewDecorations(state).between(0, state.doc.length, (from, to, deco) => {
      if (deco.spec.class === "cm-md-hr") hasHr = true;
      if (
        deco.spec.class === "cm-md-mark-hidden" &&
        from === hrFrom &&
        to === hrFrom + 3
      ) {
        hidesHrMarkup = true;
      }
    });
    expect(hasHr).toBe(false);
    expect(hidesHrMarkup).toBe(false);
  });

  it("decorates setext headings and hides underline marks when inactive", () => {
    const doc = "Title\n=====\n\nSubtitle\n-----";
    const state = gfmState(doc, EditorSelection.cursor(0));
    const classes = new Set<string>();
    buildLivePreviewDecorations(state).between(0, state.doc.length, (_f, _t, deco) => {
      if (deco.spec.class) classes.add(deco.spec.class);
    });
    expect(classes.has("cm-md-h1")).toBe(true);
    expect(classes.has("cm-md-h2")).toBe(true);
    expect(hiddenCount(state)).toBeGreaterThan(0);
  });

  it("uses ordered-list labels for numeric list marks", () => {
    const doc = "1. first\n2) second";
    const state = gfmState(doc, EditorSelection.cursor(doc.length));
    const labels: string[] = [];
    buildLivePreviewDecorations(state).between(0, state.doc.length, (_f, _t, deco) => {
      const widget = deco.spec.widget as { label?: string } | undefined;
      if (widget?.label) labels.push(widget.label);
    });
    expect(labels).toEqual(expect.arrayContaining(["1.", "2)"]));
  });

  it("skips table live-preview decorations when table visual mode is on", () => {
    const doc = "| a | b |\n|---|---|\n| 1 | 2 |";
    const state = EditorState.create({
      doc,
      extensions: [
        markdown({ base: markdownLanguage }),
        tableVisualModeFacet.of(true),
      ],
      selection: EditorSelection.cursor(doc.length),
    });
    let tableCell = false;
    buildLivePreviewDecorations(state).between(0, state.doc.length, (_f, _t, deco) => {
      if (deco.spec.class === "cm-md-table-cell") tableCell = true;
    });
    expect(tableCell).toBe(false);
  });

  it("returns no decorations when the document is not parsed yet", () => {
    const state = EditorState.create({
      doc: "unparsed line",
      selection: EditorSelection.cursor(0),
    });
    expect(buildLivePreviewDecorations(state).size).toBe(0);
  });

  it("hides subscript and superscript markers when inactive", () => {
    const doc = "~sub~ and ^sup^";
    const state = gfmState(doc, EditorSelection.cursor(doc.length));
    const classes = new Set<string>();
    buildLivePreviewDecorations(state).between(0, state.doc.length, (_f, _t, deco) => {
      if (deco.spec.class) classes.add(deco.spec.class);
    });
    expect(classes.has("cm-md-sub")).toBe(true);
    expect(classes.has("cm-md-sup")).toBe(true);
    expect(hiddenCount(state)).toBeGreaterThan(0);
  });

  it("marks table header cells separately from body cells", () => {
    const doc = "| Name | Qty |\n|------|-----|\n| Tea | 2 |";
    const state = gfmState(doc, EditorSelection.cursor(doc.length));
    const classes = new Set<string>();
    buildLivePreviewDecorations(state).between(0, state.doc.length, (_f, _t, deco) => {
      if (deco.spec.class) classes.add(deco.spec.class);
    });
    expect(classes.has("cm-md-table-header")).toBe(true);
  });

  it("exposes list bullet widget DOM for inactive list items", () => {
    const doc = "- item";
    const state = gfmState(doc, EditorSelection.cursor(doc.length));
    let widget: { eq: (o: unknown) => boolean; toDOM: () => HTMLElement; ignoreEvent: () => boolean } | undefined;
    buildLivePreviewDecorations(state).between(0, state.doc.length, (_f, _t, deco) => {
      widget = deco.spec.widget as typeof widget;
    });
    expect(widget).toBeDefined();
    const dom = widget!.toDOM();
    expect(dom.className).toBe("cm-md-list-bullet");
    expect(dom.textContent).toBe("•");
    expect(widget!.eq(widget)).toBe(true);
    expect(widget!.ignoreEvent()).toBe(true);
  });
});

describe("markdownLivePreview plugin", () => {
  it("rebuilds decorations when the selection enters formatted text", async () => {
    const doc = "**bold** word";
    const parent = document.createElement("div");
    const view = new EditorView({
      state: gfmState(doc, EditorSelection.cursor(doc.length)),
      parent,
      extensions: [markdown({ base: markdownLanguage }), markdownLivePreview()],
    });

    await flushLivePreviewUpdates();
    expect(hiddenCount(view.state)).toBeGreaterThan(0);

    view.dispatch({ selection: { anchor: 3, head: 3 } });
    await flushLivePreviewUpdates();
    expect(hiddenCount(view.state)).toBe(0);
    view.destroy();
  });

  it("rebuilds decorations after the document changes", async () => {
    const parent = document.createElement("div");
    const view = new EditorView({
      state: gfmState("plain", EditorSelection.cursor(0)),
      parent,
      extensions: [markdown({ base: markdownLanguage }), markdownLivePreview()],
    });
    await flushLivePreviewUpdates();
    expect(hiddenCount(view.state)).toBe(0);

    view.dispatch({
      changes: { from: 0, to: 5, insert: "**bold**" },
      selection: { anchor: 8, head: 8 },
    });
    await flushLivePreviewUpdates();
    expect(hiddenCount(view.state)).toBeGreaterThan(0);
    view.destroy();
  });

  it("parses the full document when a refresh effect requests it", async () => {
    const chunk = "**bold** paragraph.\n\n";
    const doc = `Intro\n\n${chunk.repeat(400)}`;
    const farBoldOpen = doc.lastIndexOf("**bold**");
    const parent = document.createElement("div");
    parent.style.height = "200px";
    parent.style.width = "400px";
    const view = new EditorView({
      state: gfmState(doc, EditorSelection.cursor(0)),
      parent,
      extensions: [markdown({ base: markdownLanguage }), markdownLivePreview()],
    });

    await flushLivePreviewUpdates();
    const parsedBeforeFull = maxHiddenMarkEnd(view.state);
    expect(parsedBeforeFull).toBeLessThan(farBoldOpen);

    let attempts = 0;
    while (
      maxHiddenMarkEnd(view.state) < farBoldOpen &&
      attempts < 40
    ) {
      view.dispatch({
        effects: refreshMarkdownPreviewEffect.of({ fullDocument: true }),
      });
      await flushLivePreviewUpdates();
      forceParsing(view, view.state.doc.length, 2000);
      view.dispatch({
        effects: refreshMarkdownPreviewEffect.of({ fullDocument: true }),
      });
      await flushLivePreviewUpdates();
      attempts++;
    }
    expect(hasHiddenMarkCovering(view.state, farBoldOpen)).toBe(true);
    view.destroy();
  });

  it("skips refresh work when the view is destroyed before the microtask runs", async () => {
    const parent = document.createElement("div");
    const view = new EditorView({
      state: gfmState("**bold**", EditorSelection.cursor(0)),
      parent,
      extensions: [markdown({ base: markdownLanguage }), markdownLivePreview()],
    });
    view.destroy();
    await expect(flushLivePreviewUpdates()).resolves.toBeUndefined();
  });

});
