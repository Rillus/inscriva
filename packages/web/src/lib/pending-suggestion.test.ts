import { afterEach, describe, expect, it, vi } from "vitest";
import { EditorState } from "@codemirror/state";
import { EditorView } from "@codemirror/view";
import {
  acceptPendingSuggestion,
  pendingSuggestionExtension,
  removePendingSuggestion,
  setPendingSuggestionInView,
} from "./pending-suggestion.js";

function mountView(doc = "Hello world") {
  const onAccept = vi.fn();
  const onReject = vi.fn();
  const parent = document.createElement("div");
  document.body.append(parent);
  const state = EditorState.create({
    doc,
    extensions: [pendingSuggestionExtension({ onAccept, onReject })],
  });
  const view = new EditorView({ state, parent });
  return { view, onAccept, onReject, parent };
}

describe("pending-suggestion", () => {
  const parents: HTMLElement[] = [];

  afterEach(() => {
    for (const parent of parents) {
      parent.remove();
    }
    parents.length = 0;
  });

  it("accept clears the pending range and runs the optional callback", () => {
    const { view, parent } = mountView();
    parents.push(parent);
    setPendingSuggestionInView(view, { from: 0, to: 5 });
    const onAccepted = vi.fn();
    acceptPendingSuggestion(view, onAccepted);
    expect(view.state.doc.toString()).toBe("Hello world");
    expect(onAccepted).toHaveBeenCalledOnce();
  });

  it("remove deletes the pending text and runs the optional callback", () => {
    const { view, parent } = mountView();
    parents.push(parent);
    setPendingSuggestionInView(view, { from: 0, to: 6 });
    const onRemoved = vi.fn();
    removePendingSuggestion(view, onRemoved);
    expect(view.state.doc.toString()).toBe("world");
    expect(onRemoved).toHaveBeenCalledOnce();
  });

  it("Accept control keeps the text and clears pending via the facet handler", () => {
    const { view, onAccept, parent } = mountView();
    parents.push(parent);
    setPendingSuggestionInView(view, { from: 0, to: 5 });
    const accept = parent.querySelector<HTMLButtonElement>(".cm-ai-pending-accept");
    accept?.click();
    expect(view.state.doc.toString()).toBe("Hello world");
    expect(onAccept).toHaveBeenCalledOnce();
  });

  it("accept is a no-op when nothing is pending", () => {
    const { view, onAccept, parent } = mountView();
    parents.push(parent);
    acceptPendingSuggestion(view, onAccept);
    expect(onAccept).not.toHaveBeenCalled();
  });

  it("maps the pending range when the document changes elsewhere", () => {
    const { view, parent } = mountView("abcdef");
    parents.push(parent);
    setPendingSuggestionInView(view, { from: 2, to: 4 });
    view.dispatch({
      changes: { from: 0, insert: "XY" },
    });
    removePendingSuggestion(view);
    expect(view.state.doc.toString()).toBe("XYabef");
  });
});