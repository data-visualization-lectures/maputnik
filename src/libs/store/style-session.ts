import { type IStyleStore, type OnStyleChangedCallback, type OnStyleChangedOpts, type StyleSpecificationWithId } from "../definitions";
import { RevisionStore } from "../revisions";
import { createStyleStore } from "./style-store-factory";

/**
 * Saves the style being edited and keeps its undo/redo history.
 *
 * It does not hold the style on display: the caller applies the styles it gets
 * from `open()`, `undo()` and `redo()`, and reports every change back.
 */
export class StyleSession {
  private revisionStore = new RevisionStore();
  private styleStore: IStyleStore | null = null;
  // True once the style was changed by anything other than the initial load
  private styleEdited = false;

  get canUndo(): boolean {
    return this.revisionStore.canUndo;
  }

  get canRedo(): boolean {
    return this.revisionStore.canRedo;
  }

  /** Why the stored style could not be opened, if that is the case. Known once `open()` has resolved. */
  get storedStyleError(): string | undefined {
    return this.styleStore?.storedStyleError;
  }

  /**
   * Creates the store and passes the first style to `onStyleChanged`, unless the
   * style was edited while a stored/default style was loading.
   *
   * Changes can be saved as soon as this is called, before the promise resolves.
   */
  async open(onStyleChanged: OnStyleChangedCallback): Promise<void> {
    this.styleStore = await createStyleStore(onStyleChanged, {
      onStoreCreated: (styleStore) => { this.styleStore = styleStore; },
      isStyleEdited: () => this.styleEdited,
    });
  }

  /**
   * Notes that the style is about to change. Call this before processing the
   * change, and `record()` once the style is ready to be kept.
   */
  trackEdit({ initialLoad, save }: Pick<OnStyleChangedOpts, "initialLoad" | "save">): void {
    if (!initialLoad && save) {
      this.styleEdited = true;
    }
  }

  /** Adds the style to the history, then saves it, each only if asked to. */
  record(style: StyleSpecificationWithId, { addRevision, save }: Pick<OnStyleChangedOpts, "addRevision" | "save">): void {
    if (addRevision) {
      this.revisionStore.addRevision(style);
    }
    if (save) {
      this.styleStore?.save(style);
    }
  }

  /**
   * Steps back in the history and returns the style there, or null if there is
   * nothing to undo. Does not save it.
   */
  undo(): StyleSpecificationWithId | null {
    return this.canUndo ? this.revisionStore.undo() : null;
  }

  /**
   * Steps forward in the history and returns the style there, or null if there
   * is nothing to redo. Does not save it.
   */
  redo(): StyleSpecificationWithId | null {
    return this.canRedo ? this.revisionStore.redo() : null;
  }
}
