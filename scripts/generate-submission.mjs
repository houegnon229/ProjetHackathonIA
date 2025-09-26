#!/usr/bin/env node
// Generate submission.csv by calling local endpoints for each test image
// Usage: node scripts/generate-submission.mjs [imagesDir] [outputCsv]

import fs from 'fs';
import path from 'path';

const BASE_URL = process.env.APP_BASE_URL || 'http://localhost:3000';
const IMAGES_DIR = process.argv[2] || path.resolve('testing');
const OUTPUT_CSV = process.argv[3] || path.resolve('submission.csv');

function detectMime(filename) {
  const ext = path.extname(filename).toLowerCase();
  if (ext === '.jpg' || ext === '.jpeg') return 'image/jpeg';
  if (ext === '.png') return 'image/png';
  if (ext === '.tif' || ext === '.tiff') return 'image/tiff';
  return 'application/octet-stream';
}

async function extractForFile(filePath) {
  const filename = path.basename(filePath);
  const buf = await fs.promises.readFile(filePath);
  const mime = detectMime(filename);

  // Use Web File and FormData (Node 18+)
  const file = new File([buf], filename, { type: mime });
  const form = new FormData();
  form.append('file', file);

  const res = await fetch(`${BASE_URL}/api/extract-parcel`, { method: 'POST', body: form });
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`extract-parcel failed for ${filename}: ${res.status} ${res.statusText} ${text}`);
  }
  const data = await res.json();
  if (!data?.submissionRow) {
    throw new Error(`No submissionRow in response for ${filename}`);
  }
  return data.submissionRow;
}

async function main() {
  console.log(`📂 Images dir: ${IMAGES_DIR}`);
  console.log(`📝 Output CSV: ${OUTPUT_CSV}`);

  const entries = await fs.promises.readdir(IMAGES_DIR);
  const files = entries
    .filter((f) => /\.(jpg|jpeg|png|tif|tiff)$/i.test(f))
    .map((f) => path.join(IMAGES_DIR, f));

  if (files.length === 0) {
    console.error('No image files found. Supported: .jpg, .jpeg, .png, .tif, .tiff');
    process.exit(1);
  }

  const rows = [];
  const headerSet = new Set();

  for (const f of files) {
    try {
      console.log(`➡️  Processing ${path.basename(f)} ...`);
      const row = await extractForFile(f);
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


