import { describe, it, expect } from "vitest";
import type { StyleSpecification } from "maplibre-gl";
import style from "./style";

function createStyle(overrides: object = {}) {
  return {
    version: 8,
    metadata: { "maputnik:openmaptiles_access_token": "omt-key" },
    sources: {},
    layers: [],
    ...overrides,
  } as StyleSpecification;
}

describe("replaceAccessTokens", () => {
  it("inserts the key into the glyphs and source URLs", () => {
    const url = "https://api.maptiler.com/{key}";
    const replaced = style.replaceAccessTokens(createStyle({
      glyphs: url,
      sources: { openmaptiles: { type: "vector", url } },
    }));

    expect(replaced.glyphs).toBe("https://api.maptiler.com/omt-key");
    expect(replaced.sources.openmaptiles).toEqual({ type: "vector", url: "https://api.maptiler.com/omt-key" });
  });

  it.each([3, {}, [], true, null])("leaves glyphs and source URLs that are %j alone", (value) => {
    const mapStyle = createStyle({ glyphs: value, sources: { openmaptiles: { type: "vector", url: value } } });
    expect(style.replaceAccessTokens(mapStyle)).toBe(mapStyle);
  });
});
