import * as THREE from "three";

// =====================================================================
// Low-poly terrain for the province map.
//
// Each town's land is triangulated (boundary + a jittered grid of inner
// points, Delaunay) and lifted by one province-wide height function, so
// hills flow across town borders. Height grows with distance from the
// real coastline: beaches at the shore, hills and mountains inland.
// Faces are coloured by height (sand → grass → forest → rock).
// =====================================================================

// ------------------------------------------------------------- geometry
function pointInPolygon(x, z, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, zi] = poly[i];
    const [xj, zj] = poly[j];
    if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside;
  }
  return inside;
}
const insidePolys = (x, z, polys) => polys.some((p) => pointInPolygon(x, z, p));

function segmentDistance(px, pz, ax, az, bx, bz) {
  const dx = bx - ax;
  const dz = bz - az;
  const len = dx * dx + dz * dz || 1;
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / len));
  return Math.hypot(ax + t * dx - px, az + t * dz - pz);
}

// ---------------------------------------------------------------- noise
function hash(ix, iz, seed) {
  let h = Math.imul(ix, 374761393) ^ Math.imul(iz, 668265263) ^ Math.imul(seed, 2147483647);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function valueNoise(x, z, seed = 1) {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fz = z - iz;
  const u = fx * fx * (3 - 2 * fx);
  const v = fz * fz * (3 - 2 * fz);
  const a = hash(ix, iz, seed);
  const b = hash(ix + 1, iz, seed);
  const c = hash(ix, iz + 1, seed);
  const d = hash(ix + 1, iz + 1, seed);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

export function fbm(x, z) {
  return valueNoise(x / 10, z / 10, 1) * 0.6 + valueNoise(x / 4.5, z / 4.5, 2) * 0.28 + valueNoise(x / 2, z / 2, 3) * 0.12;
}

const smooth = (t) => {
  const c = Math.max(0, Math.min(1, t));
  return c * c * (3 - 2 * c);
};

// ------------------------------------------------------------ coastline
/**
 * Marks which edges of each town face the sea (not another town).
 * Returns the list of coastal segments [ax, az, bx, bz] for the province.
 */
export function classifyCoast(towns) {
  const segments = [];
  for (const town of towns) {
    town.edgeIsCoast = town.polygons.map((poly) =>
      poly.map((a, i) => {
        const b = poly[(i + 1) % poly.length];
        const mx = (a[0] + b[0]) / 2;
        const mz = (a[1] + b[1]) / 2;
        const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
        let nx = -(b[1] - a[1]) / len;
        let nz = (b[0] - a[0]) / len;
        if (insidePolys(mx + nx * 0.05, mz + nz * 0.05, town.polygons)) (nx = -nx), (nz = -nz);
        const px = mx + nx * 0.4;
        const pz = mz + nz * 0.4;
        const coast = !towns.some((t) => t !== town && insidePolys(px, pz, t.polygons));
        if (coast) segments.push([a[0], a[1], b[0], b[1], nx, nz]);
        return coast;
      }),
    );
  }
  return segments;
}

/** Province-wide height function (scene units above the land slab). */
export function makeElevation(coast) {
  // bucket the coastline in a coarse grid so distance lookups stay quick
  const CELL = 4;
  const buckets = new Map();
  const key = (i, j) => `${i},${j}`;
  coast.forEach((s, idx) => {
    const i0 = Math.floor(Math.min(s[0], s[2]) / CELL);
    const i1 = Math.floor(Math.max(s[0], s[2]) / CELL);
    const j0 = Math.floor(Math.min(s[1], s[3]) / CELL);
    const j1 = Math.floor(Math.max(s[1], s[3]) / CELL);
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
      const k = key(i, j);
      if (!buckets.has(k)) buckets.set(k, []);
      buckets.get(k).push(idx);
    }
  });

  const MAX_D = 6;
  function coastDistance(x, z) {
    const ci = Math.floor(x / CELL);
    const cj = Math.floor(z / CELL);
    let best = Infinity;
    const r = Math.ceil(MAX_D / CELL);
    for (let i = ci - r; i <= ci + r; i++) for (let j = cj - r; j <= cj + r; j++) {
      const list = buckets.get(key(i, j));
      if (!list) continue;
      for (const idx of list) {
        const s = coast[idx];
        const d = segmentDistance(x, z, s[0], s[1], s[2], s[3]);
        if (d < best) best = d;
      }
    }
    return Math.min(best, MAX_D);
  }

  let flatten = [];
  function elevation(x, z, d = coastDistance(x, z)) {
    const n = fbm(x, z);
    let h = smooth(d / 3.2) * (0.25 + Math.pow(n, 1.7) * 4.6);
    for (const f of flatten) {
      const k = smooth((Math.hypot(x - f.x, z - f.z) - f.r) / 1.6);
      h *= k;
    }
    return h;
  }

  return {
    coastDistance,
    elevation,
    /** Areas kept flat (tourist spots), [{x, z, r}]. */
    setFlatten(list) {
      flatten = list;
    },
  };
}

// --------------------------------------------------------- triangulation
function delaunay(points) {
  let minX = Infinity;
  let minZ = Infinity;
  let maxX = -Infinity;
  let maxZ = -Infinity;
  for (const [x, z] of points) {
    if (x < minX) minX = x;
    if (z < minZ) minZ = z;
    if (x > maxX) maxX = x;
    if (z > maxZ) maxZ = z;
  }
  const d = Math.max(maxX - minX, maxZ - minZ) * 20 + 10;
  const mx = (minX + maxX) / 2;
  const mz = (minZ + maxZ) / 2;
  const pts = points.concat([[mx - d, mz - d], [mx + d, mz - d], [mx, mz + d]]);
  const n = points.length;

  const circum = (a, b, c) => {
    const [ax, az] = pts[a];
    const [bx, bz] = pts[b];
    const [cx, cz] = pts[c];
    const D = 2 * (ax * (bz - cz) + bx * (cz - az) + cx * (az - bz)) || 1e-12;
    const ux = ((ax * ax + az * az) * (bz - cz) + (bx * bx + bz * bz) * (cz - az) + (cx * cx + cz * cz) * (az - bz)) / D;
    const uz = ((ax * ax + az * az) * (cx - bx) + (bx * bx + bz * bz) * (ax - cx) + (cx * cx + cz * cz) * (bx - ax)) / D;
    return { a, b, c, x: ux, z: uz, r2: (ax - ux) ** 2 + (az - uz) ** 2 };
  };

  let tris = [circum(n, n + 1, n + 2)];
  for (let i = 0; i < n; i++) {
    const [px, pz] = pts[i];
    const edges = new Map();
    const keep = [];
    for (const t of tris) {
      if ((px - t.x) ** 2 + (pz - t.z) ** 2 < t.r2) {
        for (const [u, v] of [[t.a, t.b], [t.b, t.c], [t.c, t.a]]) {
          const k = u < v ? `${u}_${v}` : `${v}_${u}`;
          edges.set(k, edges.has(k) ? null : [u, v]);
        }
      } else keep.push(t);
    }
    for (const e of edges.values()) if (e) keep.push(circum(e[0], e[1], i));
    tris = keep;
  }
  return tris.filter((t) => t.a < n && t.b < n && t.c < n).map((t) => [t.a, t.b, t.c]);
}

// ---------------------------------------------------------------- colours
const COL = {
  sand: new THREE.Color(0xf3d79a),
  wetSand: new THREE.Color(0xe7c47f),
  grass: new THREE.Color(0x5ad843),
  grass2: new THREE.Color(0x7ce35a),
  meadow: new THREE.Color(0x43c23a),
  forest: new THREE.Color(0x2f9a35),
  deepForest: new THREE.Color(0x22772c),
  rock: new THREE.Color(0x9b7e5e),
  cliff: new THREE.Color(0xc0683c),
  peak: new THREE.Color(0x7d6a58),
  soil: new THREE.Color(0xa87a4a),
};

function faceColor(h, d, x, z, out) {
  const v = valueNoise(x / 1.7, z / 1.7, 9);
  if (d < 0.45 && h < 0.35) return out.copy(v > 0.5 ? COL.sand : COL.wetSand);
  if (h < 0.7) return out.copy(COL.grass).lerp(COL.grass2, v * 0.8);
  if (h < 1.5) return out.copy(COL.meadow).lerp(COL.forest, smooth((h - 0.7) / 0.8) * 0.6 + v * 0.3);
  if (h < 2.6) return out.copy(COL.forest).lerp(COL.deepForest, v);
  if (h < 3.4) return out.copy(v > 0.55 ? COL.cliff : COL.rock).lerp(COL.deepForest, 0.25);
  return out.copy(COL.peak).lerp(COL.cliff, v * 0.5);
}

// ------------------------------------------------------------ town mesh
/**
 * Builds the terrain surface (and border skirts) for one town.
 * `base` is the slab height the terrain sits on.
 */
export function buildTownTerrain(town, elev, base) {
  const area = town.areaKm2 || 50;
  const spacing = THREE.MathUtils.clamp(Math.sqrt(area) / 16, 0.55, 1.2);
  const rand = (() => {
    let s = town.muni.id * 7919;
    return () => ((s = (s * 16807) % 2147483647) / 2147483647);
  })();

  const points = [];
  const boundary = [];
  town.polygons.forEach((poly, pi) => {
    poly.forEach((a, i) => {
      const b = poly[(i + 1) % poly.length];
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const steps = Math.max(1, Math.ceil(len / (spacing * 0.8)));
      for (let k = 0; k < steps; k++) {
        const t = k / steps;
        const p = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
        points.push(p);
        boundary.push({ p, coast: town.edgeIsCoast[pi][i] });
      }
    });
  });

  // jittered inner grid, kept off the boundary to avoid slivers
  const box = town.box;
  for (let x = box.min.x; x <= box.max.x; x += spacing) {
    for (let z = box.min.z; z <= box.max.z; z += spacing) {
      const px = x + (rand() - 0.5) * spacing * 0.6;
      const pz = z + (rand() - 0.5) * spacing * 0.6;
      if (!insidePolys(px, pz, town.polygons)) continue;
      let near = false;
      for (const poly of town.polygons) {
        for (let i = 0; i < poly.length && !near; i++) {
          const a = poly[i];
          const b = poly[(i + 1) % poly.length];
          if (segmentDistance(px, pz, a[0], a[1], b[0], b[1]) < spacing * 0.4) near = true;
        }
      }
      if (!near) points.push([px, pz]);
    }
  }

  // heights per point (coastal boundary points stay at the shore)
  const coastD = points.map(([x, z]) => elev.coastDistance(x, z));
  const heights = points.map(([x, z], i) => elev.elevation(x, z, coastD[i]));
  boundary.forEach((b, i) => {
    if (b.coast) {
      heights[i] = 0;
      coastD[i] = 0;
    }
  });

  const tris = delaunay(points).filter(([a, b, c]) => {
    const cx = (points[a][0] + points[b][0] + points[c][0]) / 3;
    const cz = (points[a][1] + points[b][1] + points[c][1]) / 3;
    return insidePolys(cx, cz, town.polygons);
  });

  const pos = new Float32Array(tris.length * 9);
  const col = new Float32Array(tris.length * 9);
  const c = new THREE.Color();
  tris.forEach(([a, b, cc], t) => {
    // make every face point up
    const ax = points[a][0];
    const az = points[a][1];
    const cross = (points[b][1] - az) * (points[cc][0] - ax) - (points[b][0] - ax) * (points[cc][1] - az);
    const order = cross > 0 ? [a, b, cc] : [a, cc, b];
    let hSum = 0;
    let dSum = 0;
    let xSum = 0;
    let zSum = 0;
    order.forEach((idx, k) => {
      pos[t * 9 + k * 3] = points[idx][0];
      pos[t * 9 + k * 3 + 1] = base + heights[idx];
      pos[t * 9 + k * 3 + 2] = points[idx][1];
      hSum += heights[idx];
      dSum += coastD[idx];
      xSum += points[idx][0];
      zSum += points[idx][1];
    });
    faceColor(hSum / 3, dSum / 3, xSum / 3, zSum / 3, c);
    for (let k = 0; k < 3; k++) col.set([c.r, c.g, c.b], t * 9 + k * 3);
  });

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  geometry.setAttribute("color", new THREE.BufferAttribute(col, 3));
  geometry.computeVertexNormals();

  // earthy skirts under inland borders so a lifted town looks solid
  const skirt = [];
  for (let i = 0; i < boundary.length; i++) {
    const a = boundary[i];
    const b = boundary[i + 1];
    if (!b || a.coast) continue;
    const ha = heights[i];
    const hb = heights[i + 1];
    if (ha < 0.05 && hb < 0.05) continue;
    const [ax, az] = a.p;
    const [bx, bz] = b.p;
    if (Math.hypot(bx - ax, bz - az) > spacing * 1.5) continue; // jump between rings
    skirt.push(ax, base + ha, az, bx, base + hb, bz, bx, 0, bz, ax, base + ha, az, bx, 0, bz, ax, 0, az);
  }
  let skirtGeometry = null;
  if (skirt.length) {
    skirtGeometry = new THREE.BufferGeometry();
    skirtGeometry.setAttribute("position", new THREE.BufferAttribute(new Float32Array(skirt), 3));
    skirtGeometry.computeVertexNormals();
  }
  return { geometry, skirtGeometry };
}

// ------------------------------------------------------- shallow water
/** Turquoise shelves along every coast: light near the beach, deeper further out. */
export function buildShoreBands(coast) {
  const bands = [
    { width: 2.4, color: 0x3fb6d0, y: 0.03 },
    { width: 1.0, color: 0x7fe6d6, y: 0.05 },
  ];
  const group = new THREE.Group();
  for (const band of bands) {
    const verts = [];
    for (const [ax, az, bx, bz, nx, nz] of coast) {
      const w = band.width;
      const a2 = [ax + nx * w, az + nz * w];
      const b2 = [bx + nx * w, bz + nz * w];
      verts.push(ax, band.y, az, b2[0], band.y, b2[1], bx, band.y, bz);
      verts.push(ax, band.y, az, a2[0], band.y, a2[1], b2[0], band.y, b2[1]);
      // round joint at the corner
      const seg = 6;
      for (let k = 0; k < seg; k++) {
        const t0 = (k / seg) * Math.PI * 2;
        const t1 = ((k + 1) / seg) * Math.PI * 2;
        verts.push(ax, band.y, az, ax + Math.cos(t1) * w, band.y, az + Math.sin(t1) * w, ax + Math.cos(t0) * w, band.y, az + Math.sin(t0) * w);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(verts), 3));
    geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: band.color, side: THREE.DoubleSide, fog: true }));
    m.raycast = () => {};
    m.renderOrder = -1;
    group.add(m);
  }
  return group;
}
