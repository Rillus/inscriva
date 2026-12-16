import { afterEach, describe, expect, it, vi } from "vitest";
import { fetchLlmPreview } from "./llm-preview.js";

describe("fetchLlmPreview", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("returns assembled context on success", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({
        ok: true,
        json: async () => ({
          context: { system: "sys", user: "user", sources: [] },
        }),
      })),
    );
    const ctx = await fetchLlmPreview({
      taskId: "brainstorm",
      provider: "openai",
      model: "gpt-4o-mini",
      bookId: "b",
      userInitiated: true,
    });
    expect(ctx?.user).toBe("user");
  });

  it("returns null when the bridge is offline", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => ({ ok: false })));
    const ctx = await fetchLlmPreview({
      taskId: "brainstorm",
      provider: "openai",
      model: "gpt-4o-mini",
      bookId: "b",
      userInitiated: true,
    });
    expect(ctx).toBeNull();
  });

  it("returns null when the preview request throws", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new Error("network down");
      }),
    );
    const ctx = await fetchLlmPreview({
      taskId: "brainstorm",
      provider: "openai",
      model: "gpt-4o-mini",
      bookId: "b",
      userInitiated: true,
    });
    expect(ctx).toBeNull();
  });
});
