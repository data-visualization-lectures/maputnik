import { MaputnikDriver } from "./maputnik-driver";

const selectedLayerClass = "maputnik-layer-list-item-selected";

describe("startup", () => {
  const { given, when, get, then } = new MaputnikDriver();

  beforeEach(() => {
    given.setupMockBackedResponses();
  });

  describe("state in the url", () => {
    it("opens the modal", () => {
      given.defaultStyle("rectangles-style.json");
      when.visitWithParams({ modal: "export" });
      then(get.elementByTestId("modal:export")).shouldBeVisible();
      then(get.elementByTestId("layer-list-item:rectangles")).shouldExist();
      then(get.elementByTestId("modal:export")).shouldBeVisible();
    });

    it("shows the inspect view", () => {
      given.defaultStyle("rectangles-style.json");
      when.visitWithParams({ view: "inspect" });
      then(get.elementByTestId("layer-list-item:rectangles")).shouldBeVisible();
      then(get.elementByTestId("nav:inspect-toggle")).shouldHaveAttribute("aria-pressed", "true");
    });

    it("selects the layer", () => {
      when.visitWithParams({ style: get.rectanglesStyleUrl(), layer: "-~1" });
      then(get.elementByTestId("layer-list-item:rectangles")).shouldHaveClass(selectedLayerClass);
      then(get.elementByTestId("layer-editor.header")).shouldContainText("rectangles");
    });
  });

  // The default style is held back for as long as the steps take, see given.heldDefaultStyle
  describe("while the first style is loading", { defaultCommandTimeout: 30000 }, () => {
    beforeEach(() => {
      given.heldDefaultStyle("rectangles-style.json");
    });

    it("keeps a modal closed that was opened and closed", () => {
      when.visitWithParams({});
      when.click("nav:export");
      then(get.elementByTestId("modal:export")).shouldBeVisible();
      when.modal.close("modal:export");
      then(get.elementByTestId("modal:export")).shouldNotExist();

      when.defaultStyleArrives();
      then(get.elementByTestId("layer-list-item:rectangles")).shouldBeVisible();
      then(get.elementByTestId("modal:export")).shouldNotExist();
    });

    it("keeps a modal closed that was opened from the url", () => {
      when.visitWithParams({ modal: "export" });
      when.modal.close("modal:export");
      then(get.elementByTestId("modal:export")).shouldNotExist();

      when.defaultStyleArrives();
      then(get.elementByTestId("layer-list-item:rectangles")).shouldBeVisible();
      then(get.elementByTestId("modal:export")).shouldNotExist();
    });

    it("keeps the view and the layer of the url when a modal is opened", () => {
      when.visitWithParams({ view: "inspect", layer: "-~1" });
      when.click("nav:export");
      then(get.elementByTestId("modal:export")).shouldBeVisible();

      when.defaultStyleArrives();
      then(get.elementByTestId("layer-list-item:rectangles")).shouldHaveClass(selectedLayerClass);
      then(get.elementByTestId("nav:inspect-toggle")).shouldHaveAttribute("aria-pressed", "true");
      then(get.elementByTestId("modal:export")).shouldBeVisible();
      cy.location("search").should((search) => {
        const params = new URLSearchParams(search);
        expect(params.get("view")).to.equal("inspect");
        expect(params.get("layer")).to.match(/^\d+~1$/);
        expect(params.get("modal")).to.equal("export");
      });
    });

    it("saves edits and keeps them when the style arrives", () => {
      when.visitWithParams({});
      when.modal.open();
      when.modal.fillLayers({ type: "background", id: "early-edit" });
      then(get.elementByTestId("layer-list-item:early-edit")).shouldBeVisible();
      then(get.styleFromLocalStorage().then((style) => style.layers)).shouldDeepEqual([
        { id: "early-edit", type: "background" },
      ]);

      when.defaultStyleArrives();
      then(get.elementByTestId("layer-list-item:early-edit")).shouldBeVisible();
      then(get.elementByTestId("layer-list-item:rectangles")).shouldNotExist();
      then(get.styleFromLocalStorage().then((style) => style.layers)).shouldDeepEqual([
        { id: "early-edit", type: "background" },
      ]);
    });
  });

  it("keeps a modal closed when it is closed twice in a row", () => {
    given.defaultStyle("rectangles-style.json");
    when.visitWithParams({});
    then(get.elementByTestId("layer-list-item:rectangles")).shouldBeVisible();
    when.click("nav:export");
    when.modal.closeTwice("modal:export");
    when.wait(200);
    then(get.elementByTestId("modal:export")).shouldNotExist();
  });

  it("restores the edits and the selected layer after a reload", () => {
    when.visitWithParams({ style: get.rectanglesStyleUrl() });
    then(get.elementByTestId("layer-list-item:rectangles")).shouldBeVisible();
    when.modal.open();
    when.modal.fillLayers({ type: "background", id: "added" });
    then(get.elementByTestId("layer-list-item:added")).shouldBeVisible();
    when.click("layer-list-item:rectangles");
    then(get.elementByTestId("layer-list-item:rectangles")).shouldHaveClass(selectedLayerClass);

    when.reload();
    then(get.elementByTestId("layer-list-item:added")).shouldBeVisible();
    then(get.elementByTestId("layer-list-item:rectangles")).shouldHaveClass(selectedLayerClass);
  });
});
