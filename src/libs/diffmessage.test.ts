import { describe, it, expect } from "vitest";
import { type LayerSpecification, type StyleSpecification } from "maplibre-gl";
import { undoMessages, redoMessages } from "./diffmessage";

const background: LayerSpecification = {id: "bg", type: "background"};
const water: LayerSpecification = {id: "water", type: "fill", source: "osm"};

function style(overrides: Partial<StyleSpecification> = {}): StyleSpecification {
  return {version: 8, sources: {}, layers: [], ...overrides};
}

// The messages for a change from `before` to `after`, without the "Redo " prefix
function messages(before: Partial<StyleSpecification>, after: Partial<StyleSpecification>) {
  return redoMessages(style(before), style(after)).map(m => m.replace(/^Redo /, ""));
}

describe("undoMessages and redoMessages", () => {
  it("prefixes each change", () => {
    const before = style({layers: [background]});
    const after = style();

    expect(undoMessages(before, after)).toEqual(["Undo removeLayer bg"]);
    expect(redoMessages(before, after)).toEqual(["Redo removeLayer bg"]);
  });

  it("returns nothing when the style is the same", () => {
    expect(undoMessages(style(), style())).toEqual([]);
  });

  it("names an added layer by its id", () => {
    expect(messages({}, {layers: [background]})).toEqual(["addLayer bg"]);
  });

  it("names both steps of a moved layer", () => {
    const other: LayerSpecification = {id: "other", type: "background"};

    expect(messages({layers: [background, other]}, {layers: [other, background]}))
      .toEqual(["removeLayer bg", "addLayer bg"]);
  });

  it.each(["paint", "layout"] as const)("shows the layer, property and value of a %s change", (group) => {
    const command = group === "paint" ? "setPaintProperty" : "setLayoutProperty";
    const layer = (value?: object) => ({...background, [group]: value}) as LayerSpecification;

    expect(messages({layers: [layer()]}, {layers: [layer({a: "red", b: ["get", "x"], c: {stops: [[0, 1]]}})]}))
      .toEqual([
        `${command} bg a red`,
        `${command} bg b ["get","x"]`,
        `${command} bg c {"stops":[[0,1]]}`,
      ]);
    expect(messages({layers: [layer({a: "red"})]}, {layers: [layer()]}))
      .toEqual([`${command} bg a -`]);
  });

  it("shows the paint class when there is one", () => {
    const layer = (color: string) => ({...background, "paint.night": {"background-color": color}}) as LayerSpecification;

    expect(messages({layers: [layer("red")]}, {layers: [layer("blue")]}))
      .toEqual(["setPaintProperty bg background-color blue night"]);
  });

  it("shows a filter as JSON", () => {
    const filtered = {...water, filter: ["==", ["get", "class"], "lake"]} as LayerSpecification;

    expect(messages({layers: [water]}, {layers: [filtered]}))
      .toEqual(["setFilter water [\"==\",[\"get\",\"class\"],\"lake\"]"]);
    expect(messages({layers: [filtered]}, {layers: [water]}))
      .toEqual(["setFilter water -"]);
  });

  it("shows both zoom limits, including an unset one", () => {
    expect(messages({layers: [water]}, {layers: [{...water, maxzoom: 14}]}))
      .toEqual(["setLayerZoomRange water - 14"]);
    expect(messages({layers: [water]}, {layers: [{...water, minzoom: 0, maxzoom: 14}]}))
      .toEqual(["setLayerZoomRange water 0 14"]);
  });

  it("shows other layer properties", () => {
    // "ref" is not in the current spec, but diff still reports it
    const referring = {...background, ref: {id: "x"}} as unknown as LayerSpecification;

    expect(messages({layers: [background]}, {layers: [referring]}))
      .toEqual(["setLayerProperty bg ref {\"id\":\"x\"}"]);
  });

  it("names added and removed sources by their id", () => {
    const sources: StyleSpecification["sources"] = {osm: {type: "vector", url: "https://example.com/tiles.json"}};

    expect(messages({}, {sources})).toEqual(["addSource osm"]);
    expect(messages({sources}, {})).toEqual(["removeSource osm"]);
  });

  it("does not show the data of a GeoJSON source", () => {
    const sources = (coordinates: number[]): StyleSpecification["sources"] => ({
      points: {type: "geojson", data: {type: "Point", coordinates}},
    });

    expect(messages({sources: sources([0, 0])}, {sources: sources([1, 1])}))
      .toEqual(["setGeoJSONSourceData points"]);
  });

  it("does not show the whole style", () => {
    expect(messages({version: 7 as 8}, {})).toEqual(["setStyle"]);
  });

  it.each<[keyof StyleSpecification, unknown, string]>([
    ["center", [1, 2], "setCenter [1,2]"],
    ["centerAltitude", 10, "setCenterAltitude 10"],
    ["zoom", 3, "setZoom 3"],
    ["bearing", 90, "setBearing 90"],
    ["pitch", 45, "setPitch 45"],
    ["roll", 5, "setRoll 5"],
    ["state", {theme: {default: "dark"}}, "setGlobalState {\"theme\":{\"default\":\"dark\"}}"],
    ["sprite", "https://example.com/sprite", "setSprite https://example.com/sprite"],
    ["sprite", [{id: "a", url: "b"}], "setSprite [{\"id\":\"a\",\"url\":\"b\"}]"],
    ["glyphs", "https://example.com/{fontstack}/{range}.pbf", "setGlyphs https://example.com/{fontstack}/{range}.pbf"],
    ["transition", {duration: 100}, "setTransition {\"duration\":100}"],
    ["light", {anchor: "map"}, "setLight {\"anchor\":\"map\"}"],
    ["terrain", {source: "dem"}, "setTerrain {\"source\":\"dem\"}"],
    ["sky", {"sky-color": "blue"}, "setSky {\"sky-color\":\"blue\"}"],
    ["projection", {type: "globe"}, "setProjection {\"type\":\"globe\"}"],
  ])("shows the new value of %s", (property, value, expected) => {
    expect(messages({}, {[property]: value})).toEqual([expected]);
  });

  it("shows a removed style property", () => {
    expect(messages({glyphs: "a"}, {})).toEqual(["setGlyphs -"]);
  });
});
