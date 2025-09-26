This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.

---

# Cartography Web App — Parcel Extraction and Webmap

## Overview

This application lets a user upload a topographic survey image, automatically extracts parcel corner coordinates via OCR, computes intersections with reference layers, and redirects the user to an interactive webmap where the parcel is already drawn.

Key constraints implemented:
- The API must not expose the parcel corner GPS coordinates (WGS84) to the client. Conversion to WGS84 is used internally for spatial checks only.
- The map displays the parcel by projecting the uploaded local coordinates (EPSG:25231) to WGS84 on the client side.

## High-level Flow

1. User uploads a survey image on the home page (`app/page.tsx`).
2. The server processes the image via OCR using OpenRouter multimodal models (`app/lib/cartography/vision.ts`).
3. The API extracts parcel corners from OCR text, builds a GeoJSON polygon in local CRS, checks intersections against layers, and returns a `handoff` token.
4. The client redirects to `/webmap?handoff=...` and decodes the token to render the parcel on the map (`app/webmap/page.tsx`).
5. The map (`app/components/map.tsx`) shows:
   - The parcel polygon.
   - Custom layers toggle panel.
   - Exclusive basemap selector (Plan / OSM / Satellite).
   - Recenter button.
   - Info panel with area and perimeter metrics. A toggle allows optional vertex labels.

## Main Features

- Parcel extraction from images using OCR with automatic model fallback.
- Robust parsing of corner coordinates (format like `B1  427094.70  712773.67`).
- GeoJSON polygon created in local CRS EPSG:25231 (Benin 1962 / UTM 31N).
- Intersections computed against local layers after internal WGS84 conversion.
- Webmap experience with exclusive basemap selector, custom layer toggle, recenter, and metrics panel.
- Privacy: WGS84 coordinates of corners are never exposed by the API.

## Endpoints

- POST `api/extract-parcel` — `app/api/extract-parcel/route.ts`
  - Body: `multipart/form-data` with a single `file` (JPEG/PNG/TIFF; max ~25MB).
  - Steps:
    - Validates and buffers the image.
    - OCR via `ocrImage(buffer)` using OpenRouter (`app/lib/cartography/vision.ts`).
    - Parses corners with `extractCorners(text)` (`app/lib/cartography/parseCoords.ts`).
    - Builds GeoJSON with `toGeoJSON(corners)` and CSV with `toCSV(...)` (`app/lib/cartography/geo.ts`).
    - Transforms corners to WGS84 only for `checkLayers(...)` internal use (`app/lib/cartography/intersectLayers.ts`).
  - Response JSON:
    - `geojson`: polygon in local CRS coordinates (EPSG:25231).
    - `csv`: CSV derived from the polygon.
    - `handoff`: base64url token containing `{ parcel, name, layers, corners }` (local coordinates only).
    - `submissionRow`: includes original local coordinates and the layer hits; no GPS coordinates.

## Client Rendering

- Route: `/webmap` — `app/webmap/page.tsx`
  - Decodes `handoff` query parameter.
  - Projects local CRS ring to WGS84 on the client using `proj4`.
  - Passes `polygons` to `Map`.

- Component: `app/components/map.tsx`
  - Minimal map with:
    - Exclusive basemap selector (Plan / OSM / Satellite).
    - Custom layers panel loading `public/layers/*.geojson`.
    - Parcel polygon layer.
    - Recenter button.
    - Info panel: area (m², ~ha) and perimeter (m). Optional vertex labels toggle.

## Coordinate Systems

- Local CRS: `EPSG:25231` (Benin 1962 / UTM 31N)
  - proj4 def: `+proj=utm +zone=31 +ellps=clrk80 +towgs84=-118.3,-105.6,-154.9,0,0,0,0 +units=m +no_defs`
- Display CRS: WGS84 (lat/lon) used only on the client side for rendering and on the server side for spatial checks.

## Layers

- Reference layers are loaded from `public/layers/` and configured in `app/lib/cartography/layers.ts`.
- The custom layers panel in the map toggles visibility of these datasets.

## Environment Variables

- `OPENROUTER_API_KEY` — required for OCR via OpenRouter.
  - The OCR endpoint tries multiple free multimodal vision models with fallback (`app/lib/cartography/vision.ts`).

Optional (if you wire document storage; utilities are present but not required for the core flow):
- Supabase credentials for `documents` storage (see `app/lib/documents/upload.ts`).

## Running Locally

1. Install dependencies:
   ```bash
   npm install
   ```
2. Set environment variables in `.env`:
   ```env
   OPENROUTER_API_KEY=your_key_here
   ```
3. Start the dev server:
   ```bash
   npm run dev
   ```
4. Open `http://localhost:3000`.

## Usage

- On the home page, click “Choisir un levé” and select a JPEG/PNG/TIFF image.
- After processing, you’ll be redirected to `/webmap` with the parcel drawn.
- Use the basemap selector (Plan/OSM/Satellite), toggle custom layers, click “Recentrer”, and view the metrics in the Info panel. Optionally enable vertex labels.

## Project Structure Highlights

- `app/api/extract-parcel/route.ts` — Upload + OCR + parse + intersect + handoff.
- `app/lib/cartography/vision.ts` — OCR via OpenRouter with robust fallback.
- `app/lib/cartography/parseCoords.ts` — Regex-based corner extraction.
- `app/lib/cartography/geo.ts` — GeoJSON/CSV/WGS84 helpers.
- `app/lib/cartography/intersectLayers.ts` — Spatial intersection checks using Turf.
- `app/webmap/page.tsx` — Handoff decode + client-side projection.
- `app/components/map.tsx` — Map UI (basemap selector, layers panel, parcel, metrics, recenter).

## Privacy and Security Notes

- The API does not return GPS coordinates of parcel corners. Only local CRS coordinates are exposed in responses.
- All GPS projections are used internally for spatial checks or on the client for visualization.

## Troubleshooting

- Map context error: Ensure components using `useMap()` (e.g. recentre button) are rendered inside `MapContainer`.
- Multiple basemaps overlaying: Only one base `TileLayer` should be active; the `LayersControl.BaseLayer` setup in `Map` ensures exclusivity.
- OCR issues: Verify `OPENROUTER_API_KEY` is set, and try smaller images (<10MB recommended for OCR speed).

## Roadmap

- Export actions (CSV/GeoJSON) in the Info panel.
- Shareable links including parcel state.
- Additional CRS support via configuration.
