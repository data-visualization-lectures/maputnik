import React from "react";
import { type LayerSpecification, type SourceSpecification, type MapOptions } from "maplibre-gl";
import { type TFunction } from "i18next";

import ModalSettings from "./modals/ModalSettings";
import ModalExport from "./modals/ModalExport";
import ModalSources from "./modals/ModalSources";
import ModalOpen from "./modals/ModalOpen";
import ModalShortcuts from "./modals/ModalShortcuts";
import ModalDebug from "./modals/ModalDebug";
import ModalGlobalState from "./modals/ModalGlobalState";
import ModalAdd from "./modals/ModalAdd";
import ModalConfirm from "./modals/ModalConfirm";

import { type OnStyleChangedCallback, type StyleSpecificationWithId } from "../libs/definitions";

export type AppModalName = "settings" | "sources" | "open" | "shortcuts" | "export" | "debug" | "globalState";

type AppModalsProps = {
  t: TFunction
  isOpen: Record<AppModalName, boolean>
  onCloseModal(name: AppModalName): void

  mapStyle: StyleSpecificationWithId
  onStyleChanged: OnStyleChangedCallback
  onChangeMetadataProperty(property: string, value: any): void
  onStyleOpen(styleObj: StyleSpecificationWithId, fileHandle: FileSystemFileHandle | null): void
  fileHandle: FileSystemFileHandle | null
  onSetFileHandle(fileHandle: FileSystemFileHandle | null): void

  renderer: string
  mapView: React.ComponentProps<typeof ModalDebug>["mapView"]
  maplibreGlDebugOptions: Partial<MapOptions>
  openlayersDebugOptions: object
  onChangeMaplibreGlDebug(key: string, value: any): void
  onChangeOpenlayersDebug(key: string, value: boolean): void

  addLayerModalKey: number
  layers: LayerSpecification[]
  sources: Record<string, SourceSpecification & { layers: string[] }>
  isAddLayerOpen: boolean
  onCloseAddLayer(): void
  onLayersChange(layers: LayerSpecification[]): void

  pendingDeleteLayer: { index: number, id: string } | null
  onCancelLayerDestroy(): void
  onConfirmLayerDestroy(): void
};

export default function AppModals(props: AppModalsProps) {
  const { t, isOpen, onCloseModal, pendingDeleteLayer } = props;

  return <div>
    <ModalDebug
      renderer={props.renderer}
      maplibreGlDebugOptions={props.maplibreGlDebugOptions}
      openlayersDebugOptions={props.openlayersDebugOptions}
      onChangeMaplibreGlDebug={props.onChangeMaplibreGlDebug}
      onChangeOpenlayersDebug={props.onChangeOpenlayersDebug}
      isOpen={isOpen.debug}
      onOpenToggle={() => onCloseModal("debug")}
      mapView={props.mapView}
    />
    <ModalShortcuts
      isOpen={isOpen.shortcuts}
      onOpenToggle={() => onCloseModal("shortcuts")}
    />
    <ModalSettings
      mapStyle={props.mapStyle}
      onStyleChanged={props.onStyleChanged}
      onChangeMetadataProperty={props.onChangeMetadataProperty}
      isOpen={isOpen.settings}
      onOpenToggle={() => onCloseModal("settings")}
    />
    <ModalExport
      mapStyle={props.mapStyle}
      onStyleChanged={props.onStyleChanged}
      isOpen={isOpen.export}
      onOpenToggle={() => onCloseModal("export")}
      fileHandle={props.fileHandle}
      onSetFileHandle={props.onSetFileHandle}
    />
    <ModalOpen
      isOpen={isOpen.open}
      onStyleOpen={props.onStyleOpen}
      onOpenToggle={() => onCloseModal("open")}
      fileHandle={props.fileHandle}
    />
    <ModalSources
      mapStyle={props.mapStyle}
      onStyleChanged={props.onStyleChanged}
      isOpen={isOpen.sources}
      onOpenToggle={() => onCloseModal("sources")}
    />
    <ModalGlobalState
      mapStyle={props.mapStyle}
      onStyleChanged={props.onStyleChanged}
      isOpen={isOpen.globalState}
      onOpenToggle={() => onCloseModal("globalState")}
    />
    <ModalAdd
      key={props.addLayerModalKey}
      layers={props.layers}
      sources={props.sources}
      isOpen={props.isAddLayerOpen}
      onOpenToggle={props.onCloseAddLayer}
      onLayersChange={props.onLayersChange}
    />
    <ModalConfirm
      data-wd-key="modal:confirm-delete"
      isOpen={!!pendingDeleteLayer}
      title={t("Delete this layer?")}
      message={t("This will remove {{layerId}}. You can undo this action afterwards.", {
        layerId: pendingDeleteLayer?.id || "",
      })}
      confirmLabel={t("Delete")}
      onCancel={props.onCancelLayerDestroy}
      onConfirm={props.onConfirmLayerDestroy}
    />
  </div>;
}
