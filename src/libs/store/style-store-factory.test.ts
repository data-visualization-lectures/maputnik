import {afterEach, beforeEach, describe, expect, it, vi} from "vitest";
import {createStyleStore} from "./style-store-factory";
import {StyleStore} from "./stylestore";
import {styles as publicStyles} from "../../config/styles";

const requestedStyleUrl = "https://example.com/requested-style.json";
const storedStyle = {id: "stored", version: 8, name: "Stored", sources: {}, layers: []};
const fetchedStyle = {id: "fetched", version: 8, name: "Fetched", sources: {}, layers: []};
const initialLoadOpts = {initialLoad: true, save: false};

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

const confirmMock = vi.fn();
const replaceStateMock = vi.fn();
const fetchMock = vi.fn();

function openPage(href: string) {
  vi.stubGlobal("window", {
    location: {href},
    history: {replaceState: replaceStateMock},
    localStorage: localStorageMock,
    confirm: confirmMock,
  });
}

function storeStyle() {
  memoryStore.set("maputnik:style:stored", JSON.stringify(storedStyle));
  memoryStore.set("maputnik:latest_style", "stored");
}

describe("createStyleStore", () => {
  beforeEach(() => {
    memoryStore.clear();
    vi.resetAllMocks();
    fetchMock.mockImplementation(async () => ({ok: true, json: async () => ({...fetchedStyle})}));
    vi.stubGlobal("fetch", fetchMock);
    vi.stubGlobal("document", {title: "Maputnik"});
    vi.spyOn(console, "log").mockImplementation(() => {});
    openPage("http://localhost:8888/");
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  describe("without a style in the URL", () => {
    it("passes on the stored style without fetching anything", async () => {
      storeStyle();
      const onStyleChanged = vi.fn();

      await createStyleStore(onStyleChanged);

      expect(onStyleChanged).toHaveBeenCalledExactlyOnceWith(storedStyle, initialLoadOpts);
      expect(fetchMock).not.toHaveBeenCalled();
      expect(confirmMock).not.toHaveBeenCalled();
    });

    it("passes on the default style when nothing is stored", async () => {
      const onStyleChanged = vi.fn();

      await createStyleStore(onStyleChanged, {isStyleEdited: () => false});

      expect(fetchMock.mock.calls[0][0]).toBe(publicStyles[0].url);
      expect(onStyleChanged).toHaveBeenCalledExactlyOnceWith(fetchedStyle, initialLoadOpts);
    });

    it("hands over the store synchronously, before the first style has loaded", async () => {
      const onStyleChanged = vi.fn();
      const onStoreCreated = vi.fn();

      const pending = createStyleStore(onStyleChanged, {onStoreCreated});

      // Nothing was awaited yet, so only the synchronous part has run
      expect(onStoreCreated).toHaveBeenCalledTimes(1);
      expect(onStoreCreated.mock.calls[0][0]).toBeInstanceOf(StyleStore);
      expect(onStyleChanged).not.toHaveBeenCalled();

      expect(await pending).toBe(onStoreCreated.mock.calls[0][0]);
    });

    it("drops the stored style when the style was already edited", async () => {
      storeStyle();
      const onStyleChanged = vi.fn();

      await createStyleStore(onStyleChanged, {isStyleEdited: () => true});

      expect(onStyleChanged).not.toHaveBeenCalled();
    });

    it("drops the default style when the style was edited while it was loading", async () => {
      let respond!: (response: unknown) => void;
      fetchMock.mockReturnValue(new Promise((resolve) => {
        respond = resolve;
      }));
      const onStyleChanged = vi.fn();
      let edited = false;

      const pending = createStyleStore(onStyleChanged, {isStyleEdited: () => edited});
      expect(fetchMock).toHaveBeenCalledTimes(1);
      edited = true;
      respond({ok: true, json: async () => ({...fetchedStyle})});
      await pending;

      expect(onStyleChanged).not.toHaveBeenCalled();
    });
  });

  describe("with a style in the URL", () => {
    beforeEach(() => {
      storeStyle();
      openPage(`http://localhost:8888/?style=${encodeURIComponent(requestedStyleUrl)}&view=inspect`);
    });

    it("hands over the store synchronously, before the requested style has loaded", async () => {
      confirmMock.mockReturnValue(true);
      const onStyleChanged = vi.fn();
      const onStoreCreated = vi.fn();

      const pending = createStyleStore(onStyleChanged, {onStoreCreated});

      expect(onStoreCreated).toHaveBeenCalledTimes(1);
      expect(onStyleChanged).not.toHaveBeenCalled();
      await pending;
    });

    it("passes on the requested style once accepted, even when the style was already edited", async () => {
      confirmMock.mockReturnValue(true);
      const onStyleChanged = vi.fn();

      await createStyleStore(onStyleChanged, {isStyleEdited: () => true});

      expect(confirmMock).toHaveBeenCalledTimes(1);
      expect(fetchMock.mock.calls[0][0]).toBe(requestedStyleUrl);
      expect(onStyleChanged).toHaveBeenCalledExactlyOnceWith(fetchedStyle, initialLoadOpts);
      expect(replaceStateMock.mock.calls[0][2]).toBe("http://localhost:8888/?view=inspect");
    });

    it("falls back to the stored style when declined", async () => {
      confirmMock.mockReturnValue(false);
      const onStyleChanged = vi.fn();

      await createStyleStore(onStyleChanged, {isStyleEdited: () => false});

      expect(fetchMock).not.toHaveBeenCalled();
      expect(onStyleChanged).toHaveBeenCalledExactlyOnceWith(storedStyle, initialLoadOpts);
    });
  });
});
