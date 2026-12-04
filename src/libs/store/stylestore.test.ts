import {afterEach, beforeEach, describe, expect, it} from "vitest";
import {StyleStore} from "./stylestore";
import {LAYOUT_PANELS_STORAGE_KEY} from "../layout-prefs";

const memoryStore = new Map<string, string>();
const localStorageMock = {
  get length() {
    return memoryStore.size;
  },
  key: (index: number) => Array.from(memoryStore.keys())[index] ?? null,
  getItem: (key: string) => memoryStore.get(key) ?? null,
  setItem: (key: string, value: string) => {
    memoryStore.set(key, value);
  },
  removeItem: (key: string) => {
    memoryStore.delete(key);
  },
};

if (typeof window === "undefined") {
  Object.defineProperty(globalThis, "window", {
    configurable: true,
    value: {localStorage: localStorageMock},
    writable: true,
  });
}

describe("StyleStore.purge", () => {
  beforeEach(() => {
    memoryStore.clear();
    Object.defineProperty(window, "localStorage", {
      configurable: true,
      value: localStorageMock,
    });
  });

  afterEach(() => {
    memoryStore.clear();
  });

  it("removes all stored styles and the latest style pointer, even when consecutive", () => {
    window.localStorage.setItem("maputnik:style:a", "{}");
    window.localStorage.setItem("maputnik:style:b", "{}");
    window.localStorage.setItem("maputnik:style:c", "{}");
    window.localStorage.setItem("maputnik:style:d", "{}");
    window.localStorage.setItem("maputnik:latest_style", "d");

    new StyleStore().purge();

    expect(window.localStorage.length).toBe(0);
  });

  it("keeps preferences and unrelated keys", () => {
    window.localStorage.setItem("maputnik:style:a", "{}");
    window.localStorage.setItem(LAYOUT_PANELS_STORAGE_KEY, "{\"listOpen\":true,\"editorOpen\":false}");
    window.localStorage.setItem("maputnik:style:b", "{}");
    window.localStorage.setItem("maputnik:style:c", "{}");
    window.localStorage.setItem("maputnik:access_token", "token");
    window.localStorage.setItem("maputnik:latest_style", "c");
    window.localStorage.setItem("maputnik:fill-0", "xxxx");
    window.localStorage.setItem("other:key", "value");

    new StyleStore().purge();

    expect(Array.from(memoryStore.keys()).sort()).toEqual([
      "maputnik:access_token",
      LAYOUT_PANELS_STORAGE_KEY,
      "other:key",
    ].sort());
  });
});
