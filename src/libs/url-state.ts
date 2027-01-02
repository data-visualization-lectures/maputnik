// Computes how the app state is written to and read from the page URL.
// Nothing here touches `location` or `history`.
import hash from "string-hash";
import { type StyleSpecification } from "maplibre-gl";

export type UrlState = {
  mapStyle: StyleSpecification,
  mapState: string,
  isOpen: { [modalName: string]: boolean },
  selectedLayerIndex: number,
};

function hashStyle(mapStyle: StyleSpecification): number {
  return hash(JSON.stringify(mapStyle));
}

function setModalParam(url: URL, isOpen: UrlState["isOpen"]): void {
  const openModals = Object.entries(isOpen)
    .map(([key, val]) => (val === true ? key : null))
    .filter(val => val !== null);

  if (openModals.length > 0) {
    url.searchParams.set("modal", openModals.join(","));
  }
  else {
    url.searchParams.delete("modal");
  }
}

/** Writes the open modals only, leaving the rest of the URL as it is. */
export function buildModalUrl(href: string, isOpen: UrlState["isOpen"]): string {
  const url = new URL(href);
  setModalParam(url, isOpen);
  return url.href;
}

export function buildUrl(href: string, {mapStyle, mapState, isOpen, selectedLayerIndex}: UrlState): string {
  const url = new URL(href);
  url.searchParams.set("layer", `${hashStyle(mapStyle)}~${selectedLayerIndex}`);
  setModalParam(url, isOpen);

  // Other map states (the `filter-*` ones) leave `view` as it is.
  if (mapState === "map") {
    url.searchParams.delete("view");
  }
  else if (mapState === "inspect") {
    url.searchParams.set("view", "inspect");
  }

  return url.href;
}

export function readModals(href: string): { [modalName: string]: true } | undefined {
  const modalParam = new URL(href).searchParams.get("modal");
  if (!modalParam) {
    return undefined;
  }
  const modals: { [modalName: string]: true } = {};
  modalParam.split(",").forEach(modalName => {
    modals[modalName] = true;
  });
  return modals;
}

export function readView(href: string): string | null {
  return new URL(href).searchParams.get("view");
}

/**
 * Index of the layer named by `?layer=<hash>~<index>`, provided the hash is
 * that of `mapStyle` (or `-`, which matches any style) and the layer exists.
 */
export function readSelectedLayer(href: string, mapStyle: StyleSpecification): number | undefined {
  const param = new URL(href).searchParams.get("layer");
  if (!param) {
    return undefined;
  }

  const [hashVal, indexVal] = param.split("~");
  if (hashVal !== "-" && hashStyle(mapStyle) !== parseInt(hashVal, 10)) {
    return undefined;
  }

  const index = parseInt(indexVal, 10);
  if (!mapStyle.layers?.[index]) {
    console.warn(`No layer to select for URL parameter layer=${param}`);
    return undefined;
  }
  return index;
}
