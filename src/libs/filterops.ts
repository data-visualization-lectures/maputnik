import latest from "@maplibre/maplibre-gl-style-spec/dist/latest.json";

export const combiningFilterOps = ["all", "any", "none"];
export const setFilterOps = ["in", "!in"];
export const otherFilterOps = Object
  .keys(latest.filter_operator.values)
  .filter(op => combiningFilterOps.indexOf(op) < 0);

/**
 * Whether a single (legacy) filter row from the filter editor has enough
 * input to be written to the style. A row that only compares against an
 * empty value (e.g. a freshly added `["==", "name", ""]`) is not ready,
 * because applying it would hide every feature of the layer.
 */
export function isFilterReady(filter: unknown[]): boolean {
  const op = filter[0];
  if (op === "has" || op === "!has") {
    return true;
  }
  return filter.slice(2).some(arg => arg !== "" && arg !== undefined && arg !== null);
}
