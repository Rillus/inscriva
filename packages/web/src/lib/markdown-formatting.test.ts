import { describe, expect, it, vi } from "vitest";
import { EditorState, EditorSelection } from "@codemirror/state";
import { markdown, markdownLanguage } from "@codemirror/lang-markdown";
import { EditorView } from "@codemirror/view";
import {
  copyToClipboard,
  cutToClipboard,
  pasteFromClipboard,
  rangeOverlaps,
  toggleBold,
  toggleItalic,
  unwrapInlineMarkers,
  wordBoundsInDoc,
  wrapRangeWithMarkers,
} from "./markdown-formatting.js";

function gfmView(
  doc: string,
  selection: ReturnType<typeof EditorSelection.range>,
) {
  const parent = document.createElement("div");
  const state = EditorState.create({
    doc,
    extensions: [markdown({ base: markdownLanguage })],
    selection,
  });
  const view = new EditorView({ state, parent });
  return { view, parent };
}

describe("rangeOverlaps", () => {
  it("detects overlapping ranges", () => {
    expect(rangeOverlaps(0, 5, 3, 8)).toBe(true);
  });

  it("treats touching ranges as non-overlapping", () => {
    expect(rangeOverlaps(0, 5, 5, 10)).toBe(false);
  });
});

describe("wordBoundsInDoc", () => {
  it("returns the word under the cursor", () => {
    expect(wordBoundsInDoc("hello *Agricole* world", 8)).toEqual({
      from: 7,
      to: 15,
    });
  });

  it("returns an empty range when there is no word", () => {
    expect(wordBoundsInDoc("***", 1)).toEqual({ from: 1, to: 1 });
  });
});

describe("wrapRangeWithMarkers", () => {
  it("wraps the selected span with markers", () => {
    expect(wrapRangeWithMarkers("Agricole", 0, 8, "**")).toEqual({
      text: "**Agricole**",
      selectionFrom: 2,
      selectionTo: 10,
    });
  });
});

describe("unwrapInlineMarkers", () => {
  it("removes opening and closing markers", () => {
    expect(unwrapInlineMarkers("**Agricole**", 0, 2, 10, 12)).toEqual({
      text: "Agricole",
      selectionFrom: 0,
      selectionTo: 8,
    });
  });
});

describe("toggleBold and toggleItalic", () => {
  it("wraps plain text in emphasis markers", () => {
    const { view, parent } = gfmView("Agricole", EditorSelection.range(0, 8));
    try {
      expect(
        toggleBold({ state: view.state, dispatch: view.dispatch.bind(view) }),
      ).toBe(true);
      expect(view.state.doc.toString()).toBe("**Agricole**");
    } finally {
      view.destroy();
      parent.remove();
    }
  });

  it("unwraps existing emphasis when toggled again", () => {
    const { view, parent } = gfmView(
      "*italic*",
      EditorSelection.range(1, 7),
    );
    try {
      expect(
        toggleItalic({ state: view.state, dispatch: view.dispatch.bind(view) }),
      ).toBe(true);
      expect(view.state.doc.toString()).toBe("italic");
    } finally {
      view.destroy();
      parent.remove();
    }
  });

  it("returns false when the selection is empty with no word", () => {
    const { view, parent } = gfmView("***", EditorSelection.cursor(1));
    try {
      expect(
        toggleBold({ state: view.state, dispatch: view.dispatch.bind(view) }),
      ).toBe(false);
    } finally {
      view.destroy();
      parent.remove();
    }
  });
});

describe("clipboard helpers", () => {
  it("refuses copy when nothing is selected", () => {
    const { view, parent } = gfmView("text", EditorSelection.cursor(0));
    try {
      expect(copyToClipboard(view)).toBe(false);
    } finally {
      view.destroy();
      parent.remove();
    }
  });

  it("copies the selected range", () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal("navigator", { clipboard: { writeText, readText: vi.fn() } });
    const { view, parent } = gfmView("hello", EditorSelection.range(0, 5));
    try {
      expect(copyToClipboard(view)).toBe(true);
      expect(writeText).toHaveBeenCalledWith("hello");
    } finally {
      view.destroy();
      parent.remove();
      vi.unstubAllGlobals();
    }
  });

  it("cuts the selected range after the clipboard write succeeds", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal("navigator", { clipboard: { writeText, readText: vi.fn() } });
    const { view, parent } = gfmView("hello", EditorSelection.range(0, 5));
    try {
      expect(cutToClipboard(view)).toBe(true);
      await vi.waitFor(() => expect(view.state.doc.toString()).toBe(""));
    } finally {
      view.destroy();
      parent.remove();
      vi.unstubAllGlobals();
    }
  });

  it("pastes clipboard text at the selection", async () => {
    const readText = vi.fn().mockResolvedValue(" world");
    vi.stubGlobal("navigator", {
      clipboard: { writeText: vi.fn(), readText },
    });
    const { view, parent } = gfmView("hello", EditorSelection.cursor(5));
    try {
      expect(pasteFromClipboard(view)).toBe(true);
      await vi.waitFor(() => expect(view.state.doc.toString()).toBe("hello world"));
    } finally {
      view.destroy();
      parent.remove();
      vi.unstubAllGlobals();
    }
  });

  it("ignores an empty clipboard when pasting", async () => {
    const readText = vi.fn().mockResolvedValue("");
    vi.stubGlobal("navigator", {
      clipboard: { writeText: vi.fn(), readText },
    });
    const { view, parent } = gfmView("hello", EditorSelection.cursor(5));
    try {
      pasteFromClipboard(view);
      await Promise.resolve();
      expect(view.state.doc.toString()).toBe("hello");
    } finally {
      view.destroy();
      parent.remove();
      vi.unstubAllGlobals();
    }
  });
});
