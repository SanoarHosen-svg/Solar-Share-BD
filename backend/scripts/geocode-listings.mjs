// One-off maintenance script: re-geocode existing solar listings and fix
// their latitude/longitude (and normalize `area` to a real BD district).
// Usage: node scripts/geocode-listings.mjs [--dry-run]
import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const dryRun = process.argv.includes('--dry-run');

// Load the canonical district list from the frontend constants.
const bdSrc = fs.readFileSync(
  path.resolve(__dirname, '../../frontend/src/constants/bangladesh.ts'),
  'utf8'
);
const districtNames = [...bdSrc.matchAll(/'([^']+)'|"([^"]+)"/g)]
  .map((m) => m[1] ?? m[2])
  .filter((s) => /^[A-Za-z]/.test(s));
const districtSet = new Set(districtNames.map((d) => d.toLowerCase()));
const canonicalDistrict = (name) =>
  districtNames.find((d) => d.toLowerCase() === String(name).trim().toLowerCase());

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function geocode(query) {
  const res = await fetch(
    `https://nominatim.openstreetmap.org/search?format=json&limit=1&addressdetails=1&q=${encodeURIComponent(query)}`,
    {
      headers: {
        'User-Agent': 'solarshare-local-dev/1.0 (https://localhost)',
        'Accept-Language': 'en'
      }
    }
  );
  const data = await res.json();
  return data?.[0] ?? null;
}

const db = new DatabaseSync(path.resolve(__dirname, '../data/solarshare.sqlite'));
const rows = db
  .prepare("SELECT document_key, document_json FROM documents WHERE table_name='solarshare-solar'")
  .all();

const updateStmt = db.prepare(
  'UPDATE documents SET document_json = ? WHERE table_name = ? AND document_key = ?'
);

let changed = 0;
for (const row of rows) {
  const doc = JSON.parse(row.document_json);
  const query = [doc.address, doc.area, 'Bangladesh'].filter(Boolean).join(', ');
  let hit = await geocode(query);
  if (!hit) hit = await geocode(`${doc.area}, Bangladesh`);
  await sleep(1100); // Nominatim usage policy: max 1 req/sec

  if (!hit) {
    console.log(`SKIP  ${doc.listingId} ${doc.title} — no geocode result for "${query}"`);
    continue;
  }

  const lat = parseFloat(hit.lat);
  const lng = parseFloat(hit.lon);
  const district =
    canonicalDistrict(hit.address?.district) ||
    canonicalDistrict(hit.address?.city) ||
    canonicalDistrict(hit.address?.state);

  const updates = [];
  if (doc.latitude !== lat || doc.longitude !== lng) {
    doc.latitude = lat;
    doc.longitude = lng;
    updates.push(`coords -> ${lat},${lng}`);
  }
  if (district && doc.area !== district) {
    updates.push(`area ${doc.area} -> ${district}`);
    doc.area = district;
    if (!doc.city || doc.city === doc.area) doc.city = district;
  }
  doc.updatedAt = new Date().toISOString();

  if (updates.length) {
    changed++;
    console.log(`${dryRun ? 'DRY ' : 'UPD '} ${doc.listingId} ${doc.title}\n      ${updates.join(' | ')}`);
    if (!dryRun) {
      updateStmt.run(JSON.stringify(doc), 'solarshare-solar', row.document_key);
    }
  } else {
    console.log(`OK   ${doc.listingId} ${doc.title} — already correct (${lat},${lng})`);
  }
}

console.log(`\nDone. ${changed} listing(s) ${dryRun ? 'would be ' : ''}updated.`);
