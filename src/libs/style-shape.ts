function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function expected(type: string, path: string, value: unknown): string {
  if (value === undefined) {
    return `missing required property "${path}"`;
  }
  const found = value === null ? "null" : Array.isArray(value) ? "array" : typeof value;
  return `${path}: ${type} expected, ${found} found`;
}

/**
 * Checks that a value has the structure the app needs to work with a style at
 * all: `sources` holding objects and a `layers` array holding objects.
 *
 * Everything else that is wrong with a style is left to `validateStyle()`, so
 * that the style can be shown along with its errors and be fixed.
 *
 * Returns what is wrong, or undefined if the value can be used.
 */
export function findStyleShapeError(style: unknown): string | undefined {
  if (!isObject(style) || Array.isArray(style)) {
    return expected("object", "style", style);
  }

  const { sources, layers } = style;
  if (!isObject(sources)) {
    return expected("object", "sources", sources);
  }
  for (const [id, source] of Object.entries(sources)) {
    if (!isObject(source)) {
      return expected("object", `sources.${id}`, source);
    }
  }

  if (!Array.isArray(layers)) {
    return expected("array", "layers", layers);
  }
  const badIndex = layers.findIndex(layer => !isObject(layer));
  if (badIndex !== -1) {
    return expected("object", `layers[${badIndex}]`, layers[badIndex]);
  }
}
