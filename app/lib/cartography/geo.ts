import proj4 from "proj4";
import type { Feature, Polygon } from "geojson";
import { polygon } from "@turf/turf";
import { stringify } from "csv-stringify/sync";
import { Corner, WgsCorner } from "@/types";


const LOCAL_CRS = "EPSG:25231"; // Benin 1962 / UTM 31N
proj4.defs(LOCAL_CRS, "+proj=utm +zone=31 +ellps=clrk80 +towgs84=-118.3,-105.6,-154.9,0,0,0,0 +units=m +no_defs");

export function toGeoJSON(corners: { borne: string; x: number; y: number }[]): Feature<Polygon> {
  const ring = corners.map((c) => [c.x, c.y]);
  ring.push(ring[0]); // fermeture
  return polygon([ring]) as Feature<Polygon>;
}

export function toCSV(
  corners: { borne: string; x: number; y: number }[],
  geoFeat: Feature<Polygon>
): string {
  // geoFeat.geometry.coordinates[0] contient l’anneau extérieur
  const wgsRing = geoFeat.geometry.coordinates[0].slice(0, -1); // on retire le point de fermeture
  const rows = corners.map((c, i) => ({
    borne: c.borne,
    lon: wgsRing[i][0],
    lat: wgsRing[i][1],
  }));
  return stringify(rows, { header: true });
}

export function toWgsCorners(corners: Corner[]): WgsCorner[] {
  return corners.map(c => {
    const [lon, lat] = proj4('EPSG:25231','WGS84',[c.x, c.y]);
    return { borne: c.borne, lon, lat };
  });
}