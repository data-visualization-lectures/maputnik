import { describe, it, expect, vi, afterEach } from "vitest";
import cloneDeep from "lodash.clonedeep";
import { type StyleSpecification } from "maplibre-gl";
import { validateStyle } from "./style-validation";

function styleWith(...layers: object[]): StyleSpecification {
  return {
    version: 8,
    sources: {
      src: { type: "geojson", data: { type: "FeatureCollection", features: [] } },
    },
    layers,
  } as StyleSpecification;
}

function line(props: object = {}) {
  return { id: "road", type: "line", source: "src", ...props };
}

describe("validateStyle", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  // Errors whose path is not a layer property cannot be removed and are warned about
  const silenceWarnings = () => vi.spyOn(console, "warn").mockImplementation(() => {});

  it("returns no errors and no dirtyMapStyle for a valid style", () => {
    const result = validateStyle(styleWith(line()));

    expect(result.errors).toEqual([]);
    expect(result.dirtyMapStyle).toBeUndefined();
  });

  it("maps a duplicate layer id error and keeps both layers", () => {
    const warn = silenceWarnings();
    const input = styleWith(line(), line());
    const { errors, dirtyMapStyle } = validateStyle(input);

    expect(errors).toEqual([{
      message: expect.stringContaining("layers[1]: duplicate layer id \"road\", previously used"),
      parsed: {
        type: "layer",
        data: { index: 1, key: "id", message: "duplicate layer id \"road\", previously used" },
      },
    }]);
    expect(dirtyMapStyle).toEqual(input);
    expect(dirtyMapStyle).not.toBe(input);
    expect(warn).toHaveBeenCalledOnce();
  });

  it("reports a duplicate empty layer id without creating a dirtyMapStyle", () => {
    const { errors, dirtyMapStyle } = validateStyle(styleWith(line({ id: "" }), line({ id: "" })));

    expect(errors).toEqual([{
      message: "layers[1]: duplicate layer id [empty_string], previously used",
      parsed: {
        type: "layer",
        data: { index: 1, key: "id", message: "duplicate layer id [empty_string], previously used" },
      },
    }]);
    expect(dirtyMapStyle).toBeUndefined();
  });

  it("lists duplicate empty ids before the style spec errors", () => {
    const { errors } = validateStyle(styleWith(line({ id: "", minzoom: "a" }), line({ id: "" })));

    expect(errors.map(error => error.parsed?.data.key)).toEqual(["id", "minzoom"]);
  });

  it("maps an invalid source error", () => {
    const warn = silenceWarnings();
    const input = styleWith(line({ source: "missing" }));
    const { errors, dirtyMapStyle } = validateStyle(input);

    expect(errors).toEqual([{
      message: "layers[0]: source \"missing\" not found",
      parsed: {
        type: "layer",
        data: { index: 0, key: "source", message: "source \"missing\" not found" },
      },
    }]);
    expect(dirtyMapStyle).toEqual(input);
    expect(warn).toHaveBeenCalledOnce();
  });

  it("maps an error of a grouped property and removes that property", () => {
    const { errors, dirtyMapStyle } = validateStyle(styleWith(
      line({ paint: { "line-color": 5, "line-width": 2 } })
    ));

    expect(errors).toEqual([{
      message: "layers[0].paint.line-color: color expected, number found",
      parsed: {
        type: "layer",
        data: { index: 0, key: "paint.line-color", message: "color expected, number found" },
      },
    }]);
    expect(dirtyMapStyle?.layers[0]).toEqual(line({ paint: { "line-width": 2 } }));
  });

  it("maps an error of an ungrouped property and removes that property", () => {
    const { errors, dirtyMapStyle } = validateStyle(styleWith(line({ minzoom: "a" })));

    expect(errors).toEqual([{
      message: "layers[0].minzoom: number expected, string found",
      parsed: {
        type: "layer",
        data: { index: 0, key: "minzoom", message: "number expected, string found" },
      },
    }]);
    expect(dirtyMapStyle?.layers[0]).toEqual(line());
  });

  it("removes the whole filter for an error deep inside it", () => {
    const { errors, dirtyMapStyle } = validateStyle(styleWith(
      line({ filter: ["all", ["==", ["get", "a"], ["bogus"]]] })
    ));

    expect(errors).toHaveLength(1);
    expect(errors[0].parsed?.data).toMatchObject({ index: 0, key: "filter[1][2][0]" });
    expect(dirtyMapStyle?.layers[0]).toEqual(line());
  });

  it("returns only the message for other errors and leaves the style as is", () => {
    const warn = silenceWarnings();
    const input = { ...styleWith(line()), version: 7 } as unknown as StyleSpecification;
    const { errors, dirtyMapStyle } = validateStyle(input);

    expect(errors).toStrictEqual([{ message: "version: expected one of [8], 7 found" }]);
    expect(dirtyMapStyle).toEqual(input);
    expect(warn).toHaveBeenCalledOnce();
  });

  it("does not modify the given style", () => {
    silenceWarnings();
    const input = styleWith(
      line({ id: "", paint: { "line-color": 5 } }),
      line({ id: "", source: "missing", filter: ["bogus"] }),
    );
    const original = cloneDeep(input);

    validateStyle(input);

    expect(input).toEqual(original);
  });
});
