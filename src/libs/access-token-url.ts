import type { StyleSpecification } from "maplibre-gl";
import style from "./style";

/**
 * Inserts the API key into a URL of a known tile provider.
 * Other URLs are returned as is. Returns undefined when a known provider has no key.
 */
export function setFetchAccessToken(url: string, mapStyle: StyleSpecification) {
  const matchesTilehosting = url.match(/\.tilehosting\.com/);
  const matchesMaptiler = url.match(/\.maptiler\.com/);
  const matchesThunderforest = url.match(/\.thunderforest\.com/);
  const matchesLocationIQ = url.match(/\.locationiq\.com/);
  if (matchesTilehosting || matchesMaptiler) {
    const accessToken = style.getAccessToken("openmaptiles", mapStyle, { allowFallback: true });
    if (accessToken) {
      return url.replace("{key}", accessToken).replace("get_your_own_OpIi9ZULNHzrESv6T2vL", accessToken);
    }
  }
  else if (matchesThunderforest) {
    const accessToken = style.getAccessToken("thunderforest", mapStyle, { allowFallback: true });
    if (accessToken) {
      return url.replace("{key}", accessToken);
    }
  }
  else if (matchesLocationIQ) {
    const accessToken = style.getAccessToken("locationiq", mapStyle, { allowFallback: true });
    if (accessToken) {
      return url.replace("{key}", accessToken);
    }
  }
  else {
    return url;
  }
}

/**
 * Inserts the API keys into the glyphs, sprite and source URLs.
 * This changes the given style object in place.
 */
export function applyAccessTokens(mapStyle: StyleSpecification): void {
  if (mapStyle.glyphs && typeof mapStyle.glyphs === "string") {
    mapStyle.glyphs = setFetchAccessToken(mapStyle.glyphs, mapStyle);
  }

  if (mapStyle.sprite && typeof mapStyle.sprite === "string") {
    mapStyle.sprite = setFetchAccessToken(mapStyle.sprite, mapStyle);
  }

  for (const [_sourceId, source] of Object.entries(mapStyle.sources)) {
    if (source && "url" in source && typeof source.url === "string") {
      source.url = setFetchAccessToken(source.url, mapStyle);
    }
  }
}
