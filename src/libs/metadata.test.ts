import { describe, it, expect, vi, afterEach } from "vitest";
import { downloadGlyphsMetadata, downloadSpriteMetadata } from "./metadata";

function stubFetch(body: unknown) {
  const fetchMock = vi.fn().mockResolvedValue({ ok: true, json: async () => body });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("downloadGlyphsMetadata", () => {
  it("requests the font list next to the glyphs and removes duplicates", async () => {
    const fetchMock = stubFetch(["A", "B", "A"]);
    await expect(downloadGlyphsMetadata("https://example.com/fonts/{fontstack}/{range}.pbf")).resolves.toEqual(["A", "B"]);
    expect(fetchMock.mock.calls[0][0]).toBe("https://example.com/fonts.json");
  });

  it.each(["not a url", "/fonts/{fontstack}/{range}.pbf", 3 as unknown as string])(
    "returns an empty list without fetching for the invalid URL %s",
    async (value) => {
      vi.spyOn(console, "warn").mockImplementation(() => {});
      const fetchMock = stubFetch(["A"]);
      await expect(downloadGlyphsMetadata(value)).resolves.toEqual([]);
      expect(fetchMock).not.toHaveBeenCalled();
    }
  );

  it.each([undefined, "", 3, {}])("has no fonts when the URL is %j", async (url) => {
    expect(await downloadGlyphsMetadata(url as string)).toEqual([]);
  });
});

describe("downloadSpriteMetadata", () => {
  it("returns the icon names", async () => {
    const fetchMock = stubFetch({ airport: {}, bus: {} });
    await expect(downloadSpriteMetadata("https://example.com/sprite")).resolves.toEqual(["airport", "bus"]);
    expect(fetchMock.mock.calls[0][0]).toBe("https://example.com/sprite.json");
  });

  it("returns an empty list when the URL cannot be fetched", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("Failed to parse URL")));
    await expect(downloadSpriteMetadata("http://[")).resolves.toEqual([]);
  });
});
