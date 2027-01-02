import {afterEach, beforeEach, describe, expect, it, vi} from "vitest";
import {StyleSession} from "./style-session";
import type {StyleSpecificationWithId} from "../definitions";

const initialLoadOpts = {initialLoad: true, save: false};
const editOpts = {addRevision: true, save: true};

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

const fetchMock = vi.fn();

function createStyle(id: string): StyleSpecificationWithId {
  return {id, version: 8, name: id, sources: {}, layers: []};
}

function storeStyle(style: StyleSpecificationWithId) {
  memoryStore.set(`maputnik:style:${style.id}`, JSON.stringify(style));
  memoryStore.set("maputnik:latest_style", style.id);
}

function savedStyle() {
  const id = memoryStore.get("maputnik:latest_style");
  return JSON.parse(memoryStore.get(`maputnik:style:${id}`) ?? "null");
}

/** Keeps the default style loading until the returned function is called. */
function holdDefaultStyle() {
  let respond!: (response: unknown) => void;
  fetchMock.mockReturnValue(new Promise((resolve) => {
    respond = resolve;
  }));
  return () => respond({ok: true, json: async () => createStyle("default")});
}

describe("StyleSession", () => {
  let session: StyleSession;

  beforeEach(() => {
    memoryStore.clear();
    fetchMock.mockReset();
    vi.stubGlobal("fetch", fetchMock);
    vi.stubGlobal("window", {
      location: {href: "http://localhost:8888/"},
      localStorage: localStorageMock,
    });
    vi.spyOn(console, "log").mockImplementation(() => {});
    session = new StyleSession();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  describe("open", () => {
    it("passes on the stored style", async () => {
      storeStyle(createStyle("stored"));
      const onStyleChanged = vi.fn();

      await session.open(onStyleChanged);

      expect(onStyleChanged).toHaveBeenCalledExactlyOnceWith(createStyle("stored"), initialLoadOpts);
      expect(session.storedStyleError).toBeUndefined();
    });

    it.each(["{\"version\":8,\"id\":\"bro", "null", "{}"])("passes on the default style when %j is stored, and keeps what is stored", async (stored) => {
      vi.spyOn(console, "warn").mockImplementation(() => {});
      memoryStore.set("maputnik:style:broken", stored);
      memoryStore.set("maputnik:latest_style", "broken");
      fetchMock.mockResolvedValue({ok: true, json: async () => createStyle("default")});
      const onStyleChanged = vi.fn();

      await session.open(onStyleChanged);

      expect(onStyleChanged).toHaveBeenCalledExactlyOnceWith(createStyle("default"), initialLoadOpts);
      expect(session.storedStyleError).toBeTruthy();
      expect(memoryStore.get("maputnik:style:broken")).toBe(stored);

      session.record(createStyle("edited"), editOpts);
      expect(memoryStore.get("maputnik:style:broken")).toBe(stored);
    });

    it("saves edits made while the first style is loading, and keeps them when it arrives", async () => {
      const defaultStyleArrives = holdDefaultStyle();
      const onStyleChanged = vi.fn();

      const pending = session.open(onStyleChanged);
      session.trackEdit({initialLoad: false, save: true});
      session.record(createStyle("early-edit"), editOpts);
      expect(savedStyle()).toEqual(createStyle("early-edit"));

      defaultStyleArrives();
      await pending;

      expect(onStyleChanged).not.toHaveBeenCalled();
      expect(savedStyle()).toEqual(createStyle("early-edit"));
    });

    it.each([
      ["the initial load", {initialLoad: true, save: true}],
      ["a change that is not saved", {initialLoad: false, save: false}],
    ])("does not take %s for an edit", async (_name, opts) => {
      const defaultStyleArrives = holdDefaultStyle();
      const onStyleChanged = vi.fn();

      const pending = session.open(onStyleChanged);
      session.trackEdit(opts);
      defaultStyleArrives();
      await pending;

      expect(onStyleChanged).toHaveBeenCalledExactlyOnceWith(createStyle("default"), initialLoadOpts);
    });

    it("still saves once the first style has loaded", async () => {
      storeStyle(createStyle("stored"));
      await session.open(vi.fn());

      session.record(createStyle("edited"), editOpts);

      expect(savedStyle()).toEqual(createStyle("edited"));
    });
  });

  describe("record", () => {
    it("adds to the history without saving", async () => {
      storeStyle(createStyle("stored"));
      await session.open(vi.fn());

      session.record(createStyle("a"), {addRevision: true, save: false});
      session.record(createStyle("b"), {addRevision: true, save: false});

      expect(session.canUndo).toBe(true);
      expect(savedStyle()).toEqual(createStyle("stored"));
    });

    it("saves without adding to the history", async () => {
      storeStyle(createStyle("stored"));
      await session.open(vi.fn());
      session.record(createStyle("a"), editOpts);

      session.record(createStyle("b"), {addRevision: false, save: true});

      expect(session.canUndo).toBe(false);
      expect(savedStyle()).toEqual(createStyle("b"));
    });

    it("keeps the history even before the store exists", () => {
      session.record(createStyle("a"), editOpts);
      session.record(createStyle("b"), editOpts);

      expect(session.canUndo).toBe(true);
      expect(memoryStore.size).toBe(0);
    });
  });

  describe("undo and redo", () => {
    const [a, b, c] = ["a", "b", "c"].map(createStyle);

    it("has nothing to undo or redo at first", () => {
      expect(session.canUndo).toBe(false);
      expect(session.canRedo).toBe(false);

      session.record(a, editOpts);

      expect(session.canUndo).toBe(false);
      expect(session.canRedo).toBe(false);
    });

    it("steps through the history and stops at both ends", () => {
      session.record(a, editOpts);
      session.record(b, editOpts);

      expect(session.undo()).toBe(a);
      expect([session.canUndo, session.canRedo]).toEqual([false, true]);
      expect(session.undo()).toBeNull();

      expect(session.redo()).toBe(b);
      expect([session.canUndo, session.canRedo]).toEqual([true, false]);
      expect(session.redo()).toBeNull();
    });

    it("returns no style when there is no history", () => {
      expect(session.undo()).toBeNull();
      expect(session.redo()).toBeNull();

      // The first style is the start of the history, not a change to undo.
      session.record(a, editOpts);

      expect(session.undo()).toBeNull();
      expect(session.redo()).toBeNull();
    });

    it("leaves saving the restored style to the caller", async () => {
      storeStyle(createStyle("stored"));
      await session.open(vi.fn());
      session.record(a, editOpts);
      session.record(b, editOpts);

      const restored = session.undo()!;
      expect(savedStyle()).toEqual(b);

      session.record(restored, {addRevision: false, save: true});
      expect(savedStyle()).toEqual(a);
      expect(session.canRedo).toBe(true);
    });

    it("drops the undone styles when a new one is added", () => {
      session.record(a, editOpts);
      session.record(b, editOpts);
      session.undo();

      session.record(c, editOpts);

      expect(session.canRedo).toBe(false);
      expect(session.undo()).toBe(a);
    });
  });
});
