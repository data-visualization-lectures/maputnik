import { describe, it, expect } from "vitest";
import { findStyleShapeError } from "./style-shape";

const usable = { version: 8, sources: {}, layers: [] };

describe("findStyleShapeError", () => {
  it.each([
    ["an empty style", usable],
    ["a style with sources and layers", { ...usable, sources: { a: { type: "vector" } }, layers: [{ id: "a", type: "background" }] }],
    ["a layer without id", { ...usable, layers: [{ type: "background" }] }],
    ["an empty layer", { ...usable, layers: [{}] }],
    ["glyphs that are not a string", { ...usable, glyphs: 3 }],
  ])("accepts %s", (_name, style) => {
    expect(findStyleShapeError(style)).toBeUndefined();
  });

  it.each([
    [null, "style: object expected, null found"],
    [42, "style: object expected, number found"],
    ["abc", "style: object expected, string found"],
    [[], "style: object expected, array found"],
    [{}, "missing required property \"sources\""],
    [{ ...usable, sources: null }, "sources: object expected, null found"],
    [{ ...usable, sources: { a: null } }, "sources.a: object expected, null found"],
    [{ version: 8, sources: {} }, "missing required property \"layers\""],
    [{ ...usable, layers: {} }, "layers: array expected, object found"],
    [{ ...usable, layers: [{}, null] }, "layers[1]: object expected, null found"],
  ])("rejects %j", (style, error) => {
    expect(findStyleShapeError(style)).toBe(error);
  });
});
