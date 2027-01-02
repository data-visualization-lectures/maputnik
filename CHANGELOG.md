## main

### ✨ Features and improvements
- Added translation to "Links" in debug modal
- Improve layer list, toolbar, and modal accessibility: always-visible selected/focused layer actions, delete confirmation, Undo/Redo controls, live regions, empty-layer CTA, and Export labeling
- Add support for hillshade's color arrays and relief-color elevation expression
- Change layers icons to make them a bit more distinct
- Remove `@mdi` packages in favor of `react-icons`
- Add ability to control the projection of the map - either globe or mercator
- Add markdown support for doc related to the style-spec fields
- Added global state modal to allow editing the global state
- Added color highlight for problematic properties
- Upgraded codemirror from version 5 to version 6
- Add code editor to allow editing the entire style
- Add support for sprite object in setting modal
- Improve color picker UX: inline validation with last valid swatch, accessible swatch button, and Escape/outside-click dismiss
- Add a guided expression builder for common `get`, `match`, `case`, and zoom `interpolate`/`step` patterns, with the JSON editor kept as an Advanced tab
- Replace icon-only zoom/data/expression conversion buttons with an explicit `fx` menu (`Expression…`, `Data stops`, `Zoom stops`)
- Allow letter keyboard shortcuts whenever focus is not in a text field, dropdown, or code editor
- Add collapsible layer list and editor panels, a map-only mode, and overlay drawers on narrow screens
- Keep the layer list visible while the style code editor is open, and replace the full-width close control with a compact header
- Collapse overflowing toolbar actions into an accessible More menu on narrow widths, and show icon-only actions with tooltips
- Add a dedicated Inspect toggle in the toolbar
- Fix toolbar action overflow using `overflow-y` instead of `overflow-x`
- Add a sticky search and type filter to the layer list
- Keep a newly added filter row out of the style until a value is entered, so adding a filter no longer hides every feature of the layer
- Open the layer editor when a layer is picked from the list on narrow screens, with a button to go back to the layers list
- Allow keyboard reordering of layers in the layer list and use unique sortable IDs so duplicate layer IDs do not break drag-and-drop
- Remove the desktop CLI (`desktop/`), its release assets, and the Docker image: this project is only provided as a web app
- Move style validation out of the `App` component into a tested helper, with no change in behavior
- Move the API key replacement and the source metadata fetching out of `App.tsx` into `src/libs`, without changing behavior
- Move layer operation logic from the App component into tested pure functions
- Move the URL state calculations out of `App.tsx` into tested pure functions
- Move the keyboard shortcut handling out of the `App` component into `libs/app-shortcuts`
- Move the rendering of the modals out of `App.tsx` into a stateless `AppModals` component
- Add regression tests for the startup behavior: restoring state from the URL, and modals and edits while the first style is still loading
- Make the layer drag-and-drop E2E test wait for the list to register the drag before dropping
- Remove the unused `cors` and `@types/cors` development dependencies
- Move the saving and the undo/redo history of the style out of `App.tsx` into a tested `StyleSession` class, without changing behavior
- Move the modal open/close state calculations out of the `App` component into tested helpers, with no change in behavior
- _...Add new stuff here..._

### 🐞 Bug fixes
- Keep a modal closed when its close button is activated twice, and restore open modals from the URL only once at startup so a slow first style can not reopen a modal that was just closed

- Fix TypeScript errors in the Protomaps proxy, expression builder, and modal Cypress spec, and fix indentation lint errors in `src/config`
- Run the type check again as part of `npm run build`
- Fix data function editing mutating the style object in place and dropping a `default` of `0`
- Fix zoom stop inputs losing focus while their value is edited
- Fix converting an unset property to data stops throwing an error
- Fix the selected layer not being scrolled into view in the layer list
- Keep the same layer selected when another layer is moved across it, and ignore selections of unknown layers
- Fix purging stored styles skipping entries and removing the panel layout preference
- Keep focus on the control a closing popup returned it to when Escape is pressed, instead of always blurring it
- Upgrade Cypress to 15.21.2 so the E2E tests run on current Chrome
- Start Chrome with software WebGL in the E2E tests so the map renders on CI runners without a GPU
- Stop building on macOS in CI: the job only repeated the web build and lint, and its runner was rarely available
- Keep and save edits made while the first style is still loading instead of replacing them when it arrives
- Apply modal open/close changes in order so a deferred close can not undo another modal change
- Destroy the JSON code editor instance when it is unmounted
- Load the Protomaps Light gallery style from a same-origin snapshot and proxy `api.protomaps.com` so production no longer fails CORS when opening a gallery style
- Remove a duplicate `useTranslation` import that crashed the Vite dev build of the layer list
- Fixed the Expression editor (for long expressions) being able to be float under other components further down
- Fixed an issue when clicking on a popup and then clicking on the map again
- Fix modal close button possition
- Fixed an issue with the generation of tranlations
- Fix missing spec info when clicking next to a property
- Fix Firefox open file that stopped working due to react upgrade
- Fix issue with missing bottom error panel
- Fixed headers in left panes (Layers list and Layer editor) to remain visible when scrolling
- Fix error when using a source from localhost
- Fix toolbar action overflow using `overflow-y` instead of `overflow-x`
- Sync translation keys across all languages: add missing strings and remove unused ones
- Fix undo/redo keyboard shortcuts saving the style and marking it as edited when there is nothing to undo or redo
- Keep the view and the selected layer given in the URL when a modal is opened or closed while the first style is still loading
- Fix undo/redo messages showing `[object Object]` and staying on screen after a further edit
- Fix layers ending up with the same ID when duplicating a layer twice or renaming it to an ID already in use, which froze the map; keep the same layer selected when another one is duplicated, and keep drawing the map for styles that already contain duplicate layer IDs
- Fix Ctrl+Shift+Z undoing instead of redoing on Windows and Linux, and show the platform's undo/redo keys in the shortcuts modal
- Fix a blank page, also after a reload, caused by an invalid or damaged style: show what is wrong with it, or open the default style when the saved one cannot be read
- Fix the font and icon name suggestions getting lost or showing another style's names when switching styles or when both lists load at once, and an unhandled error for an invalid `glyphs` URL
- Fix the source and source layer choices showing those of a previously opened or edited style when its TileJSON arrives late or a source definition changes, and an error when switching styles while sources are loading
- Translate the "Layer" line of the error panel, and stop the `m` shortcut from throwing with the OpenLayers renderer
- _...Add new stuff here..._

## 3.0.0

### ✨ Features and improvements
- Fix radio/delete filter buttons styling regression
- Add german translation
- Use same version number for web and desktop versions
- Add scheme type options for vector/raster tile
- Add `tileSize` field for raster and raster-dem tile sources
- Update Protomaps Light gallery style to v4
- Add support to edit local files on the file system if supported by the browser
- Upgrade to MapLibre LG JS v5
- Upgrade Vite 6 and Cypress 14 ([#970](https://github.com/maplibre/maputnik/pull/970))
- Upgrade OpenLayers from v6 to v10
- When loading a style into localStorage that causes a QuotaExceededError, purge localStorage and retry
- Remove react-autobind dependency
- Remove usage of legacy `childContextTypes` API
- Refactor Field components to use arrow function syntax
- Replace react-autocomplete with Downshift in the autocomplete component
- Add LocationIQ as supported map provider with access token field and gallery style
- Use maputnik go binary for the docker image to allow file watching
- Revmove support for `debug` and `localport` url parameters
- Replace react-sortable-hoc with dnd-kit to avoid react console warnings and also use a maintained library

### 🐞 Bug fixes

- Fix incorrect handing of network error response (#944)
- Show an error when adding a layer with a duplicate ID
- Replace deprecated `ReactDOM.render` usage with `createRoot` and drop the
  `DOMNodeRemoved` cleanup hack

## 2.1.1

### ✨ Features and improvements

- Add GitHub workflows for releasing new versions
- Update desktop build to pull from this repo (#922)

## 2.0.0

- Update MapLibre to version 4 (#872)
- Start continuous deployment of maputnik website

## 1.7.0

- See release notes at https://maputnik.github.io/blog/2020/04/23/release-v1.7.0
