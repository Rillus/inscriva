import { describe, expect, it } from "vitest";
import { EditorState, EditorSelection } from "@codemirror/state";
import { EditorView } from "@codemirror/view";
import { isAtSentenceEnd } from "./sentence-bounds.js";
import {
  closeWriteWithAi,
  configureWriteWithAi,
  writeWithAiExtension,
  writeWithAiField,
  type WriteWithAiGenerate,
  type WriteWithAiGenerateContext,
} from "./write-with-ai.js";

function stateWithSelection(doc: string, from: number, to: number) {
  return EditorState.create({
    doc,
    selection: EditorSelection.range(from, to),
    extensions: [
      writeWithAiExtension(),
      configureWriteWithAi({
        enabled: true,
        generate: async function* () {
          yield "continued.";
        },
      }),
    ],
  });
}

function stateWithCaret(doc: string, pos: number) {
  return stateWithSelection(doc, pos, pos);
}

async function flushWriteWithAiSync(): Promise<void> {
  await new Promise<void>((resolve) => {
    requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
  });
}

function mockCoordsAtPos(view: EditorView): void {
  view.coordsAtPos = () => ({
    left: 0,
    top: 0,
    right: 80,
    bottom: 16,
    width: 80,
    height: 16,
  });
}

function generatorFrom(chunks: string[]): WriteWithAiGenerate {
  return async function* () {
    for (const chunk of chunks) yield chunk;
  };
}

async function openPromptPanel(view: EditorView): Promise<void> {
  mockCoordsAtPos(view);
  view.dispatch({ selection: view.state.selection });
  await flushWriteWithAiSync();
  const btn = view.scrollDOM.querySelector<HTMLButtonElement>(
    ".cm-write-with-ai-btn",
  );
  expect(btn).not.toBeNull();
  btn!.click();
  await flushWriteWithAiSync();
  expect(view.state.field(writeWithAiField)?.phase).toBe("prompt");
}

async function submitPrompt(view: EditorView, value: string): Promise<void> {
  const input = view.scrollDOM.querySelector<HTMLInputElement>(
    ".cm-write-with-ai-prompt",
  );
  expect(input).not.toBeNull();
  input!.value = value;
  view.scrollDOM
    .querySelector<HTMLButtonElement>(".cm-write-with-ai-submit")!
    .click();
  await flushWriteWithAiSync();
  await new Promise<void>((r) => setTimeout(r, 0));
  await flushWriteWithAiSync();
}

describe("writeWithAiExtension", () => {
  it("shows an offer when the caret is at a sentence end", async () => {
    const doc = "The rain stopped.";
    const state = stateWithCaret(doc, doc.length);
    expect(isAtSentenceEnd(doc, doc.length)).toBe(true);

    const parent = document.createElement("div");
    const view = new EditorView({ state, parent });
    view.dispatch({ selection: { anchor: doc.length } });
    await flushWriteWithAiSync();

    expect(view.state.field(writeWithAiField)).toMatchObject({
      phase: "offer",
      anchor: { kind: "continue", to: doc.length },
    });

    view.destroy();
    parent.remove();
  });

  it("shows an offer for a non-empty selection", async () => {
    const doc = "The rain stopped.";
    const parent = document.createElement("div");
    const view = new EditorView({
      state: stateWithSelection(doc, 0, 8),
      parent,
    });
    await flushWriteWithAiSync();

    expect(view.state.field(writeWithAiField)).toMatchObject({
      phase: "offer",
      anchor: { kind: "selection", from: 0, to: 8, text: "The rain" },
    });

    view.destroy();
    parent.remove();
  });

  it("clears the offer when the caret leaves the sentence end", async () => {
    const doc = "The rain stopped.";
    const parent = document.createElement("div");
    const view = new EditorView({
      state: stateWithCaret(doc, doc.length),
      parent,
    });
    await flushWriteWithAiSync();

    view.dispatch({ selection: { anchor: 3 } });
    await flushWriteWithAiSync();
    expect(view.state.field(writeWithAiField)).toBeNull();

    view.destroy();
    parent.remove();
  });

  it("closes via closeWriteWithAi", async () => {
    const doc = "The rain stopped.";
    const parent = document.createElement("div");
    const view = new EditorView({
      state: stateWithCaret(doc, doc.length),
      parent,
    });
    mockCoordsAtPos(view);
    await flushWriteWithAiSync();
    expect(view.state.field(writeWithAiField)).not.toBeNull();

    closeWriteWithAi(view);
    expect(view.state.field(writeWithAiField)).toBeNull();

    view.destroy();
    parent.remove();
  });

  it("inserts continued prose after a prompt at a sentence end", async () => {
    const doc = "The rain stopped.";
    const parent = document.createElement("div");
    const view = new EditorView({
      state: EditorState.create({
        doc,
        selection: EditorSelection.cursor(doc.length),
        extensions: [
          writeWithAiExtension(),
          configureWriteWithAi({
            enabled: true,
            generate: generatorFrom(["The sun came out."]),
          }),
        ],
      }),
      parent,
    });

    await openPromptPanel(view);
    await submitPrompt(view, "sunny aftermath");

    expect(view.state.doc.toString()).toBe(
      "The rain stopped. The sun came out.",
    );

    view.destroy();
    parent.remove();
  });

  it("replaces a selection when expanding with AI", async () => {
    const doc = "The rain stopped.";
    let captured: WriteWithAiGenerateContext | null = null;
    const generate: WriteWithAiGenerate = async function* (ctx) {
      captured = ctx;
      yield "Heavy rain fell.";
    };
    const parent = document.createElement("div");
    const view = new EditorView({
      state: EditorState.create({
        doc,
        selection: EditorSelection.range(0, 8),
        extensions: [
          writeWithAiExtension(),
          configureWriteWithAi({
            enabled: true,
            generate,
          }),
        ],
      }),
      parent,
    });

    await openPromptPanel(view);
    const expandRadio = view.scrollDOM.querySelector<HTMLInputElement>(
      'input[name="write-with-ai-intent"][value="expand"]',
    );
    expect(expandRadio).not.toBeNull();
    expandRadio!.checked = true;
    expandRadio!.dispatchEvent(new Event("change", { bubbles: true }));
    await submitPrompt(view, "");

    expect(captured).toMatchObject({
      kind: "expand",
      from: 0,
      to: 8,
      text: "The rain",
    });
    expect(view.state.doc.toString()).toBe("Heavy rain fell. stopped.");
    expect(view.state.field(writeWithAiField)).toBeNull();

    view.destroy();
    parent.remove();
  });

  it("dismisses continue when the author leaves the instruction empty", async () => {
    const doc = "The rain stopped.";
    const parent = document.createElement("div");
    const view = new EditorView({
      state: stateWithCaret(doc, doc.length),
      parent,
    });

    await openPromptPanel(view);
    await submitPrompt(view, "   ");

    expect(view.state.doc.toString()).toBe(doc);
    expect(view.state.field(writeWithAiField)).toBeNull();

    view.destroy();
    parent.remove();
  });

  it("shows an error panel when generation fails", async () => {
    const doc = "The rain stopped.";
    const fail: WriteWithAiGenerate = () => {
      async function* gen() {
        throw new Error("No API key configured for openai");
        yield "";
      }
      return gen();
    };
    const parent = document.createElement("div");
    const view = new EditorView({
      state: EditorState.create({
        doc,
        selection: EditorSelection.cursor(doc.length),
        extensions: [
          writeWithAiExtension(),
          configureWriteWithAi({ enabled: true, generate: fail }),
        ],
      }),
      parent,
    });

    await openPromptPanel(view);
    await submitPrompt(view, "continue the scene");

    mockCoordsAtPos(view);
    view.dispatch({ selection: view.state.selection });
    await flushWriteWithAiSync();

    const field = view.state.field(writeWithAiField);
    expect(field?.phase).toBe("error");
    expect(field?.error?.title).toMatch(/API key/i);
    expect(view.scrollDOM.querySelector(".llm-error-panel")).not.toBeNull();

    view.destroy();
    parent.remove();
  });

  it("does not offer AI when the feature is disabled", async () => {
    const doc = "The rain stopped.";
    const parent = document.createElement("div");
    const view = new EditorView({
      state: EditorState.create({
        doc,
        selection: EditorSelection.cursor(doc.length),
        extensions: [
          writeWithAiExtension(),
          configureWriteWithAi({ enabled: false, generate: null }),
        ],
      }),
      parent,
    });
    mockCoordsAtPos(view);
    await flushWriteWithAiSync();
    expect(view.state.field(writeWithAiField)).toBeNull();

    view.destroy();
    parent.remove();
  });
});
