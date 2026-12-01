import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  RESPONSE_LENGTH_PRESETS,
  loadResponseLengthId,
  maxOutputTokensForLength,
  saveResponseLengthId,
  type ResponseLengthId,
} from "./llm-response-length.js";

describe("llm-response-length", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("defaults to medium when nothing is stored", () => {
    expect(loadResponseLengthId()).toBe("medium");
  });

  it.each<ResponseLengthId>(["short", "medium", "long"])(
    "round-trips preset %s",
    (id) => {
      saveResponseLengthId(id);
      expect(loadResponseLengthId()).toBe(id);
    },
  );

  it("ignores invalid stored values", () => {
    localStorage.setItem("inscriva.llm.responseLength", "huge");
    expect(loadResponseLengthId()).toBe("medium");
  });

  it("maps each preset id to maxOutputTokens", () => {
    for (const preset of RESPONSE_LENGTH_PRESETS) {
      expect(maxOutputTokensForLength(preset.id)).toBe(preset.maxOutputTokens);
    }
  });

  it("falls back to 1024 tokens for an unknown id at runtime", () => {
    expect(maxOutputTokensForLength("medium")).toBe(1024);
  });

  it("returns medium when localStorage throws on load", () => {
    const getItem = vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    expect(loadResponseLengthId()).toBe("medium");
    getItem.mockRestore();
  });
});