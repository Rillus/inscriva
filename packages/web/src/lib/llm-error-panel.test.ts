import { describe, expect, it, vi } from "vitest";
import { buildLlmErrorPanel } from "./llm-error-panel.js";
import type { InterpretedLlmError } from "./interpret-llm-error.js";

const baseError: InterpretedLlmError = {
  title: "Request failed",
  summary: "The model could not complete the request.",
};

describe("buildLlmErrorPanel", () => {
  it("renders title and summary", () => {
    const panel = buildLlmErrorPanel(baseError, () => {});
    expect(panel.querySelector(".llm-error-title")?.textContent).toBe(
      "Request failed",
    );
    expect(panel.querySelector(".llm-error-summary")?.textContent).toBe(
      "The model could not complete the request.",
    );
  });

  it("includes optional hint and technical details", () => {
    const panel = buildLlmErrorPanel(
      {
        ...baseError,
        hint: "Check Settings.",
        detail: '{"error":true}',
      },
      () => {},
    );
    expect(panel.querySelector(".llm-error-hint")?.textContent).toBe(
      "Check Settings.",
    );
    expect(panel.querySelector(".llm-error-details pre")?.textContent).toBe(
      '{"error":true}',
    );
  });

  it("calls onDismiss when Dismiss is clicked", () => {
    const onDismiss = vi.fn();
    const panel = buildLlmErrorPanel(baseError, onDismiss);
    const button = panel.querySelector<HTMLButtonElement>(".llm-error-dismiss");
    button?.click();
    expect(onDismiss).toHaveBeenCalledOnce();
  });
});