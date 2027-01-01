import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import type { StyleSpecification } from "maplibre-gl";
import { fetchSourceLayers, type SourcesWithLayers } from "./source-layers";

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

    const result = await fetchSourceLayers(() => mapStyle, () => ({}));

    expect(result).toEqual({ omt: { type: "vector", layers: ["water", "roads"] } });
    expect(fetchMock.mock.calls).toEqual([["https://api.maptiler.com/tiles.json?key=omt-key", { mode: "cors" }]]);
  });

  it("reads the layers of a PMTiles source", async () => {
    getTileJson.mockResolvedValue({ vector_layers: [{ id: "earth" }] });
    const mapStyle = createStyle({ pm: { type: "vector", url: "pmtiles://https://example.com/a.pmtiles" } });

    const result = await fetchSourceLayers(() => mapStyle, () => ({}));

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

    const result = await fetchSourceLayers(() => mapStyle, () => ({}));

    expect(result.broken.layers).toEqual([]);
    expect(result.ok.layers).toEqual(["water"]);
    expect(consoleError).toHaveBeenCalledTimes(1);
  });

  it("gives a source without vector_layers no layers", async () => {
    fetchMock.mockResolvedValue({ json: async () => ({}) });
    const mapStyle = createStyle({ a: { type: "vector", url: "https://example.com/a.json" } });

    expect((await fetchSourceLayers(() => mapStyle, () => ({}))).a.layers).toEqual([]);
  });

  it("reuses the current entry of sources that are not fetched, and copies new ones", async () => {
    const geojson = { type: "geojson" as const, data: "https://example.com/a.geojson" };
    const mapStyle = createStyle({ known: geojson, added: geojson });
    const sources: SourcesWithLayers = { known: { ...geojson, layers: ["a"] } };

    const result = await fetchSourceLayers(() => mapStyle, () => sources);

    expect(result.known).toBe(sources.known);
    expect(result.added).toEqual({ ...geojson, layers: [] });
    expect(geojson).not.toHaveProperty("layers");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("fetches one source at a time and reads the style and sources again after each", async () => {
    let mapStyle = createStyle({
      first: { type: "vector", url: "https://example.com/first.json" },
      second: { type: "vector", url: "https://example.com/second.json" },
      geo: { type: "geojson", data: "https://example.com/a.geojson" },
    });
    let sources: SourcesWithLayers = {};
    let resolveFirst!: (response: unknown) => void;
    fetchMock
      .mockReturnValueOnce(new Promise(resolve => { resolveFirst = resolve; }))
      .mockResolvedValueOnce(tileJsonResponse("b"));

    const promise = fetchSourceLayers(() => mapStyle, () => sources);
    expect(fetchMock).toHaveBeenCalledTimes(1);

    mapStyle = createStyle({
      ...mapStyle.sources,
      second: { type: "vector", url: "https://example.com/changed.json" },
    });
    sources = { geo: { type: "geojson", data: "https://example.com/a.geojson", layers: ["later"] } };
    resolveFirst(tileJsonResponse("a"));
    const result = await promise;

    expect(fetchMock.mock.calls.map(([url]) => url)).toEqual([
      "https://example.com/first.json",
      "https://example.com/changed.json",
    ]);
    expect(result.geo).toBe(sources.geo);
  });
});
