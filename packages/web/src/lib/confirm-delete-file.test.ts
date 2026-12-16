import { afterEach, describe, expect, it, vi } from "vitest";
import {
  confirmDeleteFile,
  confirmDeleteFileMessage,
} from "./confirm-delete-file.js";

describe("confirmDeleteFileMessage", () => {
  it("names the file and warns the action is destructive", () => {
    const msg = confirmDeleteFileMessage("02 Drafts/Chapters/Ch01 - Opening.md");
    expect(msg).toContain("Ch01 - Opening.md");
    expect(msg).toMatch(/Delete/i);
    expect(msg).toMatch(/Git/i);
  });

  it("uses the path when there is no folder segment", () => {
    const msg = confirmDeleteFileMessage("scratch.md");
    expect(msg).toContain("scratch.md");
  });
});

describe("confirmDeleteFile", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("delegates to window.confirm with the message", () => {
    const confirm = vi.fn(() => true);
    vi.stubGlobal("confirm", confirm);
    expect(confirmDeleteFile("notes/scratch.md")).toBe(true);
    expect(confirm).toHaveBeenCalledOnce();
    expect(confirm).toHaveBeenCalledWith(expect.stringContaining("scratch.md"));
  });

  it("returns false when the user cancels", () => {
    vi.stubGlobal("confirm", vi.fn(() => false));
    expect(confirmDeleteFile("x.md")).toBe(false);
  });
});
