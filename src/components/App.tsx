import React from "react";
import buffer from "buffer";
import get from "lodash.get";
import { type Map, type LayerSpecification, type StyleSpecification } from "maplibre-gl";
import latest from "@maplibre/maplibre-gl-style-spec/dist/latest.json";

import MapMaplibreGl from "./MapMaplibreGl";
import MapOpenLayers from "./MapOpenLayers";
import CodeEditor from "./CodeEditor";
import LayerList from "./LayerList";
import LayerEditor from "./LayerEditor";
import AppToolbar, { type MapState } from "./AppToolbar";
import AppLayout, {type AppLayoutHandle} from "./AppLayout";
import MessagePanel from "./AppMessagePanel";

import AppModals from "./AppModals";
import EmptyLayersState from "./EmptyLayersState";

import { downloadGlyphsMetadata, downloadSpriteMetadata } from "../libs/metadata";
import style from "../libs/style";
import { createLatestRequestTracker } from "../libs/latest-request";
import { applyAccessTokens } from "../libs/access-token-url";
import { fetchSourceLayers, type SourcesWithLayers } from "../libs/source-layers";
import { undoMessages, redoMessages } from "../libs/diffmessage";
import { duplicateLayer, moveLayer, removeLayer, renameLayer, replaceLayer, toggleLayerVisibility } from "../libs/layer";
import { findStyleShapeError } from "../libs/style-shape";
import { validateStyle } from "../libs/style-validation";
import { StyleSession } from "../libs/store/style-session";
import LayerWatcher from "../libs/layerwatcher";
import { tokens } from "../config/tokens";
import isEqual from "lodash.isequal";
import { type MapOptions } from "maplibre-gl";
import { type MappedError, type OnStyleChangedOpts, type StyleSpecificationWithId } from "../libs/definitions";
import { createLetterShortcutHandler, createUndoRedoHandler } from "../libs/app-shortcuts";
import generateUniqueId from "../libs/document-uid";
import { buildModalUrl, buildUrl, readModals, readSelectedLayer, readView } from "../libs/url-state";
import { initialModalState, restoreModals, setModalOpen, toggleModalOpen, type ModalName, type ModalState } from "../libs/modal-state";
import { withTranslation, type WithTranslation } from "react-i18next";

// Buffer must be defined globally for @maplibre/maplibre-gl-style-spec validate() function to succeed.
window.Buffer = buffer.Buffer;

function updateRootSpec(spec: any, fieldName: string, newValues: any) {
  return {
    ...spec,
    $root: {
      ...spec.$root,
      [fieldName]: {
        ...spec.$root[fieldName],
        values: newValues
      }
    }
  };
}

type AppState = {
  errors: MappedError[],
  infos: string[],
  mapStyle: StyleSpecificationWithId,
  dirtyMapStyle?: StyleSpecification,
  selectedLayerIndex: number,
  selectedLayerOriginalId?: string,
  sources: SourcesWithLayers,
  vectorLayers: {},
  spec: any,
  mapView: {
    zoom: number,
    center: {
      lng: number,
      lat: number,
    },
  },
  maplibreGlDebugOptions: Partial<MapOptions> & {
    showTileBoundaries: boolean,
    showCollisionBoxes: boolean,
    showOverdrawInspector: boolean,
  },
  openlayersDebugOptions: {
    debugToolbox: boolean,
  },
  mapState: MapState
  isOpen: ModalState
  fileHandle: FileSystemFileHandle | null
  canUndo: boolean
  canRedo: boolean
  isAddLayerOpen: boolean
  addLayerModalKey: number
  pendingDeleteLayer: { index: number, id: string } | null
};

class AppInternal extends React.Component<WithTranslation, AppState> {
  styleSession = new StyleSession();
  layerWatcher: LayerWatcher;
  layoutRef = React.createRef<AppLayoutHandle>();
  startGlyphsRequest = createLatestRequestTracker();
  startSpriteRequest = createLatestRequestTracker();

  // Picking a layer in the list also lets the layout reveal the editor.
  onLayerListSelect = (index: number) => {
    this.onLayerSelect(index);
    this.layoutRef.current?.onLayerListSelect();
  };

  /** Number of the last call of fetchSources(), to drop the results of earlier calls. */
  latestSourcesFetch = 0;

  constructor(props: any) {
    super(props);

    this.configureKeyboardShortcuts();

    this.state = {
      errors: [],
      infos: [],
      mapStyle: style.emptyStyle,
      selectedLayerIndex: 0,
      sources: {},
      vectorLayers: {},
      mapState: "map",
      spec: latest,
      mapView: {
        zoom: 0,
        center: {
          lng: 0,
          lat: 0,
        },
      },
      isOpen: initialModalState(),
      maplibreGlDebugOptions: {
        showTileBoundaries: false,
        showCollisionBoxes: false,
        showOverdrawInspector: false,
      },
      openlayersDebugOptions: {
        debugToolbox: false,
      },
      fileHandle: null,
      canUndo: false,
      canRedo: false,
      isAddLayerOpen: false,
      addLayerModalKey: 0,
      pendingDeleteLayer: null,
    };

    this.layerWatcher = new LayerWatcher({
      onVectorLayersChange: v => this.setState({ vectorLayers: v })
    });
  }

  configureKeyboardShortcuts = () => {
    document.body.addEventListener("keyup", createLetterShortcutHandler({
      isShortcutsOpen: () => this.state.isOpen.shortcuts,
      closeShortcuts: () => this.setModal("shortcuts", false),
      actions: {
        toggleModal: (modal) => this.toggleModal(modal),
        toggleInspect: () => {
          this.setMapState(
            this.state.mapState === "map" ? "inspect" : "map"
          );
        },
        focusMap: () => {
          document.querySelector<HTMLCanvasElement>(".maplibregl-canvas")?.focus();
        },
      },
    }));
  };

  handleKeyPress = createUndoRedoHandler({
    onUndo: () => this.onUndo(),
    onRedo: () => this.onRedo(),
  });

  async componentDidMount() {
    // Before waiting for the first style: by the time it arrives the user may already
    // have opened or closed a modal, and the URL must not undo that.
    this.restoreModalsFromUrl();
    await this.styleSession.open(this.onStyleChanged);
    window.addEventListener("keydown", this.handleKeyPress);

    // Added to the errors of the style opened instead, and gone with the next change
    const storedStyleError = this.styleSession.storedStyleError;
    if (storedStyleError) {
      this.addError(this.props.t(
        "The saved style could not be loaded, so the default style was opened: {{reason}}",
        { reason: storedStyleError }
      ));
    }
  }

  componentWillUnmount() {
    window.removeEventListener("keydown", this.handleKeyPress);
  }

  addError(message: string) {
    this.setState(({ errors }) => ({ errors: [...errors, { message }] }));
  }

  updateFonts(urlTemplate: string) {
    const metadata: { [key: string]: string } = this.state.mapStyle.metadata || {} as any;
    const accessToken = metadata["maputnik:openmaptiles_access_token"] || tokens.openmaptiles;

    const glyphUrl = (typeof urlTemplate === "string") ? urlTemplate.replace("{key}", accessToken) : urlTemplate;
    const isLatest = this.startGlyphsRequest();
    // The previous style's list no longer applies while the new one is loading.
    this.setSpecValues("glyphs", []);
    downloadGlyphsMetadata(glyphUrl).then(fonts => {
      if (isLatest()) this.setSpecValues("glyphs", fonts);
    });
  }

  updateIcons(baseUrl: string) {
    const isLatest = this.startSpriteRequest();
    this.setSpecValues("sprite", []);
    downloadSpriteMetadata(baseUrl).then(icons => {
      if (isLatest()) this.setSpecValues("sprite", icons);
    });
  }

  // Updater form: the fonts and the icons can arrive before the other one is applied
  setSpecValues(fieldName: "glyphs" | "sprite", values: string[]) {
    this.setState((prevState) => ({
      spec: updateRootSpec(prevState.spec, fieldName, values)
    }));
  }

  onChangeMetadataProperty = (property: string, value: any) => {
    // If we're changing renderer reset the map state.
    if (
      property === "maputnik:renderer" &&
      value !== get(this.state.mapStyle, ["metadata", "maputnik:renderer"], "mlgljs")
    ) {
      this.setState({
        mapState: "map"
      });
    }

    const changedStyle = {
      ...this.state.mapStyle,
      metadata: {
        ...(this.state.mapStyle as any).metadata,
        [property]: value
      }
    };

    this.onStyleChanged(changedStyle);
  };

  onStyleChanged = (newStyle: StyleSpecificationWithId, opts: OnStyleChangedOpts = {}): void => {
    opts = {
      save: true,
      addRevision: true,
      initialLoad: false,
      ...opts,
    };

    // Neither shown nor saved: the style on display stays until there is one that can be used.
    const shapeError = findStyleShapeError(newStyle);
    if (shapeError) {
      this.setState({
        errors: [{ message: this.props.t("This style cannot be used: {{reason}}", { reason: shapeError }) }],
      });
      return;
    }

    this.styleSession.trackEdit(opts);

    // For the style object, find the urls that has "{key}" and insert the correct API keys
    // Without this, going from e.g. MapTiler to OpenLayers and back will lose the maptlier key.
    applyAccessTokens(newStyle);

    if (opts.initialLoad) {
      this.getInitialStateFromUrl(newStyle);
    }

    const { errors, dirtyMapStyle } = validateStyle(newStyle);

    if (newStyle.glyphs !== this.state.mapStyle.glyphs) {
      this.updateFonts(newStyle.glyphs as string);
    }
    if (newStyle.sprite !== this.state.mapStyle.sprite) {
      this.updateIcons(newStyle.sprite as string);
    }

    this.styleSession.record(newStyle, opts);

    // The undo/redo messages no longer apply once the style changes. onUndo()
    // and onRedo() set theirs after calling this.
    if (!isEqual(newStyle, this.state.mapStyle)) {
      this.setState({ infos: [] });
    }

    this.setState((prevState) => ({
      mapStyle: newStyle,
      // Until they are fetched again, list nothing for sources that were removed or redefined
      sources: Object.fromEntries(Object.entries(prevState.sources)
        .filter(([key]) => isEqual(prevState.mapStyle.sources[key], newStyle.sources[key]))),
      dirtyMapStyle: dirtyMapStyle,
      errors: errors,
      canUndo: this.styleSession.canUndo,
      canRedo: this.styleSession.canRedo,
    }), () => {
      this.fetchSources();
      this.setStateInUrl();
    });

  };

  onUndo = () => {
    const activeStyle = this.styleSession.undo();
    if (!activeStyle) return;

    const messages = undoMessages(this.state.mapStyle, activeStyle);
    this.onStyleChanged(activeStyle, { addRevision: false });
    this.setState({
      infos: messages,
    });
  };

  onRedo = () => {
    const activeStyle = this.styleSession.redo();
    if (!activeStyle) return;

    const messages = redoMessages(this.state.mapStyle, activeStyle);
    this.onStyleChanged(activeStyle, { addRevision: false });
    this.setState({
      infos: messages,
    });
  };

  onMoveLayer = (move: { oldIndex: number; newIndex: number }) => {
    const moved = moveLayer(this.state.mapStyle.layers, this.state.selectedLayerIndex, move.oldIndex, move.newIndex);
    if (!moved) return;

    this.setState({
      selectedLayerIndex: moved.selectedIndex,
    });
    this.onLayersChange(moved.layers);
  };

  onLayersChange = (changedLayers: LayerSpecification[]) => {
    const changedStyle = {
      ...this.state.mapStyle,
      layers: changedLayers
    };
    this.onStyleChanged(changedStyle);
  };

  onLayerDestroy = (index: number) => {
    const layer = this.state.mapStyle.layers[index];
    if (!layer) {
      return;
    }
    this.setState({
      pendingDeleteLayer: { index, id: layer.id },
    });
  };

  cancelLayerDestroy = () => {
    this.setState({
      pendingDeleteLayer: null,
    });
  };

  confirmLayerDestroy = () => {
    const pending = this.state.pendingDeleteLayer;
    if (!pending) {
      return;
    }

    const { layers, selectedIndex } = removeLayer(this.state.mapStyle.layers, this.state.selectedLayerIndex, pending.index);

    this.setState({
      pendingDeleteLayer: null,
      selectedLayerIndex: selectedIndex,
      selectedLayerOriginalId: layers[selectedIndex]?.id,
    });
    this.onLayersChange(layers);
  };

  openAddLayer = () => {
    this.setState({
      isAddLayerOpen: true,
      addLayerModalKey: +generateUniqueId(),
    });
  };

  closeAddLayer = () => {
    this.setState({
      isAddLayerOpen: false,
    });
  };

  onLayerCopy = (index: number) => {
    const { layers, selectedIndex } = duplicateLayer(this.state.mapStyle.layers, this.state.selectedLayerIndex, index);

    this.setState({
      selectedLayerIndex: selectedIndex,
    });
    this.onLayersChange(layers);
  };

  onLayerVisibilityToggle = (index: number) => {
    this.onLayersChange(toggleLayerVisibility(this.state.mapStyle.layers, index));
  };

  /** Returns false, leaving the style as it is, when another layer already has the id. */
  onLayerIdChange = (index: number, _oldId: string, newId: string): boolean => {
    const renamedLayers = renameLayer(this.state.mapStyle.layers, index, newId);
    if (!renamedLayers) return false;

    this.onLayersChange(renamedLayers);
    return true;
  };

  onLayerChanged = (index: number, layer: LayerSpecification) => {
    this.onLayersChange(replaceLayer(this.state.mapStyle.layers, index, layer));
  };

  setMapState = (newState: MapState) => {
    this.setState({
      mapState: newState
    }, this.setStateInUrl);
  };

  setDefaultValues = (styleObj: StyleSpecificationWithId) => {
    const metadata: { [key: string]: string } = styleObj.metadata || {} as any;
    if (metadata["maputnik:renderer"] === undefined) {
      const changedStyle = {
        ...styleObj,
        metadata: {
          ...styleObj.metadata as any,
          "maputnik:renderer": "mlgljs"
        }
      };
      return changedStyle;
    } else {
      return styleObj;
    }
  };

  openStyle = (styleObj: StyleSpecificationWithId, fileHandle: FileSystemFileHandle | null) => {
    this.setState({ fileHandle: fileHandle });
    styleObj = this.setDefaultValues(styleObj);
    this.onStyleChanged(styleObj);
  };

  async fetchSources() {
    const fetchId = ++this.latestSourcesFetch;
    const sourceList = await fetchSourceLayers(this.state.mapStyle);

    // A later call was made in the meantime, possibly for another style
    if (fetchId !== this.latestSourcesFetch) return;

    if (!isEqual(this.state.sources, sourceList)) {
      console.debug("Setting sources", sourceList);
      this.setState({
        sources: sourceList
      });
    }
  }

  _getRenderer() {
    const metadata: { [key: string]: string } = this.state.mapStyle.metadata || {} as any;
    return metadata["maputnik:renderer"] || "mlgljs";
  }

  onMapChange = (mapView: {
    zoom: number,
    center: {
      lng: number,
      lat: number,
    },
  }) => {
    this.setState({
      mapView,
    });
  };

  mapRenderer() {
    const { mapStyle, dirtyMapStyle } = this.state;

    const mapProps = {
      mapStyle: (dirtyMapStyle || mapStyle),
      replaceAccessTokens: (mapStyle: StyleSpecification) => {
        return style.replaceAccessTokens(mapStyle, {
          allowFallback: true
        });
      },
      onDataChange: (e: { map: Map }) => {
        this.layerWatcher.analyzeMap(e.map);
        this.fetchSources();
      },
    };

    const renderer = this._getRenderer();

    let mapElement;

    // Check if OL code has been loaded?
    if (renderer === "ol") {
      mapElement = <MapOpenLayers
        {...mapProps}
        onChange={this.onMapChange}
        debugToolbox={this.state.openlayersDebugOptions.debugToolbox}
        onLayerSelect={this.onLayerSelectById}
      />;
    } else {

      mapElement = <MapMaplibreGl {...mapProps}
        onChange={this.onMapChange}
        options={this.state.maplibreGlDebugOptions}
        inspectModeEnabled={this.state.mapState === "inspect"}
        highlightedLayer={this.state.mapStyle.layers[this.state.selectedLayerIndex]}
        onLayerSelect={this.onLayerSelectById} />;
    }

    let filterName;
    if (this.state.mapState.match(/^filter-/)) {
      filterName = this.state.mapState.replace(/^filter-/, "");
    }
    const elementStyle: { filter?: string } = {};
    if (filterName) {
      elementStyle.filter = `url('#${filterName}')`;
    }

    return <div style={elementStyle} className="maputnik-map__container" data-wd-key="maplibre:container">
      {mapElement}
    </div>;
  }

  setStateInUrl = () => {
    const { mapState, mapStyle, isOpen } = this.state;
    const { selectedLayerIndex } = this.state;
    const url = buildUrl(location.href, { mapStyle, mapState, isOpen, selectedLayerIndex });
    history.replaceState({ selectedLayerIndex }, "Maputnik", url);
  };

  // Modals can change before the first style arrives. `view` and `layer` are only read
  // from the URL at that point, so a modal change must not overwrite them.
  setModalsInUrl = () => {
    history.replaceState(history.state, "Maputnik", buildModalUrl(location.href, this.state.isOpen));
  };

  restoreModalsFromUrl = () => {
    const modalObj = readModals(location.href);
    if (!modalObj) {
      return;
    }

    this.setState((prevState) => ({
      isOpen: restoreModals(prevState.isOpen, modalObj)
    }));
  };

  getInitialStateFromUrl = (mapStyle: StyleSpecification) => {
    const href = location.href;

    const view = readView(href);
    if (view) {
      this.setMapState(view as MapState);
    }

    const selectedLayerIndex = readSelectedLayer(href, mapStyle);
    if (selectedLayerIndex !== undefined) {
      this.setState({
        selectedLayerIndex,
        selectedLayerOriginalId: mapStyle.layers[selectedLayerIndex].id,
      });
    }
  };

  onLayerSelect = (index: number) => {
    if (!Number.isInteger(index) || index < 0 || index >= this.state.mapStyle.layers.length) return;
    this.setState({
      selectedLayerIndex: index,
      selectedLayerOriginalId: this.state.mapStyle.layers[index].id,
    }, this.setStateInUrl);
  };

  // The map can show fewer layers than the style has, so it reports ids rather than indexes.
  onLayerSelectById = (layerId: string) => {
    this.onLayerSelect(this.state.mapStyle.layers.findIndex(layer => layer.id === layerId));
  };

  setModal(modalName: ModalName, value: boolean) {
    // Updater form: another modal change may still be pending (closing a modal is deferred)
    this.setState((prevState) => ({
      isOpen: setModalOpen(prevState.isOpen, modalName, value)
    }), this.setModalsInUrl);
  }

  toggleModal(modalName: ModalName) {
    this.setState((prevState) => ({
      isOpen: toggleModalOpen(prevState.isOpen, modalName)
    }), this.setModalsInUrl);
  }

  onSetFileHandle = (fileHandle: FileSystemFileHandle | null) => {
    this.setState({ fileHandle });
  };

  onChangeOpenlayersDebug = (key: keyof AppState["openlayersDebugOptions"], value: boolean) => {
    this.setState({
      openlayersDebugOptions: {
        ...this.state.openlayersDebugOptions,
        [key]: value,
      }
    });
  };

  onChangeMaplibreGlDebug = (key: keyof AppState["maplibreGlDebugOptions"], value: any) => {
    this.setState({
      maplibreGlDebugOptions: {
        ...this.state.maplibreGlDebugOptions,
        [key]: value,
      }
    });
  };

  render() {
    const t = this.props.t;
    const layers = this.state.mapStyle.layers || [];
    const selectedLayer = layers.length > 0 ? layers[this.state.selectedLayerIndex] : undefined;
    const pendingDelete = this.state.pendingDeleteLayer;

    const toolbar = <AppToolbar
      renderer={this._getRenderer()}
      mapState={this.state.mapState}
      mapStyle={this.state.mapStyle}
      inspectModeEnabled={this.state.mapState === "inspect"}
      sources={this.state.sources}
      onStyleChanged={this.onStyleChanged}
      onStyleOpen={this.onStyleChanged}
      onSetMapState={this.setMapState}
      onToggleModal={(modal: ModalName) => this.toggleModal(modal)}
      onUndo={this.onUndo}
      onRedo={this.onRedo}
      canUndo={this.state.canUndo}
      canRedo={this.state.canRedo}
    />;

    const codeEditor = this.state.isOpen.codeEditor ? <CodeEditor
      value={this.state.mapStyle}
      onChange={(style) => this.onStyleChanged(style)}
      onClose={() => this.setModal("codeEditor", false)}
    /> : undefined;

    const layerList = <LayerList
      onMoveLayer={this.onMoveLayer}
      onLayerDestroy={this.onLayerDestroy}
      onLayerCopy={this.onLayerCopy}
      onLayerVisibilityToggle={this.onLayerVisibilityToggle}
      onLayersChange={this.onLayersChange}
      onLayerSelect={this.onLayerListSelect}
      onOpenAddLayer={this.openAddLayer}
      selectedLayerIndex={this.state.selectedLayerIndex}
      layers={layers}
      sources={this.state.sources}
      errors={this.state.errors}
    />;

    const layerEditor = selectedLayer ? <LayerEditor
      key={this.state.selectedLayerOriginalId}
      layer={selectedLayer}
      layerIndex={this.state.selectedLayerIndex}
      isFirstLayer={this.state.selectedLayerIndex < 1}
      isLastLayer={this.state.selectedLayerIndex === this.state.mapStyle.layers.length - 1}
      sources={this.state.sources}
      vectorLayers={this.state.vectorLayers}
      spec={this.state.spec}
      onMoveLayer={this.onMoveLayer}
      onLayerChanged={this.onLayerChanged}
      onLayerDestroy={this.onLayerDestroy}
      onLayerCopy={this.onLayerCopy}
      onLayerVisibilityToggle={this.onLayerVisibilityToggle}
      onLayerIdChange={this.onLayerIdChange}
      errors={this.state.errors}
    /> : <section
      className="maputnik-layer-editor"
      role="main"
      aria-label={t("Layer editor")}
      data-wd-key="layer-editor"
    >
      <EmptyLayersState
        wdKey="layer-editor:empty"
        addLayerWdKey="layer-editor:empty-add-layer"
        skipTargetId="skip-target-layer-editor"
        onAddLayer={this.openAddLayer}
      />
    </section>;

    const bottomPanel = (this.state.errors.length + this.state.infos.length) > 0 ? <MessagePanel
      currentLayer={selectedLayer}
      selectedLayerIndex={this.state.selectedLayerIndex}
      onLayerSelect={this.onLayerSelect}
      mapStyle={this.state.mapStyle}
      errors={this.state.errors}
      infos={this.state.infos}
    /> : undefined;


    const modals = <AppModals
      t={t}
      isOpen={this.state.isOpen}
      onCloseModal={(name) => this.setModal(name, false)}
      mapStyle={this.state.mapStyle}
      onStyleChanged={this.onStyleChanged}
      onChangeMetadataProperty={this.onChangeMetadataProperty}
      onStyleOpen={this.openStyle}
      fileHandle={this.state.fileHandle}
      onSetFileHandle={this.onSetFileHandle}
      renderer={this._getRenderer()}
      mapView={this.state.mapView}
      maplibreGlDebugOptions={this.state.maplibreGlDebugOptions}
      openlayersDebugOptions={this.state.openlayersDebugOptions}
      onChangeMaplibreGlDebug={this.onChangeMaplibreGlDebug}
      onChangeOpenlayersDebug={this.onChangeOpenlayersDebug}
      addLayerModalKey={this.state.addLayerModalKey}
      layers={layers}
      sources={this.state.sources}
      isAddLayerOpen={this.state.isAddLayerOpen}
      onCloseAddLayer={this.closeAddLayer}
      onLayersChange={this.onLayersChange}
      pendingDeleteLayer={pendingDelete}
      onCancelLayerDestroy={this.cancelLayerDestroy}
      onConfirmLayerDestroy={this.confirmLayerDestroy}
    />;

    return <AppLayout
      ref={this.layoutRef}
      toolbar={toolbar}
      layerList={layerList}
      layerEditor={layerEditor}
      codeEditor={codeEditor}
      map={this.mapRenderer()}
      bottom={bottomPanel}
      modals={modals}
    />;
  }
}

const App = withTranslation()(AppInternal);
export default App;
