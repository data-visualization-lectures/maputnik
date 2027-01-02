import cloneDeep from "lodash.clonedeep";
import { unset } from "lodash";
import { type StyleSpecification, type ValidationError } from "maplibre-gl";
import { validateStyleMin } from "@maplibre/maplibre-gl-style-spec";
import { type MappedError } from "./definitions";

/** Keeps only the first layer of each id, or returns undefined if no id is used twice. */
function withoutDuplicateLayers(style: StyleSpecification): StyleSpecification | undefined {
  const foundIds = new Set<string>();
  const layers = style.layers.filter(layer => {
    if (typeof layer.id !== "string") return true;
    if (foundIds.has(layer.id)) return false;
    foundIds.add(layer.id);
    return true;
  });
  return layers.length < style.layers.length ? { ...style, layers } : undefined;
}

/**
 * Validates a style against the style spec.
 *
 * `errors` are shaped for display. `dirtyMapStyle` is a copy of the style with
 * the erroneous parts removed, or undefined if there is nothing to remove. Layers
 * repeating an earlier id are left out of it, because the map rejects the whole
 * style otherwise, so its layer indexes can differ from those of the given style.
 * The given style is not modified.
 */
export function validateStyle(style: StyleSpecification): { errors: MappedError[], dirtyMapStyle?: StyleSpecification } {
  const errors: ValidationError[] = validateStyleMin(style) || [];
  // The validate function doesn't give us errors for duplicate error with
  // empty string for layer.id, manually deal with that here.
  const layerErrors: (Error | ValidationError)[] = [];
  if (style && style.layers) {
    const foundLayers = new Map();
    style.layers.forEach((layer, index) => {
      if (layer.id === "" && foundLayers.has(layer.id)) {
        const error = new Error(
          `layers[${index}]: duplicate layer id [empty_string], previously used`
        );
        layerErrors.push(error);
      }
      foundLayers.set(layer.id, true);
    });
  }

  const mappedErrors: MappedError[] = layerErrors.concat(errors).map(error => {
    // Special case: Duplicate layer id
    const dupMatch = error.message.match(/layers\[(\d+)\]: (duplicate layer id "?(.*)"?, previously used)/);
    if (dupMatch) {
      const [, index, message] = dupMatch;
      return {
        message: error.message,
        parsed: {
          type: "layer",
          data: {
            index: parseInt(index, 10),
            key: "id",
            message,
          }
        }
      };
    }

    // Special case: Invalid source
    const invalidSourceMatch = error.message.match(/layers\[(\d+)\]: (source "(?:.*)" not found)/);
    if (invalidSourceMatch) {
      const [, index, message] = invalidSourceMatch;
      return {
        message: error.message,
        parsed: {
          type: "layer",
          data: {
            index: parseInt(index, 10),
            key: "source",
            message,
          }
        }
      };
    }

    const layerMatch = error.message.match(/layers\[(\d+)\]\.(?:(\S+)\.)?(\S+): (.*)/);
    if (layerMatch) {
      const [, index, group, property, message] = layerMatch;
      const key = (group && property) ? [group, property].join(".") : property;
      return {
        message: error.message,
        parsed: {
          type: "layer",
          data: {
            index: parseInt(index, 10),
            key,
            message
          }
        }
      };
    }
    else {
      return {
        message: error.message,
      };
    }
  });

  let dirtyMapStyle: StyleSpecification | undefined = undefined;
  if (errors.length > 0) {
    dirtyMapStyle = cloneDeep(style);

    for (const error of errors) {
      const { message } = error;
      if (message) {
        const objPath = message.split(":")[0];
        // Errors can be deply nested for example 'layers[0].filter[1][1][0]' we only care upto the property 'layers[0].filter'
        const unsetPath = objPath.match(/^\S+?\[\d+\]\.[^[]+/)?.[0];
        // Errors about a whole layer ('layers[1]: duplicate layer id …') or the root have no property to remove
        if (unsetPath) {
          unset(dirtyMapStyle, unsetPath);
        }
      }
    }
  }

  // After the removals above, which rely on the original layer indexes
  if (style?.layers) {
    dirtyMapStyle = withoutDuplicateLayers(dirtyMapStyle ?? style) ?? dirtyMapStyle;
  }

  return { errors: mappedErrors, dirtyMapStyle };
}
