import { readFileSync } from "fs";
import path from "path";
import rbush from "rbush";
import bbox from "@turf/bbox";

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

/* ---------- RBush item ---------- */
interface Item {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
  idx: number;
}

/* ---------- container ---------- */
export const layers: Record<
  LayerName,
  { geojson: any; tree: rbush<Item> }
> = {} as any;

/* ---------- helper ---------- */
function buildIndex(filePath: string) {
  const geo = JSON.parse(readFileSync(filePath, "utf8"));
  const t = new rbush<Item>();
  geo.features.forEach((f: any, i: number) => {
    const [minX, minY, maxX, maxY] = bbox(f);
    t.insert({ minX, minY, maxX, maxY, idx: i });
  });
  return { geojson: geo, tree: t };
}

/* ---------- load once at start ---------- */
// Load layers from the app's public folder so they're available at runtime
const LAYER_DIR = path.resolve(process.cwd(), "public/layers");
(layers as any).aif = buildIndex(path.join(LAYER_DIR, "aif.geojson"));
(layers as any).air_proteges = buildIndex(
  path.join(LAYER_DIR, "air_proteges.geojson")
);
(layers as any).dpl = buildIndex(path.join(LAYER_DIR, "dpl.geojson"));
(layers as any).dpm = buildIndex(path.join(LAYER_DIR, "dpm.geojson"));
(layers as any).enregistrement_individuel = buildIndex(
  path.join(LAYER_DIR, "enregistrement individuel.geojson")
);
(layers as any).litige = buildIndex(path.join(LAYER_DIR, "litige.geojson"));
(layers as any).parcelles = buildIndex(
  path.join(LAYER_DIR, "parcelles.geojson")
);
(layers as any).restriction = buildIndex(
  path.join(LAYER_DIR, "restriction.geojson")
);
(layers as any).tf_demembres = buildIndex(
  path.join(LAYER_DIR, "tf_demembres.geojson")
);
(layers as any).tf_en_cours = buildIndex(
  path.join(LAYER_DIR, "tf_en_cours.geojson")
);
(layers as any).tf_etat = buildIndex(path.join(LAYER_DIR, "tf_etat.geojson"));
(layers as any).titre_reconstitue = buildIndex(
  path.join(LAYER_DIR, "titre_reconstitue.geojson")
);
(layers as any).zone_inondable = buildIndex(
  path.join(LAYER_DIR, "zone_inondable.geojson")
);