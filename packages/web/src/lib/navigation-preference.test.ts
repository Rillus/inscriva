import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  loadNavigationView,
  saveNavigationView,
  type NavigationView,
} from "./navigation-preference.js";

describe("navigation-preference", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("defaults to chapter when nothing is stored", () => {
    expect(loadNavigationView()).toBe("chapter");
  });

  it.each<NavigationView>(["chapter", "files", "board"])(
    "round-trips saved view %s",
    (view) => {
      saveNavigationView(view);
      expect(loadNavigationView()).toBe(view);
    },
  );

  it("ignores unknown stored values", () => {
    localStorage.setItem("inscriva.navigation.default", "settings");
    expect(loadNavigationView()).toBe("chapter");
  });

  it("returns chapter when localStorage throws", () => {
    const getItem = vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    expect(loadNavigationView()).toBe("chapter");
    getItem.mockRestore();
  });
});