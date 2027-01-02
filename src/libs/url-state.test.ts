import {afterEach, beforeEach, describe, expect, it, vi, type MockInstance} from "vitest";
import hash from "string-hash";
import {type StyleSpecification} from "maplibre-gl";
import {buildModalUrl, buildUrl, readModals, readSelectedLayer, readView, type UrlState} from "./url-state";

const mapStyle: StyleSpecification = {
  version: 8,
  sources: {},
  layers: [
    {id: "background", type: "background"},
    {id: "water", type: "background"},
  ],
};
const styleHash = hash(JSON.stringify(mapStyle));
const base = "http://localhost/maputnik/";

const state: UrlState = {
  mapStyle,
  mapState: "map",
  isOpen: {settings: false, open: false},
  selectedLayerIndex: 1,
};

const params = (href: string) => new URL(href).searchParams;

describe("buildUrl", () => {
  it("writes the style hash and the selected layer", () => {
    expect(params(buildUrl(base, state)).get("layer")).toBe(`${styleHash}~1`);
  });

  it("lists the open modals", () => {
    const href = buildUrl(base, {...state, isOpen: {settings: true, open: false, debug: true}});
    expect(params(href).get("modal")).toBe("settings,debug");
  });

  it("removes modal when none is open", () => {
    expect(params(buildUrl(`${base}?modal=open`, state)).has("modal")).toBe(false);
  });

  it("sets view for inspect and removes it for map", () => {
    expect(params(buildUrl(base, {...state, mapState: "inspect"})).get("view")).toBe("inspect");
    expect(params(buildUrl(`${base}?view=inspect`, state)).has("view")).toBe(false);
  });

  it("leaves view alone for filter states", () => {
    const filtered = {...state, mapState: "filter-achromatopsia"};
    expect(params(buildUrl(`${base}?view=inspect`, filtered)).get("view")).toBe("inspect");
    expect(params(buildUrl(base, filtered)).has("view")).toBe(false);
  });

  it("keeps the fragment and unrelated parameters", () => {
    const url = new URL(buildUrl(`${base}?style=a.json#3/1/2`, state));
    expect(url.searchParams.get("style")).toBe("a.json");
    expect(url.hash).toBe("#3/1/2");
  });
});

describe("buildModalUrl", () => {
  it("writes the open modals and leaves view, layer and the rest alone", () => {
    const url = new URL(buildModalUrl(`${base}?view=inspect&layer=-~1&style=a.json#3/1/2`, {settings: true, open: false, debug: true}));
    expect(Object.fromEntries(url.searchParams)).toEqual({
      view: "inspect",
      layer: "-~1",
      style: "a.json",
      modal: "settings,debug",
    });
    expect(url.hash).toBe("#3/1/2");
  });

  it("removes only modal when none is open", () => {
    const url = new URL(buildModalUrl(`${base}?view=inspect&layer=-~1&modal=open`, {settings: false, open: false}));
    expect(Object.fromEntries(url.searchParams)).toEqual({view: "inspect", layer: "-~1"});
  });
});

describe("readModals", () => {
  it("returns undefined without a modal parameter", () => {
    expect(readModals(base)).toBeUndefined();
    expect(readModals(`${base}?modal=`)).toBeUndefined();
  });

  it("returns every named modal, including unknown ones", () => {
    expect(readModals(`${base}?modal=settings,nope`)).toEqual({settings: true, nope: true});
  });
});

describe("readView", () => {
  it("returns the view parameter", () => {
    expect(readView(`${base}?view=inspect`)).toBe("inspect");
    expect(readView(base)).toBeNull();
  });
});

describe("readSelectedLayer", () => {
  let warn: MockInstance;

  beforeEach(() => {
    warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  });

  afterEach(() => {
    warn.mockRestore();
  });

  const read = (layer: string) => readSelectedLayer(`${base}?layer=${layer}`, mapStyle);

  it("restores the selection when the hash matches the style", () => {
    expect(read(`${styleHash}~1`)).toBe(1);
  });

  it("restores the selection for the - hash", () => {
    expect(read("-~1")).toBe(1);
  });

  it("ignores a hash of another style", () => {
    expect(read(`${styleHash + 1}~1`)).toBeUndefined();
    expect(read("abc~1")).toBeUndefined();
  });

  it("ignores an index that names no layer", () => {
    expect(read("-~2")).toBeUndefined();
    expect(read("-~-1")).toBeUndefined();
    expect(read("-~abc")).toBeUndefined();
    expect(read("-")).toBeUndefined();
    expect(warn).toHaveBeenCalledTimes(4);
  });

  it("returns undefined without a layer parameter", () => {
    expect(readSelectedLayer(base, mapStyle)).toBeUndefined();
  });
});
