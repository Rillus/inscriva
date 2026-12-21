import { afterEach, describe, expect, it, vi } from "vitest";
import type { ProviderStatus } from "@inscriva/bridge";
import {
  DEFAULT_CUSTOM_BASE_URL,
  loadCustomBaseUrl,
  loadModelOverrides,
  loadPreferredProvider,
  missingLlmProviderMessage,
  modelForProvider,
  noApiKeyForProviderMessage,
  pickLlmProvider,
  providerBaseUrlFor,
  saveCustomBaseUrl,
  saveModelOverride,
  savePreferredProvider,
} from "./llm-settings.js";

describe("llm-settings", () => {
  afterEach(() => {
    localStorage.clear();
  });

  it("loads and saves model overrides", () => {
    expect(loadModelOverrides()).toEqual({});
    saveModelOverride("openai", "gpt-4.1");
    expect(loadModelOverrides()).toEqual({ openai: "gpt-4.1" });
    expect(modelForProvider("openai")).toBe("gpt-4.1");
  });

  it("falls back to package defaults when unset", () => {
    expect(modelForProvider("anthropic")).toContain("claude");
  });

  it("returns empty overrides for invalid JSON", () => {
    localStorage.setItem("inscriva.llm.models", "{not json");
    expect(loadModelOverrides()).toEqual({});
  });

  it("prefers the saved provider when it is configured", () => {
    savePreferredProvider("google");
    const statuses: ProviderStatus[] = [
      { provider: "openai", configured: true },
      { provider: "google", configured: true },
    ];
    expect(pickLlmProvider(statuses)).toBe("google");
  });

  it("falls back to the first configured provider", () => {
    const statuses: ProviderStatus[] = [
      { provider: "openai", configured: false },
      { provider: "google", configured: true },
    ];
    expect(pickLlmProvider(statuses)).toBe("google");
    expect(loadPreferredProvider()).toBeNull();
  });

  it("returns null when no provider is configured", () => {
    const statuses: ProviderStatus[] = [
      { provider: "openai", configured: false },
      { provider: "google", configured: false },
    ];
    expect(pickLlmProvider(statuses)).toBeNull();
  });

  it("ignores a saved preference that is not configured", () => {
    savePreferredProvider("anthropic");
    const statuses: ProviderStatus[] = [{ provider: "openai", configured: true }];
    expect(pickLlmProvider(statuses)).toBe("openai");
  });

  it("ignores an unknown value in provider storage", () => {
    localStorage.setItem("inscriva.llm.provider", "not-a-provider");
    expect(loadPreferredProvider()).toBeNull();
  });

  it("surfaces author-facing messages for missing keys", () => {
    expect(missingLlmProviderMessage()).toMatch(/Settings/);
    expect(noApiKeyForProviderMessage("openai")).toMatch(/OPENAI_API_KEY/);
    expect(noApiKeyForProviderMessage("anthropic")).toMatch(/ANTHROPIC_API_KEY/);
    expect(noApiKeyForProviderMessage("google")).toMatch(/GOOGLE_API_KEY/);
    expect(noApiKeyForProviderMessage("custom")).toMatch(/Ollama/);
  });

  it("returns the default custom base URL when unset or blank", () => {
    expect(loadCustomBaseUrl()).toBe(DEFAULT_CUSTOM_BASE_URL);
    localStorage.setItem("inscriva.llm.customBaseUrl", "  ");
    expect(loadCustomBaseUrl()).toBe(DEFAULT_CUSTOM_BASE_URL);
  });

  it("persists a trimmed custom base URL for the custom provider", () => {
    saveCustomBaseUrl("  http://localhost:9999/v1  ");
    expect(loadCustomBaseUrl()).toBe("http://localhost:9999/v1");
    expect(providerBaseUrlFor("custom")).toBe("http://localhost:9999/v1");
    expect(providerBaseUrlFor("openai")).toBeUndefined();
  });

  it("returns null when provider storage cannot be read", () => {
    const getItem = localStorage.getItem.bind(localStorage);
    vi.spyOn(Storage.prototype, "getItem").mockImplementation((key) => {
      if (key === "inscriva.llm.provider") throw new Error("storage blocked");
      return getItem(key);
    });
    expect(loadPreferredProvider()).toBeNull();
    vi.restoreAllMocks();
  });
});
