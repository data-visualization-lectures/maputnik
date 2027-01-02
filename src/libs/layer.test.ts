import { describe, it, expect } from "vitest";
import {
  findClosestCommonPrefix,
  layerMatchesFilter,
  layerPrefix,
  layerTypes,
  uniqueLayerListId,
  uniqueLayerListIds,
  layerIndexFromSortableId,
  layerIdFromSortableId,
  selectedIndexAfterMove,
  moveLayer,
  removeLayer,
  duplicateLayer,
  replaceLayer,
  renameLayer,
  toggleLayerVisibility,
} from "./layer";
import { type LayerSpecification } from "maplibre-gl";

describe("uniqueLayerListIds", () => {
  it("keeps ids unique when layer.id values collide", () => {
    const layers = [
      {id: "background"},
      {id: "water"},
      {id: "background"},
    ];

    expect(uniqueLayerListIds(layers)).toEqual([
      "layers-list-background-0",
      "layers-list-water-0",
      "layers-list-background-1",
    ]);
    expect(new Set(uniqueLayerListIds(layers)).size).toBe(layers.length);
  });

  it("maps sortable ids back to index and display id", () => {
    const layers = [
      {id: "dup"},
      {id: "other"},
      {id: "dup"},
    ];
    const secondDup = uniqueLayerListId("dup", 1);

    expect(layerIndexFromSortableId(layers, secondDup)).toBe(2);
    expect(layerIdFromSortableId(layers, secondDup)).toBe("dup");
    expect(layerIndexFromSortableId(layers, "missing")).toBe(-1);
    expect(layerIdFromSortableId(layers, "missing")).toBe("missing");
  });
});

describe("selectedIndexAfterMove", () => {
  it("follows the selected layer when it is the one moved", () => {
    expect(selectedIndexAfterMove(2, 2, 4)).toBe(4);
    expect(selectedIndexAfterMove(2, 2, 0)).toBe(0);
  });

  it("shifts the selection up when a layer moves from above to below it", () => {
    expect(selectedIndexAfterMove(2, 0, 4)).toBe(1);
    expect(selectedIndexAfterMove(2, 1, 2)).toBe(1);
  });

  it("shifts the selection down when a layer moves from below to above it", () => {
    expect(selectedIndexAfterMove(2, 4, 0)).toBe(3);
    expect(selectedIndexAfterMove(2, 3, 2)).toBe(3);
  });

  it("keeps the selection when the move does not cross it", () => {
    expect(selectedIndexAfterMove(2, 0, 1)).toBe(2);
    expect(selectedIndexAfterMove(2, 3, 4)).toBe(2);
    expect(selectedIndexAfterMove(2, 4, 3)).toBe(2);
    expect(selectedIndexAfterMove(2, 1, 0)).toBe(2);
  });
});

function makeLayers(): LayerSpecification[] {
  return [
    {id: "a", type: "background"},
    {id: "b", type: "background", paint: {"background-color": "#000"}},
    {id: "c", type: "background", layout: {visibility: "none"}},
  ];
}

const ids = (layers: LayerSpecification[]) => layers.map(layer => layer.id);

/** Runs {@operation} and checks that it left its input untouched. */
function unchanged<T>(operation: (layers: LayerSpecification[]) => T): T {
  const layers = makeLayers();
  const result = operation(layers);
  expect(layers).toEqual(makeLayers());
  return result;
}

describe("moveLayer", () => {
  it("moves a layer and keeps the same layer selected", () => {
    const moved = unchanged(layers => moveLayer(layers, 0, 0, 2))!;
    expect(ids(moved.layers)).toEqual(["b", "c", "a"]);
    expect(moved.selectedIndex).toBe(2);
  });

  it("clamps out of range indexes", () => {
    const down = unchanged(layers => moveLayer(layers, 1, 0, 10))!;
    expect(ids(down.layers)).toEqual(["b", "c", "a"]);
    expect(down.selectedIndex).toBe(0);

    const up = unchanged(layers => moveLayer(layers, 1, 10, -5))!;
    expect(ids(up.layers)).toEqual(["c", "a", "b"]);
    expect(up.selectedIndex).toBe(2);
  });

  it("returns null when the layer would not move", () => {
    expect(moveLayer(makeLayers(), 0, 1, 1)).toBeNull();
    expect(moveLayer(makeLayers(), 0, 0, -1)).toBeNull();
    expect(moveLayer(makeLayers(), 0, 2, 3)).toBeNull();
  });
});

describe("removeLayer", () => {
  it("keeps the same layer selected when an earlier one is removed", () => {
    const removed = unchanged(layers => removeLayer(layers, 1, 0));
    expect(ids(removed.layers)).toEqual(["b", "c"]);
    expect(removed.selectedIndex).toBe(0);
  });

  it("selects the following layer when the selected one is removed", () => {
    const removed = unchanged(layers => removeLayer(layers, 1, 1));
    expect(ids(removed.layers)).toEqual(["a", "c"]);
    expect(removed.selectedIndex).toBe(1);
  });

  it("selects the previous layer when the selected last one is removed", () => {
    const removed = unchanged(layers => removeLayer(layers, 2, 2));
    expect(ids(removed.layers)).toEqual(["a", "b"]);
    expect(removed.selectedIndex).toBe(1);
  });

  it("selects index 0 when the only layer is removed", () => {
    expect(removeLayer([{id: "a", type: "background"}], 0, 0)).toEqual({layers: [], selectedIndex: 0});
  });
});

describe("duplicateLayer", () => {
  it("inserts a deep copy in front of the original", () => {
    const layers = makeLayers();
    const changed = duplicateLayer(layers, 0, 1).layers;
    expect(ids(changed)).toEqual(["a", "b-copy", "b", "c"]);
    expect(changed[1]).toEqual({...layers[1], id: "b-copy"});
    expect((changed[1] as any).paint).not.toBe((layers[1] as any).paint);
    expect(layers).toEqual(makeLayers());
  });

  it("gives every copy of the same layer an unused id", () => {
    const first = duplicateLayer(makeLayers(), 0, 1).layers;
    const second = duplicateLayer(first, 0, 2).layers;
    const third = duplicateLayer(second, 0, 3).layers;
    expect(ids(third)).toEqual(["a", "b-copy", "b-copy-2", "b-copy-3", "b", "c"]);
  });

  it("skips ids used anywhere in the style and fills the first gap", () => {
    const layers: LayerSpecification[] = ["a-copy-3", "a", "a-copy"].map(id => ({id, type: "background"}));
    expect(ids(duplicateLayer(layers, 0, 1).layers)).toEqual(["a-copy-3", "a-copy-2", "a", "a-copy"]);
  });

  it("keeps the same layer selected when another one is duplicated", () => {
    const above = unchanged(layers => duplicateLayer(layers, 1, 0));
    expect(above.layers[above.selectedIndex].id).toBe("b");

    const below = unchanged(layers => duplicateLayer(layers, 1, 2));
    expect(below.layers[below.selectedIndex].id).toBe("b");
  });

  it("selects the copy when the selected layer is duplicated", () => {
    const changed = unchanged(layers => duplicateLayer(layers, 1, 1));
    expect(changed.layers[changed.selectedIndex].id).toBe("b-copy");
  });
});

describe("toggleLayerVisibility", () => {
  it("hides a visible layer", () => {
    const changed = unchanged(layers => toggleLayerVisibility(layers, 0));
    expect(changed[0].layout).toEqual({visibility: "none"});
  });

  it("shows a hidden layer", () => {
    const changed = unchanged(layers => toggleLayerVisibility(layers, 2));
    expect(changed[2].layout).toEqual({visibility: "visible"});
  });
});

describe("replaceLayer and renameLayer", () => {
  it("replaces the layer at the index", () => {
    const changed = unchanged(layers => replaceLayer(layers, 1, {id: "x", type: "background"}));
    expect(ids(changed)).toEqual(["a", "x", "c"]);
  });

  it("changes only the id", () => {
    const changed = unchanged(layers => renameLayer(layers, 1, "x"))!;
    expect(ids(changed)).toEqual(["a", "x", "c"]);
    expect(changed[1]).toEqual({...makeLayers()[1], id: "x"});
  });

  it("rejects an id that another layer has", () => {
    expect(unchanged(layers => renameLayer(layers, 1, "a"))).toBeNull();
    expect(unchanged(layers => renameLayer(layers, 1, "c"))).toBeNull();
  });

  it("accepts the id the layer already has", () => {
    expect(unchanged(layers => renameLayer(layers, 1, "b"))).toEqual(makeLayers());
  });
});

describe("layers without a usable id or type", () => {
  const background = { id: "Water-fill", type: "background" } as LayerSpecification;
  const broken = [{}, { type: "background" }, { id: 3, type: {} }] as unknown as LayerSpecification[];

  it("have an empty prefix", () => {
    expect(layerPrefix("water_way line")).toBe("water");
    expect(broken.map(layer => layerPrefix(layer.id))).toEqual(["", "", ""]);
    expect(findClosestCommonPrefix([background, ...broken], 3)).toBe(1);
  });

  it("are matched by what they have", () => {
    expect(layerMatchesFilter(background, " water ", "")).toBe(true);
    expect(layerMatchesFilter(background, "water", "fill")).toBe(false);
    expect(broken.map(layer => layerMatchesFilter(layer, "", ""))).toEqual([true, true, true]);
    expect(broken.map(layer => layerMatchesFilter(layer, "back", ""))).toEqual([false, true, false]);
    expect(broken.map(layer => layerMatchesFilter(layer, "", "background"))).toEqual([false, true, false]);
  });

  it("do not add to the types", () => {
    const line = { id: "a", type: "line", source: "a" } as LayerSpecification;
    expect(layerTypes([line, ...broken, background, line])).toEqual(["line", "background"]);
  });
});
