import { describe, it, expect } from "vitest";
import { downloadGlyphsMetadata } from "./metadata";

describe("downloadGlyphsMetadata", () => {
  it.each([undefined, "", 3, {}])("has no fonts when the URL is %j", async (url) => {
    expect(await downloadGlyphsMetadata(url as string)).toEqual([]);
  });
});
