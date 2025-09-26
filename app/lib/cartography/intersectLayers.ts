import booleanIntersects from "@turf/boolean-intersects";
import { polygon, bbox } from "@turf/turf";
import type { Feature, Polygon } from "geojson";
import { layers, LayerName } from "./layers";
import type { WgsCorner } from "@/types";

export function checkLayers(
  wgsCorners: WgsCorner[]
): Record<LayerName, "OUI" | "NON"> {
  const out = {} as Record<LayerName, "OUI" | "NON">;

  if (wgsCorners.length < 3) {
    for (const k of Object.keys(layers) as LayerName[]) out[k] = "NON";
    return out;
  }

  const ring = wgsCorners.map((c) => [c.lon, c.lat]);
  ring.push(ring[0]);
  const parcelPoly: Feature<Polygon> = polygon([ring]);
  const [minX, minY, maxX, maxY] = bbox(parcelPoly);

  for (const [name, { geojson, tree }] of Object.entries(layers) as [
    LayerName,
    typeof layers[LayerName]
  ][]) {
    const candidates = tree.search({ minX, minY, maxX, maxY });
    const hit = candidates.some((c) =>
      booleanIntersects(geojson.features[c.idx], parcelPoly)
    );
    out[name] = hit ? "OUI" : "NON";
  }
  return out;
}