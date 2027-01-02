/**
 * Computes which modals are open.
 *
 * Every function returns a new object; storing it belongs to the caller.
 */

export type AppModalName =
  | "settings"
  | "sources"
  | "open"
  | "shortcuts"
  | "export"
  | "debug"
  | "globalState";

/** The code editor is not a modal dialog, but it is opened and closed like one. */
export type ModalName = AppModalName | "codeEditor";

export type ModalState = Record<ModalName, boolean>;

/** The key order is the order of the names in the `?modal=` URL parameter. */
export function initialModalState(): ModalState {
  return {
    settings: false,
    sources: false,
    open: false,
    shortcuts: false,
    export: false,
    debug: false,
    globalState: false,
    codeEditor: false,
  };
}

export function setModalOpen(isOpen: ModalState, modalName: ModalName, value: boolean): ModalState {
  return {
    ...isOpen,
    [modalName]: value,
  };
}

export function toggleModalOpen(isOpen: ModalState, modalName: ModalName): ModalState {
  return setModalOpen(isOpen, modalName, !isOpen[modalName]);
}

/**
 * Opens the modals read from the URL, leaving the others as they are. Names that
 * are no modal of the app are kept too.
 */
export function restoreModals(isOpen: ModalState, restored: { [modalName: string]: true }): ModalState {
  return {
    ...isOpen,
    ...restored,
  };
}
