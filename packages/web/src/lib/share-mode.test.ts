import { describe, expect, it } from "vitest";
import { isShareMode, shareModeSearch, withShareMode } from "./share-mode.js";

describe("share-mode", () => {
  it("detects share and readOnly query params", () => {
    expect(isShareMode("?share=1")).toBe(true);
    expect(isShareMode("?readOnly=1")).toBe(true);
    expect(isShareMode("?demo=1")).toBe(false);
    expect(isShareMode("demo=1")).toBe(false);
  });

  it("builds share search string", () => {
    expect(shareModeSearch()).toBe("?share=1");
  });

  it("adds share=1 while preserving other query params", () => {
    expect(withShareMode("")).toBe("?share=1");
    expect(withShareMode("?demo=1")).toBe("?demo=1&share=1");
    expect(withShareMode("demo=1&chapter=2")).toBe("?demo=1&chapter=2&share=1");
    expect(withShareMode("?share=0")).toBe("?share=1");
  });
});
