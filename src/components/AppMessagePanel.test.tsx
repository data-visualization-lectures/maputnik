import { createInstance } from "i18next";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { I18nextProvider, initReactI18next } from "react-i18next";
import { describe, expect, it } from "vitest";
import AppMessagePanel from "./AppMessagePanel";
import ja from "../locales/ja/translation.json";

function render(lng: string, layerId: string, message: string) {
  const i18n = createInstance();
  i18n.use(initReactI18next).init({
    lng,
    resources: { ja: { translation: ja } },
    keySeparator: false,
    nsSeparator: false,
    fallbackLng: false,
    interpolation: { escapeValue: false },
    initAsync: false,
  });
  return renderToStaticMarkup(
    <I18nextProvider i18n={i18n}>
      <AppMessagePanel
        errors={[{ message: "", parsed: { type: "layer", data: { index: 0, key: "id", message } } }]}
        mapStyle={{ version: 8, sources: {}, layers: [{ id: layerId, type: "background" }] }}
        selectedLayerIndex={0}
      />
    </I18nextProvider>
  );
}

describe("AppMessagePanel", () => {
  it("translates a layer error and keeps the layer id highlighted", () => {
    expect(render("ja", "aaa", "duplicate layer id")).toContain("レイヤ<span>&#x27;aaa&#x27;</span>: duplicate layer id");
  });

  it("shows the English text when there is no translation", () => {
    expect(render("en", "aaa", "duplicate layer id")).toContain("Layer <span>&#x27;aaa&#x27;</span>: duplicate layer id");
  });

  it("does not read the layer id or the error message as markup", () => {
    expect(render("ja", "<1>a</1>", "expected <b>")).toContain("<span>&#x27;&lt;1&gt;a&lt;/1&gt;&#x27;</span>: expected &lt;b&gt;");
  });
});
