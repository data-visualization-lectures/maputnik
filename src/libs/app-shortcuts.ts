/**
 * Decides which app action a keyboard event triggers.
 *
 * The actions themselves, and the listener registration, belong to the caller.
 */

import { isLetterShortcutBlocked, isModifierUndoBlocked } from "./keyboard";

export type ShortcutModalName =
  | "shortcuts"
  | "open"
  | "export"
  | "sources"
  | "settings"
  | "globalState"
  | "debug";

export type LetterShortcutActions = {
  toggleModal: (modal: ShortcutModalName) => void
  toggleInspect: () => void
  focusMap: () => void
};

export type LetterShortcutOptions = {
  /** Read on every key press: letter shortcuts always work while this is true. */
  isShortcutsOpen: () => boolean
  closeShortcuts: () => void
  actions: LetterShortcutActions
};

export type UndoRedoOptions = {
  onUndo: () => void
  onRedo: () => void
};

export function isMacPlatform() {
  return navigator.platform.toUpperCase().indexOf("MAC") >= 0;
}

/** Returns a keyup handler for the unmodified shortcuts and Escape. */
export function createLetterShortcutHandler({ isShortcutsOpen, closeShortcuts, actions }: LetterShortcutOptions) {
  const shortcuts: { key: string, handler: () => void }[] = [
    { key: "?", handler: () => actions.toggleModal("shortcuts") },
    { key: "o", handler: () => actions.toggleModal("open") },
    { key: "e", handler: () => actions.toggleModal("export") },
    { key: "d", handler: () => actions.toggleModal("sources") },
    { key: "s", handler: () => actions.toggleModal("settings") },
    { key: "g", handler: () => actions.toggleModal("globalState") },
    { key: "i", handler: () => actions.toggleInspect() },
    { key: "m", handler: () => actions.focusMap() },
    { key: "!", handler: () => actions.toggleModal("debug") },
  ];

  return (e: KeyboardEvent) => {
    if (e.key === "Escape") {
      // Leave typing surfaces on Escape, but keep focus on controls such as a
      // button that a closing popup or modal has just returned focus to.
      if (isLetterShortcutBlocked(e.target)) {
        (e.target as HTMLElement).blur();
        document.body.focus();
      }
      return;
    }

    // Letter shortcuts are unmodified; modifier chords are handled by createUndoRedoHandler.
    if (e.ctrlKey || e.metaKey || e.altKey) {
      return;
    }

    const blocked = isLetterShortcutBlocked(e.target) || isLetterShortcutBlocked(document.activeElement);
    if (isShortcutsOpen() || !blocked) {
      const shortcut = shortcuts.find((shortcut) => {
        return (shortcut.key === e.key);
      });

      if (shortcut) {
        closeShortcuts();
        shortcut.handler();
      }
    }
  };
}

/** Returns a keydown handler for undo/redo. */
export function createUndoRedoHandler({ onUndo, onRedo }: UndoRedoOptions) {
  return (e: KeyboardEvent) => {
    if (isModifierUndoBlocked(e.target) || isModifierUndoBlocked(document.activeElement)) {
      return;
    }

    if (isMacPlatform()) {
      if (e.metaKey && e.shiftKey && e.keyCode === 90) {
        e.preventDefault();
        onRedo();
      }
      else if (e.metaKey && e.keyCode === 90) {
        e.preventDefault();
        onUndo();
      }
    }
    else {
      if (e.ctrlKey && e.shiftKey && e.keyCode === 90) {
        e.preventDefault();
        onRedo();
      }
      else if (e.ctrlKey && e.keyCode === 90) {
        e.preventDefault();
        onUndo();
      }
      else if (e.ctrlKey && e.keyCode === 89) {
        e.preventDefault();
        onRedo();
      }
    }
  };
}
