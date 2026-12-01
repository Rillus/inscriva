import { afterEach, describe, expect, it, vi } from "vitest";
import { createMockBridge } from "@inscriva/bridge";
import { createMockBook } from "./mock-book.js";
import {
  fixtureBookPath,
  loadCapabilities,
  resolveBridge,
} from "./bridge-client.js";

describe("bridge-client", () => {
  afterEach(() => {
    if (typeof window !== "undefined") {
      delete window.inscrivaBridge;
      delete window.inscrivaElectron;
    }
    vi.unstubAllGlobals();
  });

  it("uses the Electron preload API when present", async () => {
    const listFiles = vi.fn(async () => ["electron.md"]);
    window.inscrivaElectron = {
      platform: "electron",
      book: {
        openBook: vi.fn(),
        listFiles,
        readFile: vi.fn(),
        writeFile: vi.fn(),
        renameFile: vi.fn(),
        deleteFile: vi.fn(),
        getRecents: vi.fn(async () => []),
        addRecent: vi.fn(),
        getBooksLibraryPath: vi.fn(async () => "/lib"),
        pickBookFolder: vi.fn(async () => null),
      },
    };
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new Error("should not fetch");
      }),
    );
    const { bridge } = await resolveBridge();
    expect(await bridge.listFiles()).toEqual(["electron.md"]);
    expect(listFiles).toHaveBeenCalled();
  });

  it("uses an already-installed bridge", async () => {
    const mock = createMockBridge(createMockBook());
    window.inscrivaBridge = mock;
    const { bridge, host } = await resolveBridge();
    expect(host).toBe("bridge");
    expect(await bridge.listFiles()).toEqual(await mock.listFiles());
  });

  it("falls back to mock book when dev bridge is offline", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new Error("ECONNREFUSED");
      }),
    );
    const { bridge, host } = await resolveBridge();
    expect(host).toBe("bridge");
    expect(await bridge.listFiles()).toContain("02 Drafts/Chapters/Ch01 - The Eighth A.md");
  });

  it("uses demo host flag when requested", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => ({ ok: false })));
    const { host } = await resolveBridge({ demo: true });
    expect(host).toBe("browser");
  });

  it("uses the dev HTTP bridge when health checks pass", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo) => {
        const path = String(input).replace("http://127.0.0.1:3847", "");
        if (path === "/health") {
          return new Response("ok");
        }
        if (path === "/book/files") {
          return new Response(JSON.stringify({ files: ["dev.md"] }));
        }
        return new Response("not found", { status: 404 });
      }),
    );
    const { bridge, host } = await resolveBridge();
    expect(host).toBe("bridge");
    expect(await bridge.listFiles()).toEqual(["dev.md"]);
  });

  it("loads capabilities from bridge or infers them", async () => {
    const mock = createMockBridge(createMockBook());
    const caps = await loadCapabilities(mock);
    expect(caps.gitPull).toBe(true);
  });

  it("exposes fixture book path from env", () => {
    expect(typeof fixtureBookPath()).toBe("string");
  });
});
