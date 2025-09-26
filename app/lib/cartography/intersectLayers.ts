import booleanIntersects from "@turf/boolean-intersects";
import { polygon, bbox } from "@turf/turf";
import type { Feature, Polygon } from "geojson";
import type { WgsCorner } from "@/types";
import { readFileSync, existsSync } from "fs";
import path from "path";
import rbush from "rbush";

// ---------- Layer typing (inlined to remove dependency on layers.ts)
export type LayerName =
  | "aif"
  | "air_proteges"
  | "dpl"
  | "dpm"
  | "enregistrement_individuel"
  | "litige"
  | "parcelles"
  | "restriction"
  | "tf_demembres"
  | "tf_en_cours"
  | "tf_etat"
  | "titre_reconstitue"
  | "zone_inondable";

// ---------- RBush item
interface Item {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
  idx: number;
}

// ---------- Local layers container and helpers
type LayerIndex = { geojson: any; tree: rbush<Item> };
const layers: Record<LayerName, LayerIndex> = {} as any;

function buildIndex(filePath: string): LayerIndex {
  // If the file does not exist, log an error and return an empty index
  if (!existsSync(filePath)) {
    console.error(`[cartography] GeoJSON file not found: ${filePath}`);
    return { geojson: { type: "FeatureCollection", features: [] }, tree: new rbush<Item>() };
  }

  try {
    const geo = JSON.parse(readFileSync(filePath, "utf8"));
    const t = new rbush<Item>();
    geo.features.forEach((f: any, i: number) => {
      const [minX, minY, maxX, maxY] = bbox(f);
      t.insert({ minX, minY, maxX, maxY, idx: i });
    });
    return { geojson: geo, tree: t };
  } catch (err) {
    console.error(`[cartography] Failed to read/parse GeoJSON: ${filePath}`, err);
    return { geojson: { type: "FeatureCollection", features: [] }, tree: new rbush<Item>() };
  }
}

// Load layer indices once at module load time from public/layers
const LAYER_DIR = path.resolve(process.cwd(), "public/layers");
layers.aif = buildIndex(path.join(LAYER_DIR, "aif.geojson"));
layers.air_proteges = buildIndex(
  path.join(LAYER_DIR, "air_proteges.geojson")
);
layers.dpl = buildIndex(path.join(LAYER_DIR, "dpl.geojson"));
layers.dpm = buildIndex(path.join(LAYER_DIR, "dpm.geojson"));
layers.enregistrement_individuel = buildIndex(
  path.join(LAYER_DIR, "enregistrement individuel.geojson")
);
layers.litige = buildIndex(path.join(LAYER_DIR, "litige.geojson"));
layers.parcelles = buildIndex(
  path.join(LAYER_DIR, "parcelles.geojson")
);
layers.restriction = buildIndex(
  path.join(LAYER_DIR, "restriction.geojson")
);
layers.tf_demembres = buildIndex(
  path.join(LAYER_DIR, "tf_demembres.geojson")
);
layers.tf_en_cours = buildIndex(
  path.join(LAYER_DIR, "tf_en_cours.geojson")
);
layers.tf_etat = buildIndex(path.join(LAYER_DIR, "tf_etat.geojson"));
layers.titre_reconstitue = buildIndex(
  path.join(LAYER_DIR, "titre_reconstitue.geojson")
);
layers.zone_inondable = buildIndex(
  path.join(LAYER_DIR, "zone_inondable.geojson")
);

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