import { describe, expect, it } from "vitest";
import { EditorState, EditorSelection } from "@codemirror/state";
import { markdown, markdownLanguage } from "@codemirror/lang-markdown";
import {
  headingLevel,
  headingTitleStart,
  inlineMarkRangesForSpan,
  isInCodeContext,
  syntaxNodeAtSpan,
} from "./markdown-syntax.js";

function gfmState(doc: string) {
  return EditorState.create({
    doc,
    extensions: [markdown({ base: markdownLanguage })],
    selection: EditorSelection.cursor(0),
  });
}

describe("headingTitleStart", () => {
  it("skips a single space after hash marks", () => {
    expect(headingTitleStart("# Title", 1, 7)).toBe(2);
  });

  it("skips multiple spaces and tabs", () => {
    expect(headingTitleStart("##  \tSub", 2, 8)).toBe(5);
  });

  it("returns mark end when there is no whitespace", () => {
    expect(headingTitleStart("###", 3, 3)).toBe(3);
  });
});

describe("headingLevel", () => {
  it("parses ATX and Setext heading node names", () => {
    expect(headingLevel("ATXHeading1")).toBe(1);
    expect(headingLevel("ATXHeading6")).toBe(6);
    expect(headingLevel("SetextHeading1")).toBe(1);
    expect(headingLevel("SetextHeading2")).toBe(2);
  });

  it("returns null for unrelated syntax nodes", () => {
    expect(headingLevel("Paragraph")).toBeNull();
    expect(headingLevel("ATXHeading")).toBeNull();
  });
});

describe("syntaxNodeAtSpan", () => {
  it("returns null when the span does not match the requested node", () => {
    const state = gfmState("*italic*");
    expect(syntaxNodeAtSpan(state, 0, 8, "StrongEmphasis")).toBeNull();
  });
});

describe("inlineMarkRangesForSpan", () => {
  it("returns mark ranges for emphasis spans", () => {
    const state = gfmState("*italic*");
    const ranges = inlineMarkRangesForSpan(state, 0, 8, "Emphasis");
    expect(ranges?.contentFrom).toBe(1);
    expect(ranges?.contentTo).toBe(7);
  });

  it("returns null when the span is not emphasis", () => {
    const state = gfmState("plain");
    expect(
      inlineMarkRangesForSpan(state, 0, 5, "Emphasis"),
    ).toBeNull();
  });
});

describe("isInCodeContext", () => {
  it("is true inside fenced and inline code", () => {
    const fenced = gfmState("```\ncode\n```\n\nafter");
    const fencePos = fenced.doc.line(2).from + 1;
    expect(isInCodeContext(fenced, fencePos)).toBe(true);
    expect(isInCodeContext(fenced, fenced.doc.length - 1)).toBe(false);

    const inline = gfmState("use `code` here");
    const tickPos = inline.doc.toString().indexOf("code") + 1;
    expect(isInCodeContext(inline, tickPos)).toBe(true);
  });
});