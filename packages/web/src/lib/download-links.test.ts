import { describe, expect, it } from "vitest";
import {
  downloadLinks,
  macosDownloadHref,
  recommendAppOverWebsite,
  requiresLocalApp,
} from "./download-links.js";
import type { WritingMode } from "./writing-mode.js";

describe("download-links", () => {
  it("exposes default GitHub URLs when env vars are unset", () => {
    const links = downloadLinks();
    expect(links.repositoryUrl).toBe("https://github.com/Rillus/inscriva");
    expect(links.githubReleasesUrl).toBe(
      "https://github.com/Rillus/inscriva/releases/latest",
    );
    expect(links.localSetupUrl).toContain("#quick-start-browser--dev-bridge");
  });

  it("falls back to GitHub releases when macOS URL is unset", () => {
    expect(macosDownloadHref()).toContain("github.com");
    expect(macosDownloadHref()).toContain("releases");
  });

  it("uses explicit macOS download URL when configured", () => {
    expect(
      macosDownloadHref({
        ...downloadLinks(),
        macosDownloadUrl: "https://cdn.example/inscriva.dmg",
      }),
    ).toBe("https://cdn.example/inscriva.dmg");
  });

  it("flags static web as requiring local app", () => {
    const modes: WritingMode[] = ["native", "dev-bridge", "static-web"];
    expect(modes.map(requiresLocalApp)).toEqual([false, false, true]);
  });

  it("recommends the desktop app when the site cannot reach the book folder", () => {
    expect(recommendAppOverWebsite("static-web")).toBe(true);
    expect(recommendAppOverWebsite("native")).toBe(false);
  });
});
