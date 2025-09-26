#!/usr/bin/env node
// Génère submission.csv en appelant directement l'API Gemini Vision pour l'OCR
// Usage: node scripts/generate-submission.mjs [imagesDir] [outputCsv]

import fs from 'fs';
import path from 'path';
import proj4 from 'proj4';
import { polygon } from '@turf/turf';
import { stringify } from 'csv-stringify/sync';

// Config
const GEMINI_API_KEY = process.env.GEMINI_API_KEY || '';
const GEMINI_MODEL = process.env.GEMINI_MODEL || 'gemini-1.5-flash';
const IMAGES_DIR = process.argv[2] || path.resolve('testing');
const OUTPUT_CSV = process.argv[3] || path.resolve('submission.csv');
const ARTIFACTS_DIR = path.resolve('artifacts');

if (!GEMINI_API_KEY) {
  console.error('❌ GEMINI_API_KEY manquant dans les variables d\'environnement');
  process.exit(1);
}

// CRS local utilisé dans l\'app (Benin 1962 / UTM 31N)
const LOCAL_CRS = 'EPSG:25231';
proj4.defs(LOCAL_CRS, '+proj=utm +zone=31 +ellps=clrk80 +towgs84=-118.3,-105.6,-154.9,0,0,0,0 +units=m +no_defs');

function detectMime(filename) {
  const ext = path.extname(filename).toLowerCase();
  if (ext === '.jpg' || ext === '.jpeg') return 'image/jpeg';
  if (ext === '.png') return 'image/png';
  if (ext === '.tif' || ext === '.tiff') return 'image/tiff';
  return 'application/octet-stream';
}

function toBase64Url(input) {
  return Buffer.from(input, 'utf8')
    .toString('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
}

// Parsing des bornes à partir du texte OCR
function extractCorners(text) {
  const re = /(B\d+)\s+(\d+(?:\.\d+)?)\s+(\d+(?:\.\d+)?)/g;
  const out = [];
  let m;
  while ((m = re.exec(text)) !== null) {
    out.push({ borne: m[1], x: parseFloat(m[2]), y: parseFloat(m[3]) });
  }
  if (out.length < 3) throw new Error('❌ < 3 coins détectés');
  return out;
}

function toGeoJSON(corners) {
  const ring = corners.map(c => [c.x, c.y]);
  ring.push(ring[0]);
  return polygon([ring]);
}

function toWgsCorners(corners) {
  return corners.map(c => {
    const [lon, lat] = proj4(LOCAL_CRS, 'WGS84', [c.x, c.y]);
    return { borne: c.borne, lon, lat };
  });
}

function toCSV(corners, geoFeat) {
  const wgsRing = geoFeat.geometry.coordinates[0].slice(0, -1);
  const rows = corners.map((c, i) => ({
    borne: c.borne,
    lon: wgsRing[i][0],
    lat: wgsRing[i][1],
  }));
  return stringify(rows, { header: true });
}

async function geminiOCR(imageBuffer, mimeType) {
  // Requête REST v1beta generateContent
  const base64 = imageBuffer.toString('base64');
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(GEMINI_MODEL)}:generateContent?key=${encodeURIComponent(GEMINI_API_KEY)}`;
  const prompt = "Extract all parcel corner coordinates from this image and also return the raw text. Return only the raw text content found on the image (no explanations).";
  const body = {
    contents: [
      {
        role: 'user',
        parts: [
          { text: prompt },
          { inline_data: { mime_type: mimeType, data: base64 } },
        ],
      },
    ],
    generationConfig: { temperature: 0 },
  };

  const controller = new AbortController();
  const timeout = 45000;
  const to = setTimeout(() => controller.abort(), timeout);
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    clearTimeout(to);
    if (!res.ok) {
      const detail = await res.text().catch(() => '');
      throw new Error(`Gemini HTTP ${res.status}: ${detail || res.statusText}`);
    }
    const json = await res.json();
    const text = json?.candidates?.[0]?.content?.parts?.map(p => p?.text).filter(Boolean).join('\n');
    if (!text || typeof text !== 'string' || !text.trim()) {
      throw new Error('Réponse Gemini invalide ou vide');
    }
    return text.trim();
  } finally {
    clearTimeout(to);
  }
}

async function processFile(filePath) {
  const filename = path.basename(filePath);
  const buf = await fs.promises.readFile(filePath);
  const mime = detectMime(filename);

  const ocrText = await geminiOCR(buf, mime);
  const corners = extractCorners(ocrText);
  const geojson = toGeoJSON(corners);

  // Générer payload handoff (compat avec l\'app web)
  const handoffPayload = {
    parcel: geojson,
    name: filename,
    layers: undefined, // Les couches ne sont pas calculées dans ce script offline
    corners,
  };
  const handoff = toBase64Url(JSON.stringify(handoffPayload));

  // Écrire artifacts par image pour inspection
  await fs.promises.mkdir(ARTIFACTS_DIR, { recursive: true }).catch(() => {});
  const baseName = filename.replace(/\.[^.]+$/, '');
  await fs.promises.writeFile(path.join(ARTIFACTS_DIR, `${baseName}.geojson`), JSON.stringify(geojson, null, 2), 'utf8').catch(() => {});
  await fs.promises.writeFile(path.join(ARTIFACTS_DIR, `${baseName}.handoff.txt`), handoff, 'utf8').catch(() => {});

  // Construire la ligne de soumission minimale
  const submissionRow = {
    Nom_du_levé: filename,
    Coordonnées: JSON.stringify(corners),
  };
  return submissionRow;
}

async function main() {
  console.log(`📂 Images dir: ${IMAGES_DIR}`);
  console.log(`📝 Output CSV: ${OUTPUT_CSV}`);
  console.log(`🤖 Gemini model: ${GEMINI_MODEL}`);

  const entries = await fs.promises.readdir(IMAGES_DIR);
  const files = entries
    .filter((f) => /\.(jpg|jpeg|png|tif|tiff)$/i.test(f))
    .map((f) => path.join(IMAGES_DIR, f));

  if (files.length === 0) {
    console.error('No image files found. Supported: .jpg, .jpeg, .png, .tif, .tiff');
    process.exit(1);
  }

  const rows = [];
  const headerSet = new Set(['Nom_du_levé', 'Coordonnées']);

  for (const f of files) {
    try {
      console.log(`➡️  Processing ${path.basename(f)} ...`);
      const row = await processFile(f);
      rows.push(row);
      Object.keys(row).forEach((k) => headerSet.add(k));
      console.log(`✅ Done ${path.basename(f)}`);
    } catch (e) {
      console.error(`❌ ${e?.message || e}`);
    }
  }

  if (rows.length === 0) {
    console.error('No successful rows to write.');
    process.exit(2);
  }

  const headers = Array.from(headerSet);
  const csvLines = [];
  csvLines.push(headers.join(','));
  for (const r of rows) {
    const line = headers
      .map((h) => {
        const v = r[h] === undefined || r[h] === null ? '' : String(r[h]);
        const needsQuote = /[",\n]/.test(v);
        const escaped = v.replace(/"/g, '""');
        return needsQuote ? `"${escaped}"` : escaped;
      })
      .join(',');
    csvLines.push(line);
  }

  await fs.promises.writeFile(OUTPUT_CSV, csvLines.join('\n'), 'utf8');
  console.log(`📄 Wrote ${rows.length} rows to ${OUTPUT_CSV}`);
}

main().catch((e) => {
  console.error('Fatal:', e?.message || e);
  process.exit(3);
});


