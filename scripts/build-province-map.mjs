// Builds public/data/province-map.json (small, simplified, projected town
// shapes) from scripts/data/sdn-municipalities.geojson.
//
// Source data: faeldon/philippines-json-maps (MIT License)
// https://github.com/faeldon/philippines-json-maps
//   latest/geojson/provdists/medres/municities-provdist-1606700000.0.01.json
//
// Usage: node scripts/build-province-map.mjs
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { PROJECTION, project } from "../src/data/projection.js";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const src = resolve(root, "scripts/data/sdn-municipalities.geojson");
const out = resolve(root, "public/data/province-map.json");

const TOLERANCE_KM = 0.15; // Douglas–Peucker simplification
const MIN_ISLAND_KM2 = 0.4; // drop islets smaller than this (keeps largest always)

function area(ring) {
  let a = 0;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    a += (ring[j][0] + ring[i][0]) * (ring[j][1] - ring[i][1]);
  }
  return a / 2;
}

function perpDist(p, a, b) {
  const [x, y] = p, [x1, y1] = a, [x2, y2] = b;
  const dx = x2 - x1, dy = y2 - y1;
  const len = dx * dx + dy * dy;
  const t = len ? Math.max(0, Math.min(1, ((x - x1) * dx + (y - y1) * dy) / len)) : 0;
  return Math.hypot(x - (x1 + t * dx), y - (y1 + t * dy));
}

function simplify(points, tol) {
  if (points.length < 4) return points;
  let maxD = 0, idx = 0;
  for (let i = 1; i < points.length - 1; i++) {
    const d = perpDist(points[i], points[0], points[points.length - 1]);
    if (d > maxD) (maxD = d), (idx = i);
  }
  if (maxD <= tol) return [points[0], points[points.length - 1]];
  const left = simplify(points.slice(0, idx + 1), tol);
  const right = simplify(points.slice(idx), tol);
  return left.slice(0, -1).concat(right);
}

function simplifyRing(ring) {
  // split closed ring in two halves so DP keeps its shape
  const pts = ring.slice(0, -1);
  const mid = Math.floor(pts.length / 2);
  const a = simplify(pts.slice(0, mid + 1), TOLERANCE_KM);
  const b = simplify(pts.slice(mid).concat([pts[0]]), TOLERANCE_KM);
  const res = a.slice(0, -1).concat(b.slice(0, -1));
  return res.length >= 3 ? res : pts;
}

const round = (v) => Math.round(v * 100) / 100;

const geo = JSON.parse(readFileSync(src, "utf8"));
const municipalities = geo.features.map((f) => {
  const g = f.geometry;
  const polys = g.type === "Polygon" ? [g.coordinates] : g.coordinates;
  let rings = polys.map((p) => p[0].map(([lng, lat]) => project(lat, lng)));
  rings = rings.map((r) => ({ r, a: Math.abs(area(r)) })).sort((x, y) => y.a - x.a);
  const kept = rings.filter((x, i) => i === 0 || x.a >= MIN_ISLAND_KM2);
  const polygons = kept.map(({ r }) => {
    let s = simplifyRing(r);
    if (area(s) < 0) s = s.reverse(); // consistent winding
    return s.map(([x, z]) => [round(x), round(z)]);
  });

  // label/centroid: area-weighted centroid of the largest polygon
  const main = kept[0].r;
  let cx = 0, cz = 0, A = 0;
  for (let i = 0, j = main.length - 1; i < main.length; j = i++) {
    const c = main[j][0] * main[i][1] - main[i][0] * main[j][1];
    cx += (main[j][0] + main[i][0]) * c;
    cz += (main[j][1] + main[i][1]) * c;
    A += c;
  }
  return {
    psgc: String(f.properties.adm3_psgc),
    name: f.properties.adm3_en,
    centroid: [round(cx / (3 * A)), round(cz / (3 * A))],
    polygons,
  };
});

const doc = {
  source: "faeldon/philippines-json-maps (MIT)",
  projection: PROJECTION,
  municipalities,
};
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, JSON.stringify(doc));
const pts = municipalities.reduce((n, m) => n + m.polygons.reduce((k, p) => k + p.length, 0), 0);
console.log(`Wrote ${out}: ${municipalities.length} towns, ${pts} points`);
