import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import type { StyleSpecification } from "maplibre-gl";
import { fetchSourceLayers } from "./source-layers";

const { pmtilesUrls, getTileJson } = vi.hoisted(() => ({
  pmtilesUrls: [] as string[],
  getTileJson: vi.fn(),
}));

vi.mock("pmtiles", () => ({
  PMTiles: class {
    constructor(url: string) {
      pmtilesUrls.push(url);
    }
    getTileJson = getTileJson;
  },
}));

function createStyle(sources: StyleSpecification["sources"]): StyleSpecification {
  return { version: 8, sources, layers: [] };
}

function tileJsonResponse(...ids: string[]) {
  return { json: async () => ({ vector_layers: ids.map(id => ({ id })) }) };
}

/** A fetch response that arrives when the test says so. */
function deferredResponse() {
  let resolve!: (response: unknown) => void;
  const promise = new Promise(done => { resolve = done; });
  return { promise, resolve };
}

describe("fetchSourceLayers", () => {
  const fetchMock = vi.fn();

  beforeEach(() => {
    pmtilesUrls.length = 0;
    getTileJson.mockReset();
    fetchMock.mockReset();
    vi.stubGlobal("fetch", fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("reads the layers of a TileJSON source, with the API key inserted", async () => {
    fetchMock.mockResolvedValue(tileJsonResponse("water", "roads"));
    const mapStyle = createStyle({ omt: { type: "vector", url: "https://api.maptiler.com/tiles.json?key={key}" } });
    mapStyle.metadata = { "maputnik:openmaptiles_access_token": "omt-key" };

    const result = await fetchSourceLayers(mapStyle);

    expect(result).toEqual({ omt: { type: "vector", layers: ["water", "roads"] } });
    expect(fetchMock.mock.calls).toEqual([["https://api.maptiler.com/tiles.json?key=omt-key", { mode: "cors" }]]);
  });

  it("reads the layers of a PMTiles source", async () => {
    getTileJson.mockResolvedValue({ vector_layers: [{ id: "earth" }] });
    const mapStyle = createStyle({ pm: { type: "vector", url: "pmtiles://https://example.com/a.pmtiles" } });

    const result = await fetchSourceLayers(mapStyle);

    expect(result).toEqual({ pm: { type: "vector", layers: ["earth"] } });
    expect(pmtilesUrls).toEqual(["https://example.com/a.pmtiles"]);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("gives a source that fails to load no layers and goes on with the next one", async () => {
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => {});
    fetchMock.mockRejectedValueOnce(new Error("offline")).mockResolvedValueOnce(tileJsonResponse("water"));
    const mapStyle = createStyle({
      broken: { type: "vector", url: "https://example.com/broken.json" },
      ok: { type: "vector", url: "https://example.com/ok.json" },
    });

    const result = await fetchSourceLayers(mapStyle);

    expect(result.broken.layers).toEqual([]);
    expect(result.ok.layers).toEqual(["water"]);
    expect(consoleError).toHaveBeenCalledTimes(1);
  });

  it("gives a source without vector_layers no layers", async () => {
    fetchMock.mockResolvedValue({ json: async () => ({}) });
    const mapStyle = createStyle({ a: { type: "vector", url: "https://example.com/a.json" } });

    expect((await fetchSourceLayers(mapStyle)).a.layers).toEqual([]);
  });

  it("lists sources that are not fetched with their current definition, without changing the style", async () => {
    const geojson = { type: "geojson" as const, data: "https://example.com/a.geojson" };
    const mapStyle = createStyle({ geo: geojson });

    const result = await fetchSourceLayers(mapStyle);

    expect(result).toEqual({ geo: { ...geojson, layers: [] } });
    expect(geojson).not.toHaveProperty("layers");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("finishes with the sources it started with when the style changes while fetching", async () => {
    const mapStyle = createStyle({
      first: { type: "vector", url: "https://example.com/first.json" },
      second: { type: "vector", url: "https://example.com/second.json" },
    });
    const first = deferredResponse();
    fetchMock.mockReturnValueOnce(first.promise).mockResolvedValueOnce(tileJsonResponse("b"));

    const promise = fetchSourceLayers(mapStyle);
    expect(fetchMock).toHaveBeenCalledTimes(1);

    mapStyle.sources = { other: { type: "geojson", data: "https://example.com/a.geojson" } };
    first.resolve(tileJsonResponse("a"));

    expect(await promise).toEqual({
      first: { type: "vector", layers: ["a"] },
      second: { type: "vector", layers: ["b"] },
    });
  });

  it("keeps the results of overlapping calls apart when the earlier one finishes last", async () => {
    const slow = deferredResponse();
    fetchMock.mockReturnValueOnce(slow.promise).mockResolvedValueOnce(tileJsonResponse("new"));

    const earlier = fetchSourceLayers(createStyle({ a: { type: "vector", url: "https://example.com/a.json" } }));
    const later = await fetchSourceLayers(createStyle({ b: { type: "vector", url: "https://example.com/b.json" } }));
    slow.resolve(tileJsonResponse("old"));

    expect(later).toEqual({ b: { type: "vector", layers: ["new"] } });
    expect(await earlier).toEqual({ a: { type: "vector", layers: ["old"] } });
  });
});
