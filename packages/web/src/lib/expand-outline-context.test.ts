import { describe, expect, it } from "vitest";
import { formatExpandOutlineContext } from "./expand-outline-context.js";

describe("formatExpandOutlineContext", () => {
  it("includes format guide and chapter beat", () => {
    const text = formatExpandOutlineContext({
      entry: {
        key: "Ch01",
        title: "Breakfast",
        storyQuestion: "Who is Cole?",
        scenes: ["Morning rush"],
        mustInclude: [],
        notList: [],
        continuity: [],
        body: "Notes",
      },
    });
    expect(text).toContain("## Story question");
    expect(text).toContain("Who is Cole?");
    expect(text).toContain("Ch01");
  });

  it("appends an existing chapter outline when one is provided", () => {
    const text = formatExpandOutlineContext({
      entry: {
        key: "Ch02",
        title: "Lunch",
        storyQuestion: "Where next?",
        scenes: [],
        mustInclude: [],
        notList: [],
        continuity: [],
        body: "",
      },
      existingChapterOutline: "Scene: café argument",
    });
    expect(text).toContain("**Existing chapter outline");
    expect(text).toContain("Scene: café argument");
  });

  it("ignores a blank existing chapter outline", () => {
    const without = formatExpandOutlineContext({
      entry: {
        key: "Ch01",
        title: "Breakfast",
        storyQuestion: "Who?",
        scenes: [],
        mustInclude: [],
        notList: [],
        continuity: [],
        body: "",
      },
    });
    const withWhitespace = formatExpandOutlineContext({
      entry: {
        key: "Ch01",
        title: "Breakfast",
        storyQuestion: "Who?",
        scenes: [],
        mustInclude: [],
        notList: [],
        continuity: [],
        body: "",
      },
      existingChapterOutline: "   \n  ",
    });
    expect(withWhitespace).toBe(without);
  });
});
