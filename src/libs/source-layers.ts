import { PMTiles } from "pmtiles";
import type { SourceSpecification, StyleSpecification } from "maplibre-gl";
import { setFetchAccessToken } from "./access-token-url";

export type SourcesWithLayers = { [key: string]: SourceSpecification & { layers: string[] } };

/**
 * Builds the list of sources with the layer IDs of each vector source.
 * Vector sources with a URL are fetched one after another, the others reuse the current entry.
 * It takes getters because the style and the sources can change while a source is being fetched.
 */
export async function fetchSourceLayers(
  getMapStyle: () => StyleSpecification,
  getSources: () => SourcesWithLayers
): Promise<SourcesWithLayers> {
  const sourceList: SourcesWithLayers = {};
  for (const key of Object.keys(getMapStyle().sources)) {
    const source = getMapStyle().sources[key];
    if (source.type !== "vector" || !("url" in source)) {
      sourceList[key] = getSources()[key] || { ...getMapStyle().sources[key] };
      if (sourceList[key].layers === undefined) {
        sourceList[key].layers = [];
      }
    } else {
      sourceList[key] = {
        type: source.type,
        layers: []
      };

      let url = source.url;

      try {
        url = setFetchAccessToken(url!, getMapStyle());
      } catch (err) {
        console.warn("Failed to setFetchAccessToken: ", err);
      }

      const setVectorLayers = (json: any) => {
        if (!Object.prototype.hasOwnProperty.call(json, "vector_layers")) {
          return;
        }

        for (const layer of json.vector_layers) {
          sourceList[key].layers.push(layer.id);
        }
      };

      try {
        if (url!.startsWith("pmtiles://")) {
          const json = await (new PMTiles(url!.substring(10))).getTileJson("");
          setVectorLayers(json);
        } else {
          const response = await fetch(url!, { mode: "cors" });
          const json = await response.json();
          setVectorLayers(json);
        }
      } catch (err) {
        console.error(`Failed to process source for url: '${url}', ${err}`);
      }
    }
  }

  return sourceList;
}
