"use client";

import { MapContainer, TileLayer, LayersControl, Polygon, Marker, useMap } from "react-leaflet";
import "leaflet/dist/leaflet.css";
import L, { LatLngBoundsExpression, LatLngExpression } from "leaflet";
import { useEffect, useMemo, useState } from "react";
import { polygon as turfPolygon, lineString as turfLineString, area, length } from "@turf/turf";

// Fix icône par défaut de Leaflet
delete (L.Icon.Default.prototype as any)._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png",
  iconUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png",
  shadowUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png",
});

interface PolygonCoordinate {
  id?: string;
  points: [number, number][]; // [lat, lon]
  label?: string;
  color?: string;
}

function createLabelIcon(text: string) {
  return L.divIcon({
    className: "vertex-label",
    html: `
      <div style="
        background: rgba(0,0,0,0.7);
        color: #fff;
        padding: 2px 6px;
        border-radius: 4px;
        font-size: 12px;
        line-height: 1;
        border: 1px solid rgba(255,255,255,0.2);
        box-shadow: 0 1px 3px rgba(0,0,0,0.3);
      ">${text}</div>
    `,
    iconSize: [1, 1],
    iconAnchor: [-6, -6],
  });
}

interface MapProps {
  polygons?: PolygonCoordinate[];
  center?: [number, number];
  zoom?: number;
}

const CUSTOM_LAYERS = [
  { name: "Parcelles", file: "parcelles.geojson", color: "#FF6B6B", icon: "🏠" },
  { name: "Titre Foncier", file: "tf_etat.geojson", color: "#4ECDC4", icon: "📄" },
  // ... (tes autres couches)
];

function createCustomIcon(color: string = "#FF6B6B", iconChar: string = "📍") {
  return L.divIcon({
    className: "custom-gps-marker",
    html: `
      <div style="
        background-color: ${color};
        width: 30px;
        height: 30px;
        border-radius: 50% 50% 50% 0;
        border: 3px solid white;
        box-shadow: 0 2px 8px rgba(0,0,0,0.3);
        display: flex;
        align-items: center;
        justify-content: center;
        font-size: 16px;
        transform: rotate(-45deg);
        position: relative;
      ">
        <span style="transform: rotate(45deg); line-height: 1;">${iconChar}</span>
      </div>
    `,
    iconSize: [30, 30],
    iconAnchor: [15, 30],
    popupAnchor: [0, -30],
  });
}

function MapViewUpdater({ polygons, center, zoom }: { polygons: PolygonCoordinate[]; center?: [number, number]; zoom?: number }) {
  const map = useMap();
  useEffect(() => {
    if (center && zoom) {
      map.setView(center, zoom);
    } else {
      const bounds: L.LatLngExpression[] = [];
      polygons.forEach((p) => p.points.forEach((pt) => bounds.push(pt)));
      if (bounds.length > 0) {
        map.fitBounds(bounds as LatLngBoundsExpression, { padding: [20, 20] });
      }
    }
  }, [polygons, center, zoom, map]);
  return null;
}

function RecenterButton({ polygons }: { polygons: PolygonCoordinate[] }) {
  const map = useMap();
  const recenter = () => {
    const points: L.LatLngExpression[] = [];
    polygons.forEach((p) => p.points.forEach((pt) => points.push(pt)));
    if (points.length > 0) {
      map.fitBounds(points as LatLngBoundsExpression, { padding: [28, 28] });
    }
  };
  return (
    <div className="absolute bottom-4 right-4 z-10 flex flex-col gap-2">
      <button onClick={recenter} className="btn btn-primary shadow" title="Recentrer sur la parcelle">
        Recentrer
      </button>
    </div>
  );
}

function InfoPanel({ areaSqm, perimeterM, showLabels, onToggleLabels }: { areaSqm?: number; perimeterM?: number; showLabels: boolean; onToggleLabels: (v: boolean) => void }) {
  const ha = areaSqm !== undefined ? areaSqm / 10000 : undefined;
  return (
    <div className="absolute bottom-4 left-4 z-10 max-w-[360px] card bg-surface/95 backdrop-blur p-4 shadow">
      <div className="text-sm font-semibold text-foreground mb-2">Parcelle</div>
      {(areaSqm !== undefined || perimeterM !== undefined) ? (
        <div className="grid grid-cols-2 gap-2 text-xs">
          {areaSqm !== undefined && (
            <div className="bg-muted/40 rounded px-2 py-1">
              <div className="text-foreground/60">Superficie</div>
              <div className="font-medium">{areaSqm.toLocaleString(undefined, { maximumFractionDigits: 0 })} m²</div>
              {ha !== undefined && <div className="text-foreground/60">(~{ha.toLocaleString(undefined, { maximumFractionDigits: 2 })} ha)</div>}
            </div>
          )}
          {perimeterM !== undefined && (
            <div className="bg-muted/40 rounded px-2 py-1">
              <div className="text-foreground/60">Périmètre</div>
              <div className="font-medium">{perimeterM.toLocaleString(undefined, { maximumFractionDigits: 0 })} m</div>
            </div>
          )}
        </div>
      ) : (
        <div className="text-xs text-foreground/70">Sélectionnez ou importez une parcelle pour afficher les métriques</div>
      )}
      <div className="mt-3 text-xs flex items-center gap-2">
        <input id="toggle-labels" type="checkbox" checked={showLabels} onChange={(e) => onToggleLabels(e.target.checked)} />
        <label htmlFor="toggle-labels" className="text-foreground/80 cursor-pointer">Afficher les étiquettes des sommets</label>
      </div>
    </div>
  );
}

function VertexLabels({ polygons, show }: { polygons: PolygonCoordinate[]; show: boolean }) {
  if (!show) return null;
  return (
    <>
      {polygons.map((poly, pIdx) =>
        poly.points.map((pt, i) => (
          <Marker key={`${pIdx}-${i}`} position={pt} icon={createLabelIcon(`S${i + 1}`)} />
        ))
      )}
    </>
  );
}

function CustomLayers({ selectedLayers }: { selectedLayers: string[] }) {
  const map = useMap();
  const [loadedLayers, setLoadedLayers] = useState<{ [key: string]: any }>({});

  useEffect(() => {
    CUSTOM_LAYERS.forEach(async (layer) => {
      try {
        const response = await fetch(`/layers/${layer.file}`);
        if (response.ok) {
          const geojson = await response.json();
          const leafletLayer = L.geoJSON(geojson, {
            style: {
              color: layer.color,
              weight: 2,
              opacity: 0.8,
              fillColor: layer.color,
              fillOpacity: 0.3,
            },
          });
          setLoadedLayers((prev) => ({ ...prev, [layer.file]: leafletLayer }));
        }
      } catch (error) {
        console.error(`Error loading layer ${layer.file}:`, error);
      }
    });
  }, []);

  useEffect(() => {
    Object.entries(loadedLayers).forEach(([file, layer]) => {
      if (selectedLayers.includes(file)) {
        if (!map.hasLayer(layer)) layer.addTo(map);
      } else {
        if (map.hasLayer(layer)) map.removeLayer(layer);
      }
    });
  }, [selectedLayers, loadedLayers, map]);

  return null;
}

function LayerControlPanel({ selectedLayers, setSelectedLayers }: { selectedLayers: string[]; setSelectedLayers: React.Dispatch<React.SetStateAction<string[]>> }) {
  const [isOpen, setIsOpen] = useState(false);
  return (
    <div className="absolute top-2 left-2 top-safe left-safe z-10 card bg-surface">
      <div className="px-4 py-3 border-b border-muted cursor-pointer" onClick={() => setIsOpen(!isOpen)}>
        <span className="font-semibold text-sm text-foreground">Couches Personnalisées {isOpen ? "▲" : "▼"}</span>
      </div>
      {isOpen && (
        <div className="p-2">
          {CUSTOM_LAYERS.map((layer) => (
            <label key={layer.file} className="flex items-center gap-2 px-2 py-1 text-sm text-foreground/90">
              <input
                type="checkbox"
                checked={selectedLayers.includes(layer.file)}
                onChange={(e) => {
                  if (e.target.checked) setSelectedLayers((prev) => [...prev, layer.file]);
                  else setSelectedLayers((prev) => prev.filter((f) => f !== layer.file));
                }}
              />
              <span className="mx-1">{layer.icon}</span>
              {layer.name}
            </label>
          ))}
        </div>
      )}
    </div>
  );
}

function PolygonLayer({ polygons }: { polygons: PolygonCoordinate[] }) {
  return (
    <>
      {polygons.map((poly, index) => (
        <Polygon key={poly.id || index} positions={poly.points} pathOptions={{ color: poly.color || "#3388ff", weight: 2, fillOpacity: 0.3 }}>
        </Polygon>
      ))}
    </>
  );
}

export default function Map({ polygons = [], center, zoom }: MapProps) {
  const [selectedLayers, setSelectedLayers] = useState<string[]>([]);
  const [showLabels, setShowLabels] = useState<boolean>(false);
  const defaultCenter: [number, number] = [9.3077, 2.3158];
  const defaultZoom = 7;

  // Calcul des métriques (sur le premier polygone)
  const { areaSqm, perimeterM } = useMemo(() => {
    if (!polygons || polygons.length === 0) return { areaSqm: undefined as number | undefined, perimeterM: undefined as number | undefined };
    const ringLatLon = polygons[0].points; // [lat, lon]
    if (!ringLatLon || ringLatLon.length < 3) return { areaSqm: undefined, perimeterM: undefined };
    const ringLonLat: [number, number][] = ringLatLon.map(([lat, lon]) => [lon, lat]);
    const closed = ringLonLat.length > 0 && (ringLonLat[0][0] !== ringLonLat[ringLonLat.length - 1][0] || ringLonLat[0][1] !== ringLonLat[ringLonLat.length - 1][1])
      ? [...ringLonLat, ringLonLat[0]]
      : ringLonLat;
    try {
      const poly = turfPolygon([closed]);
      const a = area(poly); // m²
      const perimKm = length(turfLineString(closed), { units: "kilometers" });
      return { areaSqm: a, perimeterM: perimKm * 1000 };
    } catch {
      return { areaSqm: undefined, perimeterM: undefined };
    }
  }, [polygons]);

  return (
    <div className="h-[100svh] w-full relative">
      <MapContainer center={center || defaultCenter} zoom={zoom || defaultZoom} className="h-[100svh] w-full" zoomControl={true} attributionControl={false}>
        <LayersControl position="topright">
          <LayersControl.BaseLayer checked name="Plan">
            <TileLayer url="https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png" />
          </LayersControl.BaseLayer>
          <LayersControl.BaseLayer name="OpenStreetMap">
            <TileLayer url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
          </LayersControl.BaseLayer>
          <LayersControl.BaseLayer name="Satellite">
            <TileLayer url="https://{s}.google.com/vt/lyrs=s&x={x}&y={y}&z={z}" subdomains={["mt0","mt1","mt2","mt3"]} />
          </LayersControl.BaseLayer>
        </LayersControl>

        <CustomLayers selectedLayers={selectedLayers} />
        <PolygonLayer polygons={polygons} />
        <VertexLabels polygons={polygons} show={showLabels} />
        <MapViewUpdater polygons={polygons} center={center} zoom={zoom} />
        {/* Bouton recentrer doit être descendant de MapContainer pour useMap */}
        <RecenterButton polygons={polygons} />
      </MapContainer>
      <InfoPanel areaSqm={areaSqm} perimeterM={perimeterM} showLabels={showLabels} onToggleLabels={setShowLabels} />
      <LayerControlPanel selectedLayers={selectedLayers} setSelectedLayers={setSelectedLayers} />
    </div>
  );
}
