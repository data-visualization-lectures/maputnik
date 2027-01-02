import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import {
  createLetterShortcutHandler,
  createUndoRedoHandler,
  type ShortcutModalName,
} from "./app-shortcuts";

function element(tagName: string) {
  return { tagName, isContentEditable: false, closest: () => null, blur: vi.fn() };
}

function keyEvent(partial: Partial<Omit<KeyboardEvent, "target">> & { target?: unknown }) {
  return {
    key: "",
    keyCode: 0,
    ctrlKey: false,
    metaKey: false,
    altKey: false,
    shiftKey: false,
    target: element("BODY"),
    preventDefault: vi.fn(),
    ...partial,
  } as unknown as KeyboardEvent;
}

const fakeDocument = {
  activeElement: element("BODY"),
  body: { focus: vi.fn() },
};

beforeEach(() => {
  fakeDocument.activeElement = element("BODY");
  fakeDocument.body.focus.mockClear();
  vi.stubGlobal("document", fakeDocument);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

function letterSetup() {
  const calls: string[] = [];
  const state = { shortcutsOpen: false };
  const handler = createLetterShortcutHandler({
    isShortcutsOpen: () => state.shortcutsOpen,
    closeShortcuts: () => calls.push("close"),
    actions: {
      toggleModal: (modal) => calls.push(`toggle:${modal}`),
      toggleInspect: () => calls.push("inspect"),
      focusMap: () => calls.push("focusMap"),
    },
  });
  return { calls, state, handler };
}

describe("letter shortcuts", () => {
  const modals: [string, ShortcutModalName][] = [
    ["?", "shortcuts"],
    ["o", "open"],
    ["e", "export"],
    ["d", "sources"],
    ["s", "settings"],
    ["g", "globalState"],
    ["!", "debug"],
  ];

  it.each(modals)("closes the shortcuts modal, then toggles a modal on %s", (key, modal) => {
    const { calls, handler } = letterSetup();
    handler(keyEvent({ key }));
    expect(calls).toEqual(["close", `toggle:${modal}`]);
  });

  it.each([["i", "inspect"], ["m", "focusMap"]])("closes the shortcuts modal, then acts on %s", (key, action) => {
    const { calls, handler } = letterSetup();
    handler(keyEvent({ key }));
    expect(calls).toEqual(["close", action]);
  });

  it("does nothing for other keys", () => {
    const { calls, handler } = letterSetup();
    handler(keyEvent({ key: "x" }));
    handler(keyEvent({ key: "O" }));
    expect(calls).toEqual([]);
  });

  it("ignores ctrl, meta and alt chords but not shift", () => {
    const { calls, handler } = letterSetup();
    handler(keyEvent({ key: "o", ctrlKey: true }));
    handler(keyEvent({ key: "o", metaKey: true }));
    handler(keyEvent({ key: "o", altKey: true }));
    expect(calls).toEqual([]);

    handler(keyEvent({ key: "?", shiftKey: true }));
    expect(calls).toEqual(["close", "toggle:shortcuts"]);
  });

  it("is ignored while the event target or the focused element is a text field", () => {
    const { calls, handler } = letterSetup();
    handler(keyEvent({ key: "o", target: element("INPUT") }));
    fakeDocument.activeElement = element("SELECT");
    handler(keyEvent({ key: "o" }));
    expect(calls).toEqual([]);
  });

  it("works from a text field while the shortcuts modal is open, read at key press time", () => {
    const { calls, state, handler } = letterSetup();
    state.shortcutsOpen = true;
    handler(keyEvent({ key: "o", target: element("INPUT") }));
    expect(calls).toEqual(["close", "toggle:open"]);
  });

  it("leaves a text field on Escape, even with a modifier", () => {
    const { calls, handler } = letterSetup();
    const input = element("INPUT");
    handler(keyEvent({ key: "Escape", target: input, ctrlKey: true }));
    expect(input.blur).toHaveBeenCalledTimes(1);
    expect(fakeDocument.body.focus).toHaveBeenCalledTimes(1);
    expect(calls).toEqual([]);
  });

  it("keeps focus on controls on Escape", () => {
    const { calls, state, handler } = letterSetup();
    state.shortcutsOpen = true;
    const button = element("BUTTON");
    handler(keyEvent({ key: "Escape", target: button }));
    expect(button.blur).not.toHaveBeenCalled();
    expect(fakeDocument.body.focus).not.toHaveBeenCalled();
    expect(calls).toEqual([]);
  });
});

describe("undo/redo shortcuts", () => {
  function press(platform: string, partial: Parameters<typeof keyEvent>[0]) {
    vi.stubGlobal("navigator", { platform });
    const onUndo = vi.fn();
    const onRedo = vi.fn();
    const event = keyEvent(partial);
    createUndoRedoHandler({ onUndo, onRedo })(event);
    return {
      undo: onUndo.mock.calls.length,
      redo: onRedo.mock.calls.length,
      prevented: vi.mocked(event.preventDefault).mock.calls.length,
    };
  }

  const undo = { undo: 1, redo: 0, prevented: 1 };
  const redo = { undo: 0, redo: 1, prevented: 1 };
  const nothing = { undo: 0, redo: 0, prevented: 0 };
  const Z = 90;
  const Y = 89;

  it("uses Cmd+Z and Cmd+Shift+Z on Mac", () => {
    expect(press("MacIntel", { keyCode: Z, metaKey: true })).toEqual(undo);
    expect(press("MacIntel", { keyCode: Z, metaKey: true, shiftKey: true })).toEqual(redo);
    expect(press("MacIntel", { keyCode: Y, metaKey: true })).toEqual(nothing);
    expect(press("MacIntel", { keyCode: Z, ctrlKey: true })).toEqual(nothing);
    expect(press("MacIntel", { keyCode: Y, ctrlKey: true })).toEqual(nothing);
  });

  it("uses Ctrl+Z and Ctrl+Y elsewhere", () => {
    expect(press("Win32", { keyCode: Z, ctrlKey: true })).toEqual(undo);
    expect(press("Win32", { keyCode: Y, ctrlKey: true })).toEqual(redo);
    expect(press("Win32", { keyCode: Z, metaKey: true })).toEqual(nothing);
  });

  it.each(["Win32", "Linux x86_64"])("maps Ctrl+Z, Ctrl+Y and Ctrl+Shift+Z on %s", (platform) => {
    expect(press(platform, { keyCode: Z, ctrlKey: true })).toEqual(undo);
    expect(press(platform, { keyCode: Y, ctrlKey: true })).toEqual(redo);
    expect(press(platform, { keyCode: Z, ctrlKey: true, shiftKey: true })).toEqual(redo);
  });

  it("ignores Ctrl+Shift+Z in a text field", () => {
    expect(press("Win32", { keyCode: Z, ctrlKey: true, shiftKey: true, target: element("INPUT") })).toEqual(nothing);
  });

  it("is ignored while the event target or the focused element is a text field", () => {
    expect(press("Win32", { keyCode: Z, ctrlKey: true, target: element("INPUT") })).toEqual(nothing);
    fakeDocument.activeElement = element("TEXTAREA");
    expect(press("Win32", { keyCode: Z, ctrlKey: true })).toEqual(nothing);
  });

  it("still works from a select", () => {
    expect(press("Win32", { keyCode: Z, ctrlKey: true, target: element("SELECT") })).toEqual(undo);
  });
});
