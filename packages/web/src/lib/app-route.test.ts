import { afterEach, describe, expect, it, vi } from "vitest";
import {
  appRouteFromPathname,
  navigateAppRoute,
  pathnameForAppRoute,
  readAppRoute,
} from "./app-route.js";

describe("app-route", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("maps /download to the download route", () => {
    expect(appRouteFromPathname("/download")).toBe("download");
    expect(appRouteFromPathname("/download/")).toBe("download");
  });

  it("maps other paths to welcome", () => {
    expect(appRouteFromPathname("/")).toBe("welcome");
    expect(appRouteFromPathname("/?demo=1")).toBe("welcome");
  });

  it("builds pathnames for routes", () => {
    expect(pathnameForAppRoute("download")).toBe("/download");
    expect(pathnameForAppRoute("welcome")).toBe("/");
  });

  it("pushes history when navigating to a different route", () => {
    const pushState = vi.spyOn(window.history, "pushState");
    vi.stubGlobal("location", { ...window.location, pathname: "/" });

    navigateAppRoute("download");
    expect(pushState).toHaveBeenCalledWith({}, "", "/download");

    vi.stubGlobal("location", { ...window.location, pathname: "/download" });
    pushState.mockClear();
    navigateAppRoute("download");
    expect(pushState).not.toHaveBeenCalled();
  });

  it("reads the current route from window.location", () => {
    vi.stubGlobal("location", { ...window.location, pathname: "/download" });
    expect(readAppRoute()).toBe("download");

    vi.stubGlobal("location", { ...window.location, pathname: "/" });
    expect(readAppRoute()).toBe("welcome");
  });
});
