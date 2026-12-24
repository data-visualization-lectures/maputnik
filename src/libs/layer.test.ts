import { describe, it, expect } from "vitest";
import {
  uniqueLayerListId,
  uniqueLayerListIds,
  layerIndexFromSortableId,
  layerIdFromSortableId,
  selectedIndexAfterMove,
} from "./layer";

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
