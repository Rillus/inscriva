import { describe, expect, it } from "vitest";
import {
  applyWriteWithAiToContent,
  pendingRangeAfterApply,
  resolveGenerateKind,
  runWriteWithAi,
  type WriteWithAiRunResult,
} from "./write-with-ai-runner.js";
import type { WriteWithAiGenerate, WriteWithAiGenerateContext } from "./write-with-ai.js";

const GOOGLE_429 = `[{
  "error": {
    "code": 429,
    "message": "Quota exceeded",
    "status": "RESOURCE_EXHAUSTED"
  }
}]`;

const baseContext: WriteWithAiGenerateContext = {
  kind: "expand",
  from: 0,
  to: 5,
  text: "Hello",
  prompt: "",
};

function generatorFrom(
  chunks: string[] | (() => AsyncIterable<string>),
): WriteWithAiGenerate {
  if (typeof chunks === "function") return () => chunks();
  return async function* () {
    for (const chunk of chunks) yield chunk;
  };
}

describe("runWriteWithAi", () => {
  it("returns trimmed prose when streaming succeeds", async () => {
    const result = await runWriteWithAi(
      generatorFrom(["  New line.  "]),
      baseContext,
    );
    expect(result).toEqual({ ok: true, text: "New line." });
  });

  it("maps generator failures to interpreted errors", async () => {
    const generate: WriteWithAiGenerate = () => {
      async function* fail() {
        throw new Error("No API key configured for openai");
        yield "";
      }
      return fail();
    };
    const result = await runWriteWithAi(generate, baseContext);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.title).toMatch(/API key/i);
    }
  });

  it("treats whitespace-only output as a failure", async () => {
    const result = await runWriteWithAi(generatorFrom(["   \n  "]), baseContext);
    expect(result).toEqual({
      ok: false,
      error: {
        title: "No text returned",
        summary: "The model did not return any prose.",
        hint: "Try again with a clearer instruction.",
      },
    } satisfies WriteWithAiRunResult);
  });

  it("detects provider errors embedded in streamed text", async () => {
    const result = await runWriteWithAi(generatorFrom([GOOGLE_429]), baseContext);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.title).toBe("Google Gemini quota exceeded");
    }
  });

  it("surfaces non-Error throws with a generic message", async () => {
    const generate: WriteWithAiGenerate = () => {
      async function* fail() {
        throw "offline";
        yield "";
      }
      return fail();
    };
    const result = await runWriteWithAi(generate, baseContext);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.summary).toMatch(/Try again/i);
    }
  });
});

describe("resolveGenerateKind", () => {
  it("keeps continue when the anchor is a cursor continuation", () => {
    expect(resolveGenerateKind("continue", "expand")).toBe("continue");
  });

  it("passes the user intent for selection anchors", () => {
    expect(resolveGenerateKind("selection", "rewrite")).toBe("rewrite");
  });
});

describe("applyWriteWithAiToContent", () => {
  it("replaces a selection with generated text", () => {
    expect(
      applyWriteWithAiToContent("Hello world", 0, 5, "Goodbye", "expand"),
    ).toBe("Goodbye world");
  });

  it("inserts after the cursor when continuing", () => {
    expect(
      applyWriteWithAiToContent("The rain stopped.", 17, 17, "Soon.", "continue"),
    ).toBe("The rain stopped. Soon.");
  });

  it("inserts a separating space when continue text abuts a word", () => {
    expect(
      applyWriteWithAiToContent("The rain", 8, 8, "fell", "continue"),
    ).toBe("The rain fell");
  });
});

describe("pendingRangeAfterApply", () => {
  it("returns the replaced selection span", () => {
    expect(
      pendingRangeAfterApply("Hello world", 0, 5, "Goodbye", "expand"),
    ).toEqual({ from: 0, to: 7 });
  });

  it("returns the inserted span after continue", () => {
    const content = "The rain stopped.";
    const insert = "Soon.";
    const applied = applyWriteWithAiToContent(content, 17, 17, insert, "continue");
    expect(pendingRangeAfterApply(content, 17, 17, insert, "continue")).toEqual({
      from: 18,
      to: 18 + insert.length,
    });
    expect(applied.slice(18, 18 + insert.length)).toBe(insert);
  });
});
