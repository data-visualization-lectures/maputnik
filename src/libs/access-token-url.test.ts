import { describe, it, expect } from "vitest";
import type { StyleSpecification } from "maplibre-gl";
import { applyAccessTokens, setFetchAccessToken } from "./access-token-url";
import { tokens } from "../config/tokens";

function createStyle(overrides: Partial<StyleSpecification> = {}): StyleSpecification {
  return {
    version: 8,
    metadata: {
      "maputnik:openmaptiles_access_token": "omt-key",
      "maputnik:thunderforest_access_token": "tf-key",
      "maputnik:locationiq_access_token": "liq-key",
    },
    sources: {},
    layers: [],
    ...overrides,
  };
}

describe("access-token-url", () => {
  describe("setFetchAccessToken", () => {
    it.each([
      ["MapTiler", "https://api.maptiler.com/tiles.json?key={key}", "https://api.maptiler.com/tiles.json?key=omt-key"],
      ["Tilehosting", "https://free.tilehosting.com/tiles.json?key={key}", "https://free.tilehosting.com/tiles.json?key=omt-key"],
      ["Thunderforest", "https://tile.thunderforest.com/tiles.json?apikey={key}", "https://tile.thunderforest.com/tiles.json?apikey=tf-key"],
      ["LocationIQ", "https://tiles.locationiq.com/tiles.json?key={key}", "https://tiles.locationiq.com/tiles.json?key=liq-key"],
    ])("inserts the %s key", (_service, url, expected) => {
      expect(setFetchAccessToken(url, createStyle())).toBe(expected);
    });

    it("replaces the placeholder MapTiler key", () => {
      expect(setFetchAccessToken(
        "https://api.maptiler.com/tiles.json?key=get_your_own_OpIi9ZULNHzrESv6T2vL",
        createStyle()
      )).toBe("https://api.maptiler.com/tiles.json?key=omt-key");
    });

    it("falls back to the default key when the style has none", () => {
      expect(setFetchAccessToken(
        "https://tile.thunderforest.com/tiles.json?apikey={key}",
        createStyle({ metadata: undefined })
      )).toBe(`https://tile.thunderforest.com/tiles.json?apikey=${tokens.thunderforest}`);
    });

    it("returns other URLs as is", () => {
      const url = "https://example.com/tiles.json?key={key}";
      expect(setFetchAccessToken(url, createStyle())).toBe(url);
    });
  });

  describe("applyAccessTokens", () => {
    it("changes the glyphs, sprite and source URLs of the given style in place", () => {
      const source = { type: "vector" as const, url: "https://api.maptiler.com/tiles.json?key={key}" };
      const sources = { omt: source };
      const mapStyle = createStyle({
        glyphs: "https://api.maptiler.com/fonts/{fontstack}/{range}.pbf?key={key}",
        sprite: "https://tile.thunderforest.com/sprite?apikey={key}",
        sources,
      });

      applyAccessTokens(mapStyle);

      expect(mapStyle.glyphs).toBe("https://api.maptiler.com/fonts/{fontstack}/{range}.pbf?key=omt-key");
      expect(mapStyle.sprite).toBe("https://tile.thunderforest.com/sprite?apikey=tf-key");
      expect(mapStyle.sources).toBe(sources);
      expect(mapStyle.sources.omt).toBe(source);
      expect(source.url).toBe("https://api.maptiler.com/tiles.json?key=omt-key");
    });

    it("leaves sprite arrays and sources without a URL alone", () => {
      const mapStyle = createStyle({
        sprite: [{ id: "default", url: "https://api.maptiler.com/sprite?key={key}" }],
        sources: { tiles: { type: "vector", tiles: ["https://api.maptiler.com/{z}/{x}/{y}.pbf?key={key}"] } },
      });
      const before = structuredClone(mapStyle);

      applyAccessTokens(mapStyle);

      expect(mapStyle).toEqual(before);
    });
  });
});
