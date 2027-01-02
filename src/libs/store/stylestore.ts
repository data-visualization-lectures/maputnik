import style from "../style";
import { loadStyleUrl } from "../urlopen";
import { styles as publicSources } from "../../config/styles";
import type { IStyleStore, StyleSpecificationWithId } from "../definitions";
import { findStyleShapeError } from "../style-shape";
import { LAYOUT_PANELS_STORAGE_KEY } from "../layout-prefs";

const storagePrefix = "maputnik";
const stylePrefix = "style";
const storageKeys = {
  latest: [storagePrefix, "latest_style"].join(":"),
  accessToken: [storagePrefix, "access_token"].join(":")
};

// Entries that purge() keeps even though they share the storage prefix
const preservedKeys = [storageKeys.accessToken, LAYOUT_PANELS_STORAGE_KEY];

const defaultStyleUrl = publicSources[0].url;

// Fetch a default style via URL and return it or a fallback style via callback
export function loadDefaultStyle(): Promise<StyleSpecificationWithId> {
  return loadStyleUrl(defaultStyleUrl);
}

// Return style ids and dates of all styles stored in local storage
function loadStoredStyles() {
  const styles = [];
  for (let i = 0; i < window.localStorage.length; i++) {
    const key = window.localStorage.key(i);
    if (isStyleKey(key!)) {
      styles.push(fromKey(key!));
    }
  }
  return styles;
}

function isStyleKey(key: string) {
  const parts = key.split(":");
  return parts.length === 3 && parts[0] === storagePrefix && parts[1] === stylePrefix;
}

// Load style id from key
function fromKey(key: string) {
  if (!isStyleKey(key)) {
    throw "Key is not a valid style key";
  }

  const parts = key.split(":");
  const styleId = parts[2];
  return styleId;
}

// Calculate key that identifies the style with a version
function styleKey(styleId: string) {
  return [storagePrefix, stylePrefix, styleId].join(":");
}

/** Reads a stored style, or tells why it cannot be used. */
export function parseStoredStyle(json: string): { style: StyleSpecificationWithId } | { error: string } {
  let storedStyle: unknown;
  try {
    storedStyle = JSON.parse(json);
  } catch (err) {
    return { error: (err as Error).message };
  }
  const error = findStyleShapeError(storedStyle);
  return error ? { error } : { style: storedStyle as StyleSpecificationWithId };
}

/** Makes the next start open the default style. The stored styles are kept. */
export function forgetLatestStyle() {
  window.localStorage.removeItem(storageKeys.latest);
}

// Manages many possible styles that are stored in the local storage
export class StyleStore implements IStyleStore {
  /**
   * List of style ids
   */
  mapStyles: string[];

  storedStyleError?: string;

  // Tile store will load all items from local storage and
  // assume they do not change will working on it
  constructor() {
    this.mapStyles = loadStoredStyles();
  }

  // Free the storage used by Maputnik (stored styles and anything else under the prefix).
  // UI preferences and the access token are kept.
  purge() {
    // Collect keys first: removing while iterating shifts the indices of later keys.
    const keys: string[] = [];
    for (let i = 0; i < window.localStorage.length; i++) {
      const key = window.localStorage.key(i);
      if (key !== null && key.startsWith(storagePrefix) && !preservedKeys.includes(key)) {
        keys.push(key);
      }
    }
    keys.forEach((key) => window.localStorage.removeItem(key));
  }

  // Find the last edited style. One that cannot be used is left in the storage
  // as it is, and the default style is returned instead.
  async getLatestStyle(): Promise<StyleSpecificationWithId> {
    if (this.mapStyles.length === 0) {
      return loadDefaultStyle();
    }
    const styleId = window.localStorage.getItem(storageKeys.latest) as string;
    const styleItem = window.localStorage.getItem(styleKey(styleId));

    if (styleItem) {
      const stored = parseStoredStyle(styleItem);
      if ("style" in stored) {
        return stored.style;
      }
      console.warn("Could not load the stored style", styleId, stored.error);
      this.storedStyleError = stored.error;
    }
    return loadDefaultStyle();
  }

  // Save current style replacing previous version
  save(mapStyle: StyleSpecificationWithId) {
    mapStyle = style.ensureStyleValidity(mapStyle);
    const key = styleKey(mapStyle.id);

    const saveFn = () => {
      window.localStorage.setItem(key, JSON.stringify(mapStyle));
      window.localStorage.setItem(storageKeys.latest, mapStyle.id);
    };

    try {
      saveFn();
    } catch (e) {
      // Handle quota exceeded error
      if (e instanceof DOMException && (
        e.code === 22 || // Firefox
        e.code === 1014 || // Firefox
        e.name === "QuotaExceededError" ||
        e.name === "NS_ERROR_DOM_QUOTA_REACHED"
      )) {
        this.purge();
        saveFn(); // Retry after clearing
      } else {
        throw e;
      }
    }
    return mapStyle;
  }
}
