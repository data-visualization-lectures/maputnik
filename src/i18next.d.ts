import "i18next";

declare module "i18next" {
  interface CustomTypeOptions {
    // Lets <Trans> take interpolation objects such as {{name}} inside elements
    allowObjectInHTMLChildren: true;
  }
}
