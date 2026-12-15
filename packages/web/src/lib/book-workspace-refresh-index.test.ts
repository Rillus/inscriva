import { describe, expect, it, vi } from "vitest";
import { BOOK_INDEX_PATH, parseBookIndex } from "@inscriva/indexer";
import { refreshBookIndex } from "./book-workspace.js";

describe("refreshBookIndex", () => {
  it("builds cast and book index from canon files and writes book-index.json", async () => {
    const outlinePath = "01 Outlines/Chapter Outlines/Ch01.md";
    const draftPath = "02 Drafts/Chapters/Ch01.md";
    const maraPath = "00 Canon/Character Bible/Mara.md";
    const writes = new Map<string, string>();
    const bridge = {
      listFiles: vi.fn(async () => [maraPath, "notes.txt"]),
      readFile: vi.fn(async (path: string) => {
        if (path === maraPath) {
          return "# Mara\n\nAlso known as: Mara Voss\n\nProtagonist.";
        }
        throw new Error(`unexpected read: ${path}`);
      }),
      writeFile: vi.fn(async (path: string, content: string) => {
        writes.set(path, content);
      }),
    };

    const index = await refreshBookIndex(bridge as never, {
      pairs: [
        {
          key: "Ch01",
          title: "Opening",
          outline: outlinePath,
          draft: draftPath,
        },
      ],
      draftContents: {
        [draftPath]: "Mara walked in.",
      },
      outlineContents: {
        [outlinePath]: "# Ch01\n\n## Status\nDrafting\n",
      },
    });

    expect(index.chapters).toHaveLength(1);
    expect(index.characters?.some((c) => c.name === "Mara")).toBe(true);
    expect(bridge.listFiles).toHaveBeenCalled();

    const raw = writes.get(BOOK_INDEX_PATH);
    expect(raw).toBeDefined();
    const persisted = parseBookIndex(raw!);
    expect(persisted).not.toBeNull();
    expect(persisted!.chapters[0]?.key).toBe("Ch01");
  });

  it("uses explicit canonPaths instead of listing files", async () => {
    const canonPath = "00 Canon/Places/Appledore.md";
    const writes = new Map<string, string>();
    const bridge = {
      listFiles: vi.fn(async () => {
        throw new Error("should not list when canonPaths provided");
      }),
      readFile: vi.fn(async (path: string) => {
        if (path === canonPath) return "# Appledore\n\nIsland setting.";
        throw new Error("missing");
      }),
      writeFile: vi.fn(async (path: string, content: string) => {
        writes.set(path, content);
      }),
    };

    await refreshBookIndex(bridge as never, {
      pairs: [],
      draftContents: {},
      outlineContents: {},
      canonPaths: [canonPath],
    });

    expect(bridge.listFiles).not.toHaveBeenCalled();
    expect(writes.has(BOOK_INDEX_PATH)).toBe(true);
  });
});