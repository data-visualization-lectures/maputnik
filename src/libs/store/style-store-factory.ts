import { type IStyleStore, type OnStyleChangedCallback } from "../definitions";
import { getStyleUrlFromAddressbarAndRemoveItIfNeeded, loadStyleUrl } from "../urlopen";
import { StyleStore } from "./stylestore";

export type CreateStyleStoreHooks = {
  // Called as soon as the store exists, before the first style has finished loading,
  // so that edits made while the first style is still loading can already be saved.
  onStoreCreated?: (styleStore: IStyleStore) => void;
  // Tells whether the style was already edited while the stored/default style was loading.
  isStyleEdited?: () => boolean;
};

export async function createStyleStore(onStyleChanged: OnStyleChangedCallback, hooks: CreateStyleStoreHooks = {}): Promise<IStyleStore> {
  const styleUrl = getStyleUrlFromAddressbarAndRemoveItIfNeeded();
  const useStyleUrl = styleUrl && window.confirm("Load style from URL: " + styleUrl + " and discard current changes?");
  const styleStore: IStyleStore = new StyleStore();
  hooks.onStoreCreated?.(styleStore);
  if (useStyleUrl) {
    onStyleChanged(await loadStyleUrl(styleUrl), {initialLoad: true, save: false});
  } else {
    const styleToLoad = await styleStore.getLatestStyle();
    // The stored/default style can arrive late (the default one is fetched over the network).
    // Keep what the user did in the meantime instead of replacing it.
    if (!hooks.isStyleEdited?.()) {
      onStyleChanged(styleToLoad, {initialLoad: true, save: false});
    }
  }
  return styleStore;
}

export type { IStyleStore };
