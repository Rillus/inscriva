import { describe, expect, it, vi } from "vitest";
import type { AlignmentReport } from "@inscriva/indexer";
import {
  BOOK_INDEX_PATH,
  CHAPTER_MAP_PATH,
  GOAL_CHECKS_PATH,
  WRITING_LOG_PATH,
  WRITING_SESSIONS_PATH,
  alignmentReportCachePath,
  alignmentReportExportPath,
  serialiseBookIndex,
} from "@inscriva/indexer";
import {
  appendClosedWritingSession,
  loadAlignmentReport,
  loadBookIndex,
  loadChapterMap,
  loadGoalChecks,
  loadPairsWithContents,
  parseChapterMap,
  persistAlignmentReport,
  saveChapterMap,
  saveGoalChecks,
  serialiseChapterMap,
} from "./book-workspace.js";

function sampleAlignmentReport(): AlignmentReport {
  return {
    chapterKey: "Ch01",
    generatedAt: "2026-01-01T00:00:00.000Z",
    wordCount: {
      draftWords: 120,
      target: null,
      status: "within",
    },
    plants: { unlinked: [] },
    scenes: { matched: ["Scene 1 — Opening"], missing: [], extra: [] },
    mustInclude: [],
    mustNot: [],
  };
}

describe("parseChapterMap", () => {
  it("returns overrides from valid JSON", () => {
    expect(
      parseChapterMap(
        '{"Ch01":{"draft":"02 Drafts/Chapters/Ch01.md"}}',
      ),
    ).toEqual({
      Ch01: { draft: "02 Drafts/Chapters/Ch01.md" },
    });
  });

  it("returns an empty object for invalid or non-object JSON", () => {
    expect(parseChapterMap("not json")).toEqual({});
    expect(parseChapterMap("[]")).toEqual({});
    expect(parseChapterMap("null")).toEqual({});
  });
});

describe("serialiseChapterMap", () => {
  it("pretty-prints JSON with a trailing newline", () => {
    expect(
      serialiseChapterMap({
        Ch01: { draft: "02 Drafts/Chapters/Ch01.md" },
      }),
    ).toBe('{\n  "Ch01": {\n    "draft": "02 Drafts/Chapters/Ch01.md"\n  }\n}\n');
  });
});

describe("chapter map and goal checks via bridge", () => {
  it("loads empty maps when files are missing", async () => {
    const bridge = {
      readFile: vi.fn(async () => {
        throw new Error("missing");
      }),
      writeFile: vi.fn(),
    };
    expect(await loadChapterMap(bridge as never)).toEqual({});
    expect(await loadGoalChecks(bridge as never)).toEqual({});
  });

  it("round-trips chapter map and goal checks", async () => {
    const files = new Map<string, string>();
    const bridge = {
      readFile: vi.fn(async (path: string) => {
        const value = files.get(path);
        if (value === undefined) throw new Error("missing");
        return value;
      }),
      writeFile: vi.fn(async (path: string, content: string) => {
        files.set(path, content);
      }),
    };

    const overrides = {
      Ch01: { draft: "02 Drafts/Chapters/Ch01-custom.md" },
    };
    await saveChapterMap(bridge as never, overrides);
    expect(await loadChapterMap(bridge as never)).toEqual(overrides);
    expect(files.get(CHAPTER_MAP_PATH)).toBe(serialiseChapterMap(overrides));

    await saveGoalChecks(bridge as never, { Ch01: { plantsLinked: true } });
    expect(await loadGoalChecks(bridge as never)).toEqual({
      Ch01: { plantsLinked: true },
    });
    expect(files.get(GOAL_CHECKS_PATH)).toContain("plantsLinked");
  });
});

describe("alignment report persistence", () => {
  it("writes cache and export paths then loads the cache", async () => {
    const writes: Record<string, string> = {};
    const bridge = {
      readFile: vi.fn(async (path: string) => {
        const cached = writes[alignmentReportCachePath("Ch01")];
        if (path === alignmentReportCachePath("Ch01") && cached) return cached;
        throw new Error("missing");
      }),
      writeFile: vi.fn(async (path: string, content: string) => {
        writes[path] = content;
      }),
    };
    const report = sampleAlignmentReport();

    await persistAlignmentReport(bridge as never, report);
    expect(writes[alignmentReportCachePath("Ch01")]).toContain("Ch01");
    expect(writes[alignmentReportExportPath("Ch01")]).toContain("Ch01");

    const loaded = await loadAlignmentReport(bridge as never, "Ch01");
    expect(loaded?.chapterKey).toBe("Ch01");
    expect(loaded?.wordCount.draftWords).toBe(120);
  });

  it("returns null when the cache file is absent or invalid", async () => {
    const bridge = {
      readFile: vi.fn(async () => {
        throw new Error("missing");
      }),
    };
    expect(await loadAlignmentReport(bridge as never, "Ch99")).toBeNull();

    const invalid = {
      readFile: vi.fn(async () => "not json"),
    };
    expect(await loadAlignmentReport(invalid as never, "Ch01")).toBeNull();
  });
});

describe("loadBookIndex", () => {
  it("parses a stored book index and returns null on failure", async () => {
    const index = {
      version: 1 as const,
      updatedAt: "2026-06-01T00:00:00.000Z",
      chapters: [],
    };
    const raw = serialiseBookIndex(index);
    const bridge = {
      readFile: vi.fn(async (path: string) => {
        if (path === BOOK_INDEX_PATH) return raw;
        throw new Error("missing");
      }),
    };
    expect(await loadBookIndex(bridge as never)).toEqual(index);

    const missing = { readFile: vi.fn(async () => { throw new Error("missing"); }) };
    expect(await loadBookIndex(missing as never)).toBeNull();
  });
});

describe("loadPairsWithContents", () => {
  it("loads outline and draft bodies for paired chapters", async () => {
    const outlinePath = "01 Outlines/Chapter Outlines/Ch01.md";
    const draftPath = "02 Drafts/Chapters/Ch01.md";
    const files: Record<string, string> = {
      [outlinePath]: "# Ch01 outline",
      [draftPath]: "Draft prose.",
    };
    const bridge = {
      readFile: vi.fn(async (path: string) => files[path] ?? ""),
    };

    const result = await loadPairsWithContents(
      bridge as never,
      [outlinePath, draftPath],
      {},
    );
    expect(result.outlineContents[outlinePath]).toBe("# Ch01 outline");
    expect(result.draftContents[draftPath]).toBe("Draft prose.");
    expect(result.pairs.some((p) => p.key === "Ch01" && p.draft === draftPath)).toBe(
      true,
    );
  });
});

describe("appendClosedWritingSession", () => {
  it("appends jsonl and markdown log rows, initialising the log header when needed", async () => {
    const files = new Map<string, string>();
    const bridge = {
      readFile: vi.fn(async (path: string) => {
        const value = files.get(path);
        if (value === undefined) throw new Error("missing");
        return value;
      }),
      writeFile: vi.fn(async (path: string, content: string) => {
        files.set(path, content);
      }),
    };

    await appendClosedWritingSession(
      bridge as never,
      {
        chapterKey: "Ch01",
        draftPath: "02 Drafts/Chapters/Ch01.md",
        wordsAtStart: 100,
        targetWords: 500,
        startedAt: "2026-05-22T10:00:00.000Z",
      },
      {
        wordsAtEnd: 280,
        activeSeconds: 600,
        endedAt: "2026-05-22T11:00:00.000Z",
      },
    );

    const sessions = files.get(WRITING_SESSIONS_PATH) ?? "";
    expect(sessions).toContain('"chapterKey":"Ch01"');
    const log = files.get(WRITING_LOG_PATH) ?? "";
    expect(log).toContain("| Date | Chapter | Words added | Target | Active time |");
    expect(log).toContain("Ch01");
    expect(log).toContain("180");
  });

  it("replaces a corrupted writing log with the standard header", async () => {
    const files = new Map<string, string>([
      [WRITING_LOG_PATH, "Old log without table header\n"],
    ]);
    const bridge = {
      readFile: vi.fn(async (path: string) => {
        const value = files.get(path);
        if (value === undefined) throw new Error("missing");
        return value;
      }),
      writeFile: vi.fn(async (path: string, content: string) => {
        files.set(path, content);
      }),
    };

    await appendClosedWritingSession(
      bridge as never,
      {
        chapterKey: "Ch02",
        draftPath: "02 Drafts/Chapters/Ch02.md",
        wordsAtStart: 0,
        startedAt: "2026-05-22T12:00:00.000Z",
      },
      { wordsAtEnd: 50, activeSeconds: 120 },
    );

    const log = files.get(WRITING_LOG_PATH) ?? "";
    expect(log).toContain("| Date | Chapter | Words added | Target | Active time |");
    expect(log).toContain("Ch02");
  });
});