import { describe, it, expect } from "vitest";
import { initialModalState, restoreModals, setModalOpen, toggleModalOpen } from "./modal-state";

describe("initialModalState", () => {
  it("has every modal closed, in URL order", () => {
    expect(Object.entries(initialModalState())).toEqual([
      ["settings", false],
      ["sources", false],
      ["open", false],
      ["shortcuts", false],
      ["export", false],
      ["debug", false],
      ["globalState", false],
      ["codeEditor", false],
    ]);
  });

  it("returns a new object each time", () => {
    expect(initialModalState()).not.toBe(initialModalState());
  });
});

describe("setModalOpen", () => {
  it("opens and closes only the named modal", () => {
    const opened = setModalOpen(initialModalState(), "export", true);
    expect(opened).toEqual({...initialModalState(), export: true});
    expect(setModalOpen(opened, "export", false)).toEqual(initialModalState());
  });

  it("keeps a closed modal closed when closed again", () => {
    expect(setModalOpen(initialModalState(), "open", false)).toEqual(initialModalState());
  });

  it("does not change the given state", () => {
    const isOpen = initialModalState();
    setModalOpen(isOpen, "settings", true);
    expect(isOpen).toEqual(initialModalState());
  });
});

describe("toggleModalOpen", () => {
  it("flips only the named modal", () => {
    const opened = toggleModalOpen({...initialModalState(), debug: true}, "sources");
    expect(opened).toEqual({...initialModalState(), debug: true, sources: true});
    expect(toggleModalOpen(opened, "sources")).toEqual({...initialModalState(), debug: true});
  });

  it("does not change the given state", () => {
    const isOpen = initialModalState();
    toggleModalOpen(isOpen, "shortcuts");
    expect(isOpen).toEqual(initialModalState());
  });
});

describe("restoreModals", () => {
  it("opens the restored modals and keeps the ones already open", () => {
    const isOpen = {...initialModalState(), settings: true};
    expect(restoreModals(isOpen, {export: true, codeEditor: true}))
      .toEqual({...initialModalState(), settings: true, export: true, codeEditor: true});
    expect(isOpen).toEqual({...initialModalState(), settings: true});
  });

  it("keeps unknown names", () => {
    expect(restoreModals(initialModalState(), {unknown: true}))
      .toEqual({...initialModalState(), unknown: true});
  });
});
