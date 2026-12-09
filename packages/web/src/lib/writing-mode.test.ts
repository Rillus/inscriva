import { describe, expect, it, vi, afterEach } from "vitest";
import {
  detectWritingMode,
  requiresLocalApp,
  writingModeLabel,
} from "./writing-mode.js";

describe("writing-mode", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("detects static web when not Tauri and bridge health fails", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("offline")));
    await expect(detectWritingMode("http://127.0.0.1:3847")).resolves.toBe(
      "static-web",
    );
  });

  it("detects dev-bridge when health succeeds", async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true } as Response);
    vi.stubGlobal("fetch", fetchMock);
    await expect(detectWritingMode("http://127.0.0.1:3847/")).resolves.toBe(
      "dev-bridge",
    );
    expect(fetchMock).toHaveBeenCalledWith(
      "http://127.0.0.1:3847/health",
      expect.objectContaining({ signal: expect.any(AbortSignal) }),
    );
  });

  it("detects static web when health responds with a non-OK status", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({ ok: false } as Response),
    );
    await expect(detectWritingMode("http://127.0.0.1:3847")).resolves.toBe(
      "static-web",
    );
  });

  it("detects native when running inside a Tauri shell", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const tauriWindow = window as Window & { __TAURI__?: object };
    const hadTauri = "__TAURI__" in tauriWindow;
    const previous = tauriWindow.__TAURI__;
    tauriWindow.__TAURI__ = {};
    try {
      await expect(detectWritingMode()).resolves.toBe("native");
      expect(fetchMock).not.toHaveBeenCalled();
    } finally {
      if (hadTauri) tauriWindow.__TAURI__ = previous;
      else delete tauriWindow.__TAURI__;
    }
  });

  it("requires local app only on static web", () => {
    expect(requiresLocalApp("static-web")).toBe(true);
    expect(requiresLocalApp("native")).toBe(false);
    expect(requiresLocalApp("dev-bridge")).toBe(false);
  });

  it("labels each writing mode for the UI", () => {
    expect(writingModeLabel("native")).toBe("Desktop app");
    expect(writingModeLabel("dev-bridge")).toBe("Local dev bridge");
    expect(writingModeLabel("static-web")).toBe("Web demo");
  });
});
