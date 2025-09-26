"use client";
import dynamic from "next/dynamic";
import { Suspense, useMemo } from "react";
import { useSearchParams } from "next/navigation";
import proj4 from "proj4";

// On importe dynamiquement pour éviter les problèmes côté serveur
const Map = dynamic(() => import("@/app/components/map"), { ssr: false });

// Définition CRS local (Benin 1962 / UTM 31N) pour la projection côté client
const LOCAL_CRS = "EPSG:25231";
proj4.defs(
  LOCAL_CRS,
  "+proj=utm +zone=31 +ellps=clrk80 +towgs84=-118.3,-105.6,-154.9,0,0,0,0 +units=m +no_defs"
);

function base64UrlToString(b64url: string): string {
  const padded = b64url.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(b64url.length / 4) * 4, "=");
  if (typeof window === "undefined") return Buffer.from(padded, "base64").toString("utf8");
  try {
    // atob/btoa côté client
    return decodeURIComponent(
      Array.prototype.map
        .call(atob(padded), (c: string) => "%" + ("00" + c.charCodeAt(0).toString(16)).slice(-2))
        .join("")
    );
  } catch {
    return new TextDecoder().decode(Uint8Array.from(atob(padded), (c) => c.charCodeAt(0)));
  }
}

function WebmapInner() {
  const searchParams = useSearchParams();

  // Prépare les polygones à partir du handoff si présent
  const { polygons } = useMemo(() => {
    const handoff = searchParams.get("handoff");
    if (!handoff)
      return {
        polygons: [] as { points: [number, number][]; label?: string; color?: string }[],
      };

    try {
      const json = JSON.parse(base64UrlToString(handoff));
      const feature = json?.parcel as { type: string; geometry?: { type: string; coordinates: any } };
      if (!feature || feature.type !== "Feature" || feature?.geometry?.type !== "Polygon")
        return { polygons: [] };

      // Coordinates du GeoJSON: ring [ [x, y], ... ] en coordonnées locales (mètres)
      const ring: [number, number][] = feature.geometry.coordinates?.[0] || [];
      if (!Array.isArray(ring) || ring.length < 3)
        return { polygons: [] };

      // Conversion vers WGS84 pour l'affichage dans Leaflet (sans altérer les données originales)
      const projected: [number, number][] = ring
        .slice(0, -1) // retirer le point de fermeture pour l'affichage
        .map(([x, y]) => {
          const [lon, lat] = proj4(LOCAL_CRS, "WGS84", [x, y]);
          return [lat, lon]; // Leaflet attend [lat, lon]
        });

      return {
        polygons: [
          {
            points: projected,
            label: json?.name || "Parcelle",
            color: "#e11d48",
          },
        ],
      };
    } catch (e) {
      console.error("Invalid handoff payload:", e);
      return { polygons: [] };
    }
  }, [searchParams]);

  return (
    <div>
      <Map polygons={polygons} />
    </div>
  );
}

export default function WebmapPage() {
  return (
    <Suspense fallback={<div>Loading map…</div>}>
      <WebmapInner />
    </Suspense>
  );
}
