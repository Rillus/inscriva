import { describe, expect, it } from "vitest";
import { interpretLlmError, tryInterpretStreamedLlmError } from "./interpret-llm-error.js";

const GOOGLE_429 = `[{
  "error": {
    "code": 429,
    "message": "You exceeded your current quota, please check your plan and billing details.\\n* Quota exceeded for metric: generativelanguage.googleapis.com/generate_content_free_tier_requests, limit: 0, model: gemini-2.0-flash\\nPlease retry in 46.128002129s.",
    "status": "RESOURCE_EXHAUSTED"
  }
}]`;

describe("interpretLlmError", () => {
  it("explains Google Gemini quota errors in plain language", () => {
    const err = interpretLlmError(GOOGLE_429);
    expect(err.title).toBe("Google Gemini quota exceeded");
    expect(err.summary).toContain("gemini-2.0-flash");
    expect(err.hint).toMatch(/47 seconds/i);
    expect(err.retryAfterSeconds).toBe(47);
    expect(err.detail).toBe(GOOGLE_429);
  });

  it("explains missing API keys", () => {
    const err = interpretLlmError("No API key configured for openai");
    expect(err.title).toBe("API key missing");
    expect(err.hint).toContain("Settings");
  });

  it("detects streamed error JSON", () => {
    const err = tryInterpretStreamedLlmError(GOOGLE_429);
    expect(err?.title).toBe("Google Gemini quota exceeded");
  });

  it("returns null for normal prose", () => {
    expect(tryInterpretStreamedLlmError("She walked home.")).toBeNull();
  });

  it("handles an empty provider payload", () => {
    const err = interpretLlmError("   ");
    expect(err.title).toBe("AI request failed");
    expect(err.summary).toBe("Something went wrong. Try again.");
  });

  it("explains when no LLM provider is configured", () => {
    const err = interpretLlmError("No LLM API key configured for this workspace.");
    expect(err.title).toBe("No provider configured");
    expect(err.hint).toMatch(/Add an API key/);
  });

  it("explains rejected Google API keys", () => {
    const raw = JSON.stringify({
      error: {
        code: 403,
        message: "API key not valid. Please pass a valid API key.",
        status: "PERMISSION_DENIED",
      },
    });
    const err = interpretLlmError(raw);
    expect(err.title).toBe("Google API key rejected");
    expect(err.hint).toMatch(/Google AI Studio/);
  });

  it("summarises other Google errors", () => {
    const raw = JSON.stringify({
      error: {
        code: 400,
        message: "Model not found",
        status: "INVALID_ARGUMENT",
      },
    });
    const err = interpretLlmError(raw);
    expect(err.title).toBe("Google Gemini error");
    expect(err.summary).toBe("Model not found");
  });

  it("treats Google error envelopes with quota wording as Gemini quota", () => {
    const err = interpretLlmError(
      JSON.stringify({
        error: {
          message: "Your Google Gemini API quota is exhausted.",
        },
      }),
    );
    expect(err.title).toBe("Google Gemini quota exceeded");
  });

  it("maps unknown Google error codes to a generic Gemini title", () => {
    const err = interpretLlmError(
      JSON.stringify({
        error: {
          code: 500,
          message: "Internal error",
          status: "INTERNAL",
        },
      }),
    );
    expect(err.title).toBe("Google Gemini error");
    expect(err.summary).toBe("Internal error");
  });

  it("parses RESOURCE_EXHAUSTED mentioned outside JSON", () => {
    const err = interpretLlmError(
      "RESOURCE_EXHAUSTED: quota exceeded for generativelanguage.googleapis.com",
    );
    expect(err.title).toBe("Google Gemini quota exceeded");
  });

  it("truncates long unrecognised messages", () => {
    const long = "x".repeat(300);
    const err = interpretLlmError(long);
    expect(err.summary).toHaveLength(281);
    expect(err.summary.endsWith("…")).toBe(true);
    expect(err.detail).toBe(long);
  });

  it("returns null for streamed JSON without an error object", () => {
    expect(tryInterpretStreamedLlmError('{"data":"ok"}')).toBeNull();
  });

  it("returns null when streamed JSON does not match a known provider error", () => {
    expect(
      tryInterpretStreamedLlmError(
        JSON.stringify({ error: "string errors are not interpreted" }),
      ),
    ).toBeNull();
  });

  it("returns null for whitespace-only streamed payloads", () => {
    expect(tryInterpretStreamedLlmError("   ")).toBeNull();
  });

  it("explains OpenAI rate limits with retry hints", () => {
    const raw = JSON.stringify({
      error: {
        message: "Rate limit reached. Please retry in 12.5s.",
        code: "rate_limit_exceeded",
      },
    });
    const err = interpretLlmError(raw);
    expect(err.title).toBe("OpenAI rate limit");
    expect(err.summary).toContain("Too many requests");
    expect(err.hint).toMatch(/13 seconds/);
    expect(err.retryAfterSeconds).toBe(13);
  });

  it("explains OpenAI insufficient quota", () => {
    const raw = JSON.stringify({
      error: {
        type: "insufficient_quota",
        message: "You exceeded your current quota, please check your plan and billing details.",
      },
    });
    const err = interpretLlmError(raw);
    expect(err.title).toBe("OpenAI quota exceeded");
    expect(err.hint).toMatch(/platform\.openai\.com/);
  });

  it("explains Anthropic rate limiting", () => {
    const raw = JSON.stringify({
      error: {
        message: "rate limit exceeded. retry in 30s.",
      },
    });
    const err = interpretLlmError(raw);
    expect(err.title).toBe("Anthropic rate limit");
    expect(err.retryAfterSeconds).toBe(30);
  });

  it("summarises other Anthropic errors", () => {
    const raw = JSON.stringify({
      error: {
        message: "invalid x-api-key",
      },
    });
    const err = interpretLlmError(raw);
    expect(err.title).toBe("Anthropic error");
    expect(err.summary).toBe("invalid x-api-key");
  });

  function anthropicEnvelope(errorType: string, message: string, requestId = "req_test") {
    return JSON.stringify({
      type: "error",
      error: { type: errorType, message },
      request_id: requestId,
    });
  }

  it("classifies live Anthropic authentication_error envelopes", () => {
    const err = interpretLlmError(
      anthropicEnvelope("authentication_error", "invalid x-api-key"),
    );
    expect(err.title).toBe("Anthropic error");
    expect(err.summary).toBe("invalid x-api-key");
  });

  it("classifies Anthropic rate_limit_error by error.type without message keywords", () => {
    const err = interpretLlmError(
      anthropicEnvelope("rate_limit_error", "Too many requests."),
    );
    expect(err.title).toBe("Anthropic rate limit");
    expect(err.summary).toContain("throttling");
  });

  it("classifies Anthropic overloaded_error as rate limiting", () => {
    const err = interpretLlmError(
      anthropicEnvelope("overloaded_error", "Service is busy."),
    );
    expect(err.title).toBe("Anthropic rate limit");
  });

  it("does not misclassify Anthropic envelopes as OpenAI", () => {
    const err = interpretLlmError(
      anthropicEnvelope("permission_error", "Your API key does not have access."),
    );
    expect(err.title).not.toMatch(/OpenAI/);
    expect(err.title).toBe("Anthropic error");
  });

  it("classifies live OpenAI authentication_error bodies as OpenAI", () => {
    const raw = JSON.stringify({
      error: {
        message: "Incorrect API key provided.",
        type: "authentication_error",
        param: null,
        code: "invalid_api_key",
      },
    });
    const err = interpretLlmError(raw);
    expect(err.title).toBe("OpenAI error");
    expect(err.summary).toBe("Incorrect API key provided.");
  });

  it("classifies live OpenAI rate_limit_error with rate_limit_exceeded as OpenAI rate limit", () => {
    const raw = JSON.stringify({
      error: {
        message: "Rate limit reached for requests",
        type: "rate_limit_error",
        param: null,
        code: "rate_limit_exceeded",
      },
    });
    const err = interpretLlmError(raw);
    expect(err.title).toBe("OpenAI rate limit");
  });

  it("classifies live OpenAI rate_limit_error with slow_down as OpenAI rate limit", () => {
    const raw = JSON.stringify({
      error: {
        message: "Slow down",
        type: "rate_limit_error",
        param: null,
        code: "slow_down",
      },
    });
    const err = interpretLlmError(raw);
    expect(err.title).toBe("OpenAI rate limit");
  });
});
