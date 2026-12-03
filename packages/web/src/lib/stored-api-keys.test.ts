import { describe, expect, it, afterEach, vi } from "vitest";
import type { InscrivaBridge } from "@inscriva/bridge";
import {
  clearStoredApiKey,
  loadStoredApiKeys,
  saveStoredApiKey,
  syncStoredKeysToBridge,
  wrapBridgeWithStoredKeys,
} from "./stored-api-keys.js";

describe("stored-api-keys", () => {
  afterEach(() => {
    localStorage.clear();
  });

  it("returns empty object when storage is missing or corrupt", () => {
    expect(loadStoredApiKeys()).toEqual({});
    localStorage.setItem("inscriva.api.keys", "not-json");
    expect(loadStoredApiKeys()).toEqual({});
  });

  it("persists keys in localStorage and trims whitespace", () => {
    saveStoredApiKey("google", "  gemini-key  ");
    expect(loadStoredApiKeys()).toEqual({ google: "gemini-key" });
  });

  it("removes a provider key without dropping the rest", () => {
    saveStoredApiKey("google", "gemini-key");
    saveStoredApiKey("openai", "sk-test");
    clearStoredApiKey("google");
    expect(loadStoredApiKeys()).toEqual({ openai: "sk-test" });
  });

  it("syncs stored keys to the bridge on startup", async () => {
    saveStoredApiKey("google", "gemini-key");
    const setApiKey = vi.fn(async () => {});
    const bridge: Pick<InscrivaBridge, "setApiKey"> = { setApiKey };
    await syncStoredKeysToBridge(bridge as InscrivaBridge);
    expect(setApiKey).toHaveBeenCalledWith("google", "gemini-key");
  });

  it("keeps local keys when the bridge rejects sync", async () => {
    saveStoredApiKey("google", "gemini-key");
    const setApiKey = vi.fn(async () => {
      throw new Error("offline");
    });
    await syncStoredKeysToBridge({ setApiKey } as unknown as InscrivaBridge);
    expect(loadStoredApiKeys()).toEqual({ google: "gemini-key" });
  });

  it("reports configured when only local storage has a key", async () => {
    saveStoredApiKey("google", "gemini-key");
    const inner: Pick<InscrivaBridge, "listProviders" | "setApiKey" | "clearApiKey"> = {
      async listProviders() {
        return [
          { provider: "openai", configured: false },
          { provider: "anthropic", configured: false },
          { provider: "google", configured: false },
        ];
      },
      async setApiKey() {},
      async clearApiKey() {},
    };
    const wrapped = wrapBridgeWithStoredKeys(inner as InscrivaBridge);
    const statuses = await wrapped.listProviders();
    expect(statuses.find((p) => p.provider === "google")?.configured).toBe(true);
  });

  it("mirrors clearApiKey to local storage and forwards to the bridge", async () => {
    saveStoredApiKey("openai", "sk-test");
    const clearApiKey = vi.fn(async () => {});
    const inner = {
      async setApiKey() {},
      async clearApiKey() {},
      async listProviders() {
        return [];
      },
    };
    const wrapped = wrapBridgeWithStoredKeys(
      { ...inner, clearApiKey } as unknown as InscrivaBridge,
    );
    await wrapped.clearApiKey("openai");
    expect(clearApiKey).toHaveBeenCalledWith("openai");
    expect(loadStoredApiKeys()).toEqual({});
  });

  it("falls back to local storage when listProviders fails", async () => {
    saveStoredApiKey("anthropic", "sk-ant");
    const wrapped = wrapBridgeWithStoredKeys({
      async setApiKey() {},
      async clearApiKey() {},
      async listProviders() {
        throw new Error("unavailable");
      },
    } as unknown as InscrivaBridge);
    const statuses = await wrapped.listProviders();
    expect(statuses.find((p) => p.provider === "anthropic")?.configured).toBe(true);
  });

  it("does not persist keys for unknown providers", async () => {
    const setApiKey = vi.fn(async () => {});
    const wrapped = wrapBridgeWithStoredKeys({
      setApiKey,
      async clearApiKey() {},
      async listProviders() {
        return [];
      },
    } as unknown as InscrivaBridge);
    await wrapped.setApiKey("unknown-vendor", "secret");
    expect(setApiKey).toHaveBeenCalledWith("unknown-vendor", "secret");
    expect(loadStoredApiKeys()).toEqual({});
  });
});
