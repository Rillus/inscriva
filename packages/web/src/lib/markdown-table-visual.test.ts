import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import { syntaxTree } from "@codemirror/language";
import { EditorSelection, EditorState } from "@codemirror/state";
import { markdown, markdownLanguage } from "@codemirror/lang-markdown";
import { EditorView } from "@codemirror/view";
import {
  clearMarkdownTableSource,
  markdownTableVisual,
  setMarkdownTableSource,
  tableVisualModeFacet,
} from "./markdown-table-visual.js";

const pipeTable = `| Name | Qty |
| :--- | --: |
| Tea | 2 |
| Milk | 1 |
`;

function tableView(
  doc: string,
  visual: boolean,
  selection = EditorSelection.cursor(0),
) {
  const parent = document.createElement("div");
  document.body.appendChild(parent);
  const state = EditorState.create({
    doc,
    selection,
    extensions: [
      markdown({ base: markdownLanguage }),
      tableVisualModeFacet.of(visual),
      markdownTableVisual(),
    ],
  });
  const view = new EditorView({ state, parent });
  return { view, parent };
}

function tableRange(state: EditorState): { from: number; to: number } {
  let range: { from: number; to: number } | null = null;
  syntaxTree(state).iterate({
    enter(node) {
      if (node.name === "Table") range = { from: node.from, to: node.to };
    },
  });
  if (!range) throw new Error("expected a GFM Table node");
  return range;
}

describe("markdown table visual mode", () => {
  beforeEach(() => {
    vi.spyOn(EditorView.prototype, "focus").mockImplementation(() => {});
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue({
      top: 0,
      left: 0,
      right: 100,
      bottom: 40,
      width: 100,
      height: 40,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    } as DOMRect);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("does not replace tables when visual mode is off", () => {
    const { view, parent } = tableView(pipeTable, false);
    try {
      expect(parent.querySelector(".cm-md-table-html")).toBeNull();
    } finally {
      view.destroy();
      parent.remove();
    }
  });

  it("renders an HTML grid for a GFM pipe table when visual mode is on", () => {
    const { view, parent } = tableView(pipeTable, true);
    try {
      const table = parent.querySelector("table.cm-md-table-html");
      expect(table).not.toBeNull();
      const headers = [...table!.querySelectorAll("thead th")].map((th) => th.textContent);
      expect(headers).toEqual(["Name", "Qty"]);
      const body = [...table!.querySelectorAll("tbody tr")].map((tr) =>
        [...tr.querySelectorAll("td")].map((td) => td.textContent),
      );
      expect(body).toEqual([
        ["Tea", "2"],
        ["Milk", "1"],
      ]);
    } finally {
      view.destroy();
      parent.remove();
    }
  });

  it("switches to raw markdown editing for one table via setMarkdownTableSource", async () => {
    const { view, parent } = tableView(pipeTable, true);
    try {
      const { from, to } = tableRange(view.state);
      setMarkdownTableSource(view, from, to);
      expect(view.state.selection.main.anchor).toBe(from);
      await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
      expect(parent.querySelector("table.cm-md-table-html")).toBeNull();
      expect(view.state.sliceDoc(from, to)).toContain("| Name |");
    } finally {
      view.destroy();
      parent.remove();
    }
  });

  it("returns to the visual grid when raw mode is cleared", async () => {
    const { view, parent } = tableView(pipeTable, true);
    try {
      const { from, to } = tableRange(view.state);
      setMarkdownTableSource(view, from, to);
      await new Promise<void>((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
      );
      clearMarkdownTableSource(view);
      await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
      expect(parent.querySelector("table.cm-md-table-html")).not.toBeNull();
    } finally {
      view.destroy();
      parent.remove();
    }
  });

  it("syncs cell edits back into the document markdown", async () => {
    vi.useFakeTimers();
    const { view, parent } = tableView(pipeTable, true);
    try {
      const cell = parent.querySelector("tbody tr td") as HTMLTableCellElement;
      expect(cell).not.toBeNull();
      cell.textContent = "Coffee";
      cell.dispatchEvent(new InputEvent("input", { bubbles: true }));
      await vi.advanceTimersByTimeAsync(200);
      const doc = view.state.doc.toString();
      expect(doc).toContain("Coffee");
      expect(doc).not.toContain("| Tea |");
    } finally {
      view.destroy();
      parent.remove();
      vi.useRealTimers();
    }
  });

  it("hides the raw-table floater when the selection leaves the table range", async () => {
    const doc = `${pipeTable}\n\nAfter the table.`;
    const { view, parent } = tableView(doc, true, EditorSelection.cursor(0));
    try {
      const { from, to } = tableRange(view.state);
      setMarkdownTableSource(view, from, to);
      await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
      const afterTable = doc.indexOf("After");
      view.dispatch({
        selection: { anchor: afterTable },
      });
      await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
      const float = view.scrollDOM.querySelector(".cm-md-table-raw-float") as HTMLElement;
      expect(float.hidden).toBe(true);
    } finally {
      view.destroy();
      parent.remove();
    }
  });
});