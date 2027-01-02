import {diff} from "@maplibre/maplibre-gl-style-spec";
import type {LayerSpecification, StyleSpecification} from "maplibre-gl";

type Change = ReturnType<typeof diff>[number];

// The arguments of a change that identify what was changed. Whole styles,
// layers and sources are too long to show.
function messageArgs({command, args}: Change): unknown[] {
  const values: unknown[] = args;
  switch (command) {
    case "setStyle":
      return [];
    case "addLayer":
      return [(values[0] as LayerSpecification).id];
    case "addSource":
    case "setGeoJSONSourceData":
      return [values[0]];
    case "setPaintProperty":
    case "setLayoutProperty":
      // The last argument is the paint class, which is usually null
      return values[3] ? values : values.slice(0, 3);
    default:
      return values;
  }
}

function formatArg(value: unknown) {
  // A property that was removed, or a zoom limit that is not set
  if (value === undefined || value === null) return "-";
  return typeof value === "string" ? value : JSON.stringify(value);
}

function diffMessages(beforeStyle: StyleSpecification, afterStyle: StyleSpecification) {
  return diff(beforeStyle, afterStyle).map(change =>
    [change.command, ...messageArgs(change).map(formatArg)].join(" ")
  );
}

export function undoMessages(beforeStyle: StyleSpecification, afterStyle: StyleSpecification) {
  return diffMessages(beforeStyle, afterStyle).map(m => "Undo " + m);
}
export function redoMessages(beforeStyle: StyleSpecification, afterStyle: StyleSpecification) {
  return diffMessages(beforeStyle, afterStyle).map(m => "Redo " + m);
}
