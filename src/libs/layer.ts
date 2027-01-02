import {latest} from "@maplibre/maplibre-gl-style-spec";
import { arrayMoveMutable } from "array-move";
import clamp from "lodash.clamp";
import cloneDeep from "lodash.clonedeep";
import { type LayerSpecification } from "maplibre-gl";


export function changeType(layer: LayerSpecification, newType: string): LayerSpecification {
  const changedPaintProps: LayerSpecification["paint"] = { ...layer.paint };
  Object.keys(changedPaintProps).forEach(propertyName => {
    if(!(propertyName in latest["paint_" + newType])) {
      delete changedPaintProps[propertyName as keyof LayerSpecification["paint"]];
    }
  });

  const changedLayoutProps: LayerSpecification["layout"] = { ...layer.layout };
  Object.keys(changedLayoutProps).forEach(propertyName => {
    if(!(propertyName in latest["layout_" + newType])) {
      delete changedLayoutProps[propertyName as keyof LayerSpecification["layout"]];
    }
  });

  return {
    ...layer,
    paint: changedPaintProps,
    layout: changedLayoutProps,
    type: newType
  } as LayerSpecification;
}

/** A {@property} in either the paint our layout {@group} has changed
 * to a {@newValue}.
 */
export function changeProperty(layer: LayerSpecification, group: keyof LayerSpecification | null, property: string, newValue: any) {
  // Remove the property if undefined
  if(newValue === undefined) {
    if(group) {
      const newLayer: any = {
        ...layer,
        // Change object so the diff works in ./src/components/map/MaplibreGlMap.jsx
        [group]: {
          ...layer[group] as any
        }
      };
      delete newLayer[group][property];

      // Remove the group if it is now empty
      if(Object.keys(newLayer[group]).length < 1) {
        delete newLayer[group];
      }
      return newLayer;
    } else {
      const newLayer: any = {
        ...layer
      };
      delete newLayer[property];
      return newLayer;
    }
  }
  else {
    if(group) {
      return {
        ...layer,
        [group]: {
          ...layer[group] as any,
          [property]: newValue
        }
      };
    } else {
      return {
        ...layer,
        [property]: newValue
      };
    }
  }
}

// The layers of an invalid style can lack an id or a type, or have one that is
// not a string. Such a layer still has to be listed, so that it can be fixed.
function toText(value: unknown): string {
  return typeof value === "string" ? value : "";
}

export function layerPrefix(name: string | undefined) {
  return toText(name).replace(" ", "-").replace("_", "-").split("-")[0];
}

/**
 * Sortable/list row id that stays unique even when `layer.id` is duplicated.
 * Occurrence is 0-based in list order (first "foo" → 0, second "foo" → 1).
 */
export function uniqueLayerListId(layerId: string, occurrence: number): string {
  return `layers-list-${layerId}-${occurrence}`;
}

export function uniqueLayerListIds(layers: {id: string}[]): string[] {
  const seen = new Map<string, number>();
  return layers.map((layer) => {
    const occurrence = seen.get(layer.id) ?? 0;
    seen.set(layer.id, occurrence + 1);
    return uniqueLayerListId(layer.id, occurrence);
  });
}

export function layerIndexFromSortableId(
  layers: {id: string}[],
  sortableId: string | number
): number {
  return uniqueLayerListIds(layers).indexOf(String(sortableId));
}

export function layerIdFromSortableId(
  layers: {id: string}[],
  sortableId: string | number
): string {
  const index = layerIndexFromSortableId(layers, sortableId);
  return index === -1 ? String(sortableId) : layers[index].id;
}

export function findClosestCommonPrefix(layers: LayerSpecification[], idx: number) {
  const currentLayerPrefix = layerPrefix(layers[idx].id);
  let closestIdx = idx;
  for (let i = idx; i > 0; i--) {
    const previousLayerPrefix = layerPrefix(layers[i-1].id);
    if(previousLayerPrefix === currentLayerPrefix) {
      closestIdx = i - 1;
    } else {
      return closestIdx;
    }
  }
  return closestIdx;
}

/**
 * Returns the index of the selected layer after the layer at {@oldIndex}
 * has been moved to {@newIndex}, so that the same layer stays selected.
 */
export function selectedIndexAfterMove(selectedIndex: number, oldIndex: number, newIndex: number): number {
  if (selectedIndex === oldIndex) return newIndex;
  if (oldIndex < selectedIndex && selectedIndex <= newIndex) return selectedIndex - 1;
  if (newIndex <= selectedIndex && selectedIndex < oldIndex) return selectedIndex + 1;
  return selectedIndex;
}

/**
 * Moves the layer at {@oldIndex} to {@newIndex}, clamping both to the list.
 * Returns null when there is nothing to move.
 */
export function moveLayer(layers: LayerSpecification[], selectedIndex: number, oldIndex: number, newIndex: number): { layers: LayerSpecification[], selectedIndex: number } | null {
  const from = clamp(oldIndex, 0, layers.length - 1);
  const to = clamp(newIndex, 0, layers.length - 1);
  if (from === to) return null;

  const changedLayers = layers.slice(0);
  arrayMoveMutable(changedLayers, from, to);
  return {
    layers: changedLayers,
    selectedIndex: selectedIndexAfterMove(selectedIndex, from, to),
  };
}

/** Whether the layer has the given type (if any) and contains the query (if any) in its id or type. */
export function layerMatchesFilter(layer: LayerSpecification, query: string, typeFilter: string): boolean {
  if (typeFilter && layer.type !== typeFilter) {
    return false;
  }
  const normalizedQuery = query.trim().toLowerCase();
  return [layer.id, layer.type].some(text => toText(text).toLowerCase().includes(normalizedQuery));
}

/** The distinct layer types, in the order in which they first occur. */
export function layerTypes(layers: LayerSpecification[]): string[] {
  return [...new Set(layers.map(layer => toText(layer.type)).filter(type => type !== ""))];
}

/** Removes the layer at {@index} and returns the index to select afterwards. */
export function removeLayer(layers: LayerSpecification[], selectedIndex: number, index: number): { layers: LayerSpecification[], selectedIndex: number } {
  const remainingLayers = layers.slice(0);
  remainingLayers.splice(index, 1);
  let nextIndex = selectedIndex;
  if (index < nextIndex) {
    nextIndex -= 1;
  }
  nextIndex = remainingLayers.length === 0
    ? 0
    : Math.min(nextIndex, remainingLayers.length - 1);
  return { layers: remainingLayers, selectedIndex: nextIndex };
}

/** Returns "{@id}-copy", or the first of "{@id}-copy-2", "{@id}-copy-3", … when that is taken. */
function uniqueCopyId(layers: LayerSpecification[], id: string): string {
  const usedIds = new Set(layers.map(layer => layer.id));
  const copyId = id + "-copy";
  let uniqueId = copyId;
  for (let n = 2; usedIds.has(uniqueId); n++) {
    uniqueId = `${copyId}-${n}`;
  }
  return uniqueId;
}

/**
 * Inserts a copy of the layer at {@index} in front of the original, under an
 * unused id. The same layer stays selected, except that the copy takes over the
 * selection when the selected layer itself is duplicated.
 */
export function duplicateLayer(layers: LayerSpecification[], selectedIndex: number, index: number): { layers: LayerSpecification[], selectedIndex: number } {
  const changedLayers = layers.slice(0);
  const clonedLayer = cloneDeep(changedLayers[index]);
  clonedLayer.id = uniqueCopyId(layers, clonedLayer.id);
  changedLayers.splice(index, 0, clonedLayer);
  return {
    layers: changedLayers,
    selectedIndex: index < selectedIndex ? selectedIndex + 1 : selectedIndex,
  };
}

export function replaceLayer(layers: LayerSpecification[], index: number, layer: LayerSpecification): LayerSpecification[] {
  const changedLayers = layers.slice(0);
  changedLayers[index] = layer;
  return changedLayers;
}

/**
 * Changes the id of the layer at {@index}.
 * Returns null when another layer already has that id.
 */
export function renameLayer(layers: LayerSpecification[], index: number, newId: string): LayerSpecification[] | null {
  if (layers.some((layer, i) => i !== index && layer.id === newId)) return null;
  return replaceLayer(layers, index, { ...layers[index], id: newId });
}

export function toggleLayerVisibility(layers: LayerSpecification[], index: number): LayerSpecification[] {
  const layer = { ...layers[index] };
  const changedLayout = "layout" in layer ? { ...layer.layout } : {};
  changedLayout.visibility = changedLayout.visibility === "none" ? "visible" : "none";
  layer.layout = changedLayout;
  return replaceLayer(layers, index, layer);
}
