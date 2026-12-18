import * as THREE from "three";
import { asset } from "./map-assets.js";

// =====================================================================
// A small low-poly diorama for each tourist spot, styled like the
// original island model (flat-shaded, bright colours) and re-using its
// palms / boats / bridge / arch where they help.
//
// Every scene stands on y = 0, fits in a circle of radius ~1.9 and may
// register animations in group.userData.ticks (called with seconds).
// =====================================================================

const C = {
  sand: 0xf6dca0,
  whiteSand: 0xfff4dc,
  grass: 0x4fd445,
  darkGrass: 0x2f9a30,
  jungle: 0x247a2a,
  rock: 0x9a958a,
  darkRock: 0x5f5a52,
  limestone: 0xb9b4a4,
  water: 0x38c8d8,
  lagoon: 0x2fd6b0,
  deepWater: 0x2a7fd0,
  wood: 0x9a6236,
  darkWood: 0x6b4022,
  nipa: 0xc9a25a,
  roof: 0x8a5a2b,
  red: 0xc8452c,
  white: 0xffffff,
};

// ---------------------------------------------------------------- helpers
const materialCache = new Map();
function mat(color, { opacity, rough = 0.85, emissive = 0, side } = {}) {
  const key = `${color}|${opacity}|${rough}|${emissive}|${side}`;
  if (!materialCache.has(key)) {
    materialCache.set(
      key,
      new THREE.MeshStandardMaterial({
        color,
        roughness: rough,
        flatShading: true,
        transparent: opacity != null,
        opacity: opacity ?? 1,
        depthWrite: opacity == null,
        emissive,
        side: side ?? THREE.FrontSide,
      }),
    );
  }
  return materialCache.get(key);
}

function mesh(geometry, material, [x = 0, y = 0, z = 0] = [], rot = null, scale = null) {
  const m = new THREE.Mesh(geometry, material);
  m.position.set(x, y, z);
  if (rot) m.rotation.set(rot[0] || 0, rot[1] || 0, rot[2] || 0);
  if (scale) Array.isArray(scale) ? m.scale.set(...scale) : m.scale.setScalar(scale);
  return m;
}

function seeded(seed) {
  let t = seed >>> 0;
  return () => {
    t += 0x6d2b79f5;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

/** Low-poly lump: an icosahedron with its corners nudged (no cracks). */
function lumpGeometry(seed, amount = 0.25, detail = 0) {
  const geo = new THREE.IcosahedronGeometry(1, detail);
  const pos = geo.attributes.position;
  const offsets = new Map();
  const rand = seeded(seed);
  for (let i = 0; i < pos.count; i++) {
    const key = `${pos.getX(i).toFixed(3)},${pos.getY(i).toFixed(3)},${pos.getZ(i).toFixed(3)}`;
    if (!offsets.has(key)) offsets.set(key, 1 + (rand() - 0.5) * 2 * amount);
    const k = offsets.get(key);
    pos.setXYZ(i, pos.getX(i) * k, pos.getY(i) * k, pos.getZ(i) * k);
  }
  geo.computeVertexNormals();
  return geo;
}

function lump(seed, color, pos, scale, amount) {
  return mesh(lumpGeometry(seed, amount), mat(color), pos, [0, seed % 6, 0], scale);
}

function disc(radius, color, height = 0.1, pos = [0, 0, 0], segments = 10, opts) {
  return mesh(new THREE.CylinderGeometry(radius, radius * 1.06, height, segments), mat(color, opts), [pos[0], pos[1] + height / 2, pos[2]]);
}

function ellipse(rx, rz, color, height, pos = [0, 0, 0], opts) {
  const m = disc(1, color, height, pos, 12, opts);
  m.scale.set(rx, 1, rz);
  return m;
}

function box(w, h, d, color, pos = [0, 0, 0], rot, opts) {
  return mesh(new THREE.BoxGeometry(w, h, d), mat(color, opts), pos, rot);
}

function cyl(rTop, rBottom, h, color, pos = [0, 0, 0], rot, seg = 6) {
  return mesh(new THREE.CylinderGeometry(rTop, rBottom, h, seg), mat(color), pos, rot);
}

function cone(r, h, color, pos = [0, 0, 0], seg = 6, rot) {
  return mesh(new THREE.ConeGeometry(r, h, seg), mat(color), pos, rot);
}

/** Palm from the original model (falls back to a simple palm). */
function palm(size = 1.3, pos = [0, 0, 0], lean = 0, rotY = Math.random() * 6.28) {
  const p = asset("palm", size);
  let g = p;
  if (!g) {
    g = new THREE.Group();
    g.add(cyl(0.035, 0.05, size * 0.7, C.wood, [0, size * 0.35, 0]));
    for (let i = 0; i < 5; i++) {
      const leaf = box(size * 0.5, 0.02, 0.12, C.darkGrass, [Math.cos((i / 5) * 6.28) * size * 0.2, size * 0.7, Math.sin((i / 5) * 6.28) * size * 0.2], [0, -(i / 5) * 6.28, -0.35]);
      g.add(leaf);
    }
  }
  const holder = new THREE.Group();
  holder.position.set(...pos);
  holder.rotation.set(0, rotY, lean);
  holder.add(g);
  return holder;
}

/** Filipino bangka: slim hull with bamboo outriggers. */
function bangka(pos = [0, 0, 0], rotY = 0, trim = 0x2f6fd0, s = 1) {
  const g = new THREE.Group();
  const hull = mesh(new THREE.CylinderGeometry(0.09, 0.05, 1, 6), mat(C.white), [0, 0.06, 0], [0, 0, Math.PI / 2], [1, 1, 1.4]);
  g.add(hull);
  g.add(box(0.98, 0.03, 0.12, trim, [0, 0.12, 0]));
  for (const z of [-0.32, 0.32]) {
    g.add(cyl(0.015, 0.015, 0.9, 0xd7c08a, [0, 0.05, z], [0, 0, Math.PI / 2], 4));
  }
  for (const x of [-0.25, 0.2]) g.add(cyl(0.012, 0.012, 0.66, 0xd7c08a, [x, 0.13, 0], [Math.PI / 2, 0, 0], 4));
  g.position.set(...pos);
  g.rotation.y = rotY;
  g.scale.setScalar(s);
  return g;
}

/** Bobbing on the water. */
function bob(obj, ticks, amount = 0.03, speed = 1.6, phase = Math.random() * 6) {
  const y0 = obj.position.y;
  ticks.push((t) => {
    obj.position.y = y0 + Math.sin(t * speed + phase) * amount;
    obj.rotation.z = Math.sin(t * speed * 0.8 + phase) * 0.05;
  });
  return obj;
}

function nipaHut(pos = [0, 0, 0], rotY = 0, stilts = 0.12, s = 1) {
  const g = new THREE.Group();
  for (const [x, z] of [[-0.2, -0.17], [0.2, -0.17], [-0.2, 0.17], [0.2, 0.17]]) g.add(cyl(0.025, 0.025, stilts + 0.05, C.darkWood, [x, (stilts + 0.05) / 2, z], null, 4));
  g.add(box(0.55, 0.04, 0.46, C.wood, [0, stilts + 0.05, 0]));
  g.add(box(0.44, 0.3, 0.36, 0xd9b47a, [0, stilts + 0.22, 0]));
  g.add(box(0.1, 0.18, 0.02, C.darkWood, [0, stilts + 0.16, 0.185]));
  g.add(cone(0.42, 0.32, C.roof, [0, stilts + 0.52, 0], 4, [0, Math.PI / 4, 0]));
  g.position.set(...pos);
  g.rotation.y = rotY;
  g.scale.setScalar(s);
  return g;
}

function umbrella(pos, color = C.red) {
  const g = new THREE.Group();
  g.add(cyl(0.012, 0.012, 0.42, C.white, [0, 0.21, 0], null, 4));
  g.add(cone(0.24, 0.1, color, [0, 0.45, 0], 8));
  g.add(box(0.12, 0.02, 0.28, 0x3a8fd8, [0.18, 0.03, 0.05], [0, 0.3, 0]));
  g.position.set(...pos);
  return g;
}

/** A curling wave with a foam lip, rolling in and out. */
function wave(length, pos, rotY, ticks, { surfer = false, phase = 0 } = {}) {
  const g = new THREE.Group();
  // a tube lying along x, open on the shore side, tapering at both ends
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  shape.quadraticCurveTo(0.05, 0.32, 0.26, 0.36); // back of the wave rising
  shape.quadraticCurveTo(0.44, 0.36, 0.42, 0.18); // lip curling over
  shape.quadraticCurveTo(0.34, 0.24, 0.3, 0.16);
  shape.quadraticCurveTo(0.22, 0.05, 0.18, 0);
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, { depth: length, bevelEnabled: false, curveSegments: 4 });
  geo.translate(-0.22, 0, -length / 2);
  geo.rotateY(-Math.PI / 2); // extrude along x, curl faces +z (the shore)
  const verts = geo.attributes.position;
  for (let i = 0; i < verts.count; i++) {
    const f = 1 - Math.pow(Math.abs(verts.getX(i)) / (length / 2), 3); // taper the ends
    verts.setY(i, verts.getY(i) * Math.max(0.15, f));
  }
  geo.computeVertexNormals();
  g.add(mesh(geo, mat(0x1f9ad6, { rough: 0.3 }), [0, 0, 0], null, [1, 1.8, 1.3]));
  // white foam riding the lip
  const foam = mesh(new THREE.CylinderGeometry(0.045, 0.045, length * 0.8, 6), mat(C.white), [0, 0.6, 0.24], [0, 0, Math.PI / 2]);
  g.add(foam);
  let rider = null;
  if (surfer) {
    rider = new THREE.Group();
    rider.add(box(0.26, 0.02, 0.07, 0xffd23a, [0, 0, 0]));
    rider.add(cyl(0.025, 0.03, 0.14, 0x1a2e1a, [0, 0.08, 0], null, 5));
    rider.add(mesh(new THREE.SphereGeometry(0.03, 6, 4), mat(0x8a5a33), [0, 0.18, 0]));
    rider.position.set(0, 0.5, 0.3);
    rider.rotation.x = -0.5;
    g.add(rider);
  }
  g.position.set(...pos);
  g.rotation.y = rotY;
  const z0 = g.position.clone();
  const dir = new THREE.Vector3(0, 0, 1).applyAxisAngle(new THREE.Vector3(0, 1, 0), rotY);
  ticks.push((t) => {
    const f = Math.sin(t * 0.9 + phase);
    g.position.copy(z0).addScaledVector(dir, f * 0.12);
    if (rider) rider.position.x = Math.sin(t * 0.6 + phase) * length * 0.35;
  });
  return g;
}

// one shared scrolling texture for every waterfall
let fallTexture = null;
function waterfallTexture() {
  if (fallTexture) return fallTexture;
  const canvas = document.createElement("canvas");
  canvas.width = 64;
  canvas.height = 128;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#7fdcf5";
  ctx.fillRect(0, 0, 64, 128);
  for (let i = 0; i < 40; i++) {
    ctx.fillStyle = Math.random() < 0.5 ? "#ffffff" : "#bff0ff";
    ctx.fillRect(Math.random() * 64, Math.random() * 128, 2 + Math.random() * 4, 12 + Math.random() * 30);
  }
  fallTexture = new THREE.CanvasTexture(canvas);
  fallTexture.wrapS = fallTexture.wrapT = THREE.RepeatWrapping;
  fallTexture.colorSpace = THREE.SRGBColorSpace;
  return fallTexture;
}

function waterfallSheet(w, h, pos, ticks, rotY = 0) {
  const tex = waterfallTexture();
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(w, h),
    new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: 0.92, side: THREE.DoubleSide }),
  );
  m.position.set(pos[0], pos[1] + h / 2, pos[2]);
  m.rotation.y = rotY;
  ticks.push((t) => (tex.offset.y = t * 0.9));
  return m;
}

function splash(pos, ticks) {
  const g = new THREE.Group();
  for (let i = 0; i < 4; i++) {
    const s = mesh(new THREE.IcosahedronGeometry(0.07, 0), mat(C.white, { opacity: 0.85 }), [(i - 1.5) * 0.08, 0.05, 0]);
    g.add(s);
    ticks.push((t) => {
      const f = (t * 1.6 + i * 0.25) % 1;
      s.position.y = 0.04 + f * 0.18;
      s.scale.setScalar(1 - f * 0.6);
    });
  }
  g.position.set(...pos);
  return g;
}

function steam(pos, ticks) {
  const g = new THREE.Group();
  for (let i = 0; i < 4; i++) {
    const m = new THREE.MeshStandardMaterial({ color: 0xffffff, transparent: true, opacity: 0.6, flatShading: true, depthWrite: false });
    const puff = mesh(new THREE.IcosahedronGeometry(0.1, 0), m);
    g.add(puff);
    ticks.push((t) => {
      const f = (t * 0.35 + i / 4) % 1;
      puff.position.set(Math.sin(f * 6 + i) * 0.06, 0.1 + f * 0.9, 0);
      puff.scale.setScalar(0.6 + f * 1.6);
      m.opacity = 0.65 * (1 - f);
    });
  }
  g.position.set(...pos);
  return g;
}

function jellyfish(pos, ticks, phase) {
  const g = new THREE.Group();
  g.add(mesh(new THREE.SphereGeometry(0.07, 8, 4, 0, Math.PI * 2, 0, Math.PI / 2), mat(0xffa6d8, { opacity: 0.75, emissive: 0x401030 })));
  for (let i = 0; i < 3; i++) g.add(cyl(0.006, 0.006, 0.08, 0xffd0ea, [(i - 1) * 0.03, -0.04, 0], null, 3));
  g.position.set(...pos);
  const y0 = pos[1];
  ticks.push((t) => (g.position.y = y0 + Math.sin(t * 1.4 + phase) * 0.05));
  return g;
}

function limestoneIslet(seed, pos, h, r) {
  const g = new THREE.Group();
  g.add(lump(seed, C.limestone, [0, h * 0.45, 0], [r, h * 0.55, r], 0.22));
  g.add(lump(seed + 7, C.jungle, [0, h * 0.95, 0], [r * 0.95, h * 0.18, r * 0.95], 0.3));
  g.add(lump(seed + 3, C.darkGrass, [r * 0.25, h * 1.05, -r * 0.1], [r * 0.5, h * 0.14, r * 0.5], 0.3));
  g.position.set(...pos);
  return g;
}

function forestTree(pos, s = 1, color = C.jungle) {
  const g = new THREE.Group();
  g.add(cyl(0.03, 0.04, 0.18 * s, C.darkWood, [0, 0.09 * s, 0], null, 4));
  g.add(cone(0.16 * s, 0.38 * s, color, [0, 0.36 * s, 0], 6));
  g.position.set(...pos);
  return g;
}

function mangrove(pos, s = 1) {
  const g = new THREE.Group();
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    g.add(cyl(0.012, 0.012, 0.22 * s, C.darkWood, [Math.cos(a) * 0.06 * s, 0.09 * s, Math.sin(a) * 0.06 * s], [Math.sin(a) * 0.4, 0, -Math.cos(a) * 0.4], 3));
  }
  g.add(lump(Math.floor(pos[0] * 100 + pos[2] * 37) & 0xff, 0x2e7d32, [0, 0.27 * s, 0], [0.17 * s, 0.12 * s, 0.17 * s], 0.3));
  g.position.set(...pos);
  return g;
}

function boardwalk(points, y, width = 0.16) {
  const g = new THREE.Group();
  for (let i = 0; i < points.length - 1; i++) {
    const [ax, az] = points[i];
    const [bx, bz] = points[i + 1];
    const len = Math.hypot(bx - ax, bz - az);
    const seg = box(len, 0.03, width, C.wood, [(ax + bx) / 2, y, (az + bz) / 2], [0, -Math.atan2(bz - az, bx - ax), 0]);
    g.add(seg);
    const steps = Math.max(1, Math.round(len / 0.35));
    for (let k = 0; k <= steps; k++) {
      const x = ax + ((bx - ax) * k) / steps;
      const z = az + ((bz - az) * k) / steps;
      g.add(cyl(0.012, 0.012, y, C.darkWood, [x, y / 2, z], null, 3));
    }
  }
  return g;
}

// ---------------------------------------------------------------- scenes
// Built mainly from the original island model's own pieces (A = place one).
// Small extras (lighthouse, tower, waves, steam, jellyfish) only where the
// original has nothing that fits.
function A(g, key, size, pos = [0, 0, 0], rotY = 0, opts) {
  const o = asset(key, size, opts);
  if (!o) return null;
  o.position.set(...pos);
  o.rotation.y = rotY;
  g.add(o);
  return o;
}

function palms(g, list) {
  list.forEach(([x, z, s = 1.3, lean = 0]) => g.add(palm(s, [x, 0.05, z], lean)));
}

function boat(g, t, pos, rotY = 0, size = 0.9) {
  let b = A(g, "boat", size, pos, rotY);
  if (!b) {
    b = bangka(pos, rotY);
    g.add(b);
  }
  return bob(b, t, 0.025, 1.4);
}

const scenes = {
  "hagukan-cave"(g, t) {
    g.add(disc(1.8, C.grass, 0.05));
    A(g, "arch", 3.0, [0, 0.03, -0.2], 0.4);
    A(g, "boulders", 1.6, [-1.1, 0.03, 0.7], 0.8);
    g.add(ellipse(0.45, 0.3, 0x29e0e6, 0.04, [0.2, 0.03, 0.75], { emissive: 0x0a5a60, rough: 0.2 }));
    A(g, "flowerRocks", 0.9, [1.1, 0.03, 0.8], 2.0);
    palms(g, [[1.4, -0.6, 1.2], [-1.4, -0.5, 1.1]]);
  },

  "alegria-beach"(g, t) {
    g.add(ellipse(1.9, 1.0, C.whiteSand, 0.06, [0, 0, -0.2]));
    g.add(ellipse(1.9, 0.5, C.water, 0.04, [0, 0, 1.0], { opacity: 0.85, rough: 0.2 }));
    palms(g, [[-1.3, -0.6, 1.5, 0.15], [-0.7, -0.85, 1.3], [0.1, -0.7, 1.4], [0.9, -0.85, 1.25], [1.4, -0.5, 1.5, -0.12]]);
    A(g, "flowerRocks", 0.9, [-1.5, 0.05, 0.3], 1.2);
    g.add(umbrella([0.1, 0.06, 0.15]));
    g.add(umbrella([0.75, 0.06, 0.05], 0xf0c030));
    boat(g, t, [1.3, 0.05, 1.1], 0.4);
    boat(g, t, [-0.8, 0.05, 1.2], -0.3, 0.8);
  },

  "corregidor-island"(g, t) {
    g.add(disc(1.9, C.sand, 0.3, [0, -0.1, 0], 12));
    A(g, "plateaus", 3.2, [0, 0.15, 0], 0.5);
    g.add(cyl(0.07, 0.1, 0.5, C.white, [0.4, 0.75, -0.3], null, 8));
    g.add(box(0.15, 0.06, 0.15, C.red, [0.4, 1.02, -0.3]));
    g.add(cone(0.1, 0.12, C.red, [0.4, 1.12, -0.3], 8));
    palms(g, [[-1.2, 0.8, 1.1], [1.3, 0.7, 1.0], [-0.9, -1.1, 1.2]]);
    boat(g, t, [1.5, 0.0, 1.4], 0.6);
  },

  "red-mountain"(g, t) {
    g.add(disc(1.9, 0xd9894a, 0.05));
    A(g, "mountain", 3.8, [0, 0.03, 0], 0.2);
    A(g, "boulders", 1.4, [1.2, 0.03, 1.0], 2.4);
    g.add(forestTree([-1.4, 0.05, 0.9], 1.3, 0x3c8a2e));
    g.add(forestTree([-1.0, 0.05, 1.3], 1.0, 0x3c8a2e));
  },

  "sohoton-cove"(g, t) {
    g.add(disc(1.9, C.lagoon, 0.06, [0, 0, 0], 14, { rough: 0.2 }));
    A(g, "rockIslet", 1.5, [-1.0, 0.04, -0.8], 0.3);
    A(g, "rockIslet", 1.8, [0.4, 0.04, -1.2], 2.1);
    A(g, "rockIslet", 1.2, [1.3, 0.04, 0.2], 4.0);
    A(g, "rockIslet", 1.0, [-1.4, 0.04, 0.6], 1.2);
    for (let i = 0; i < 5; i++) g.add(jellyfish([-0.3 + Math.cos(i * 1.3) * 0.5, 0.12, 0.4 + Math.sin(i * 1.7) * 0.3], t, i));
    const b = A(g, "barco", 0.7, [0.3, 0.05, 0.8], 0.6);
    if (b) bob(b, t);
  },

  "coconut-road"(g, t) {
    g.add(disc(1.9, C.grass, 0.05));
    const road = A(g, "road", 3.8, [0, 0.07, 0], 0.3, { flatten: 1 });
    if (!road) g.add(box(3.8, 0.03, 0.42, 0x4a4a4f, [0, 0.07, 0], [0, 0.3, 0]));
    const rand = seeded(6);
    for (let i = 0; i < 20; i++) {
      const along = -1.7 + (i % 10) * 0.38;
      const side = i < 10 ? -1 : 1;
      const off = side * (0.55 + rand() * 0.55);
      const x = along * Math.cos(0.3) + off * Math.sin(0.3);
      const z = -along * Math.sin(0.3) + off * Math.cos(0.3);
      if (Math.hypot(x, z) < 1.85) g.add(palm(1.1 + rand() * 0.4, [x, 0.05, z]));
    }
    A(g, "ferns", 1.0, [1.3, 0.05, 1.0], 0.5);
  },

  "lumondo-hanging-bridge"(g, t) {
    g.add(ellipse(1.9, 0.75, C.water, 0.04, [0, 0, 0], { opacity: 0.9, rough: 0.2 }));
    A(g, "boulders", 1.5, [-1.45, 0.02, 0.1], 0);
    A(g, "boulders", 1.5, [1.45, 0.02, -0.1], 3.1);
    const bridge = A(g, "bridge", 3.0, [0, 0.25, 0], 0);
    if (bridge) t.push((time) => (bridge.rotation.x = Math.sin(time * 1.2) * 0.025));
    palms(g, [[-1.5, -0.7, 1.2], [1.5, 0.7, 1.1]]);
    boat(g, t, [0.3, 0.04, 0.5], 0.2, 0.7);
  },

  "togonan-falls"(g, t) {
    g.add(disc(1.9, C.grass, 0.05));
    A(g, "waterfall", 3.4, [0, 0.03, -0.3], 0);
    A(g, "boulders", 1.5, [1.2, 0.03, 0.9], 1.0);
    A(g, "ferns", 1.2, [-1.2, 0.03, 0.9], 2.0);
    g.add(splash([0, 0.06, 0.6], t));
    for (let i = 0; i < 7; i++) g.add(box(0.22, 0.05, 0.12, 0xb0a490, [1.4, 0.07 + i * 0.12, 0.2 - i * 0.14]));
  },

  "magpupungko-rock-pools"(g, t) {
    g.add(ellipse(1.9, 1.25, C.water, 0.04, [0, 0, 0], { opacity: 0.85, rough: 0.2 }));
    g.add(ellipse(1.5, 0.95, 0x8f8a7c, 0.14, [0, 0.02, -0.1]));
    [[-0.6, -0.2, 0.35], [0.2, -0.45, 0.28], [0.45, 0.25, 0.3], [-0.25, 0.4, 0.22]].forEach(([x, z, r]) =>
      g.add(ellipse(r, r * 0.8, 0x2fe0d0, 0.03, [x, 0.15, z], { rough: 0.15, emissive: 0x0a4a40 })),
    );
    A(g, "rock", 1.3, [1.05, 0.15, -0.5], 0.4);
    A(g, "stones", 1.2, [-1.0, 0.15, -0.6], 1.0);
    g.add(wave(1.6, [0, 0, 1.05], 0, t));
    palms(g, [[-1.4, -0.9, 1.1]]);
  },

  "sugba-lagoon"(g, t) {
    g.add(disc(1.9, 0x1fc79a, 0.06, [0, 0, 0], 14, { rough: 0.2 }));
    A(g, "ferns", 1.6, [-1.1, 0.04, -0.9], 0.4);
    A(g, "ferns", 1.4, [1.2, 0.04, -0.8], 2.2);
    A(g, "ferns", 1.2, [-1.3, 0.04, 0.8], 4.0);
    A(g, "rockIslet", 1.0, [1.2, 0.04, 0.9], 1.5);
    const raft = new THREE.Group();
    raft.add(box(0.9, 0.06, 0.6, C.wood, [0, 0.08, 0]));
    A(raft, "hut", 0.7, [0.1, 0.11, 0], 0.2);
    raft.add(box(0.4, 0.03, 0.08, C.white, [-0.55, 0.28, 0]));
    raft.position.set(0, 0, 0);
    g.add(bob(raft, t, 0.015, 1));
    const b = A(g, "barco", 0.6, [0.6, 0.05, 0.8], 0.8);
    if (b) bob(b, t);
  },

  "guyam-island"(g, t) {
    g.add(disc(1.6, C.water, 0.02, [0, -0.05, 0], 14, { opacity: 0.55, rough: 0.2 }));
    g.add(disc(1.05, C.whiteSand, 0.3, [0, -0.15, 0], 12));
    palms(g, [[-0.2, -0.1, 1.4, 0.1], [0.3, 0.15, 1.2, -0.15], [0.1, -0.45, 1.1], [-0.5, 0.35, 1.0, 0.25]]);
    A(g, "hut", 0.55, [0.55, 0.15, -0.3], 0.4);
    A(g, "flowerRocks", 0.5, [-0.6, 0.15, -0.4], 0);
    boat(g, t, [1.25, 0.02, 0.7], 0.6, 0.8);
  },

  "cloud-9"(g, t) {
    g.add(ellipse(1.9, 1.3, C.water, 0.04, [0, 0, 0.2], { opacity: 0.85, rough: 0.2 }));
    g.add(ellipse(1.6, 0.45, C.sand, 0.06, [0, 0, -1.0]));
    palms(g, [[-1.2, -1.1, 1.3], [1.3, -1.0, 1.1], [-0.5, -1.2, 1.0]]);
    g.add(boardwalk([[0, -0.9], [0, 0.35], [0.35, 0.6]], 0.25));
    const tower = new THREE.Group();
    for (const [x, z] of [[-0.18, -0.18], [0.18, -0.18], [-0.18, 0.18], [0.18, 0.18]]) tower.add(cyl(0.02, 0.02, 1.05, C.darkWood, [x, 0.52, z], null, 4));
    [0.3, 0.6, 0.9].forEach((y) => tower.add(box(0.46, 0.03, 0.46, C.wood, [0, y, 0])));
    tower.add(cone(0.38, 0.25, C.roof, [0, 1.15, 0], 4, [0, Math.PI / 4, 0]));
    tower.position.set(0.55, 0, 0.75);
    g.add(tower);
    g.add(wave(1.8, [-0.6, 0, 1.35], 0.1, t, { surfer: true }));
  },

  "mapaso-hot-spring"(g, t) {
    g.add(disc(1.8, C.grass, 0.05));
    [[-0.6, -0.2, 0.45], [0.55, -0.35, 0.38], [0.1, 0.6, 0.32]].forEach(([x, z, r], i) => {
      A(g, "stones", r * 2.6, [x, 0.04, z], i * 1.7);
      g.add(disc(r * 0.8, 0x6fe0d8, 0.07, [x, 0.04, z], 10, { rough: 0.15, emissive: 0x0c3a36 }));
      g.add(steam([x, 0.1, z], t));
    });
    A(g, "hut", 0.9, [1.25, 0.05, 0.7], -0.6);
    A(g, "ferns", 1.0, [-1.3, 0.05, 0.8], 0.4);
  },

  "mabua-pebble-beach"(g, t) {
    g.add(ellipse(1.9, 0.95, 0x8d8a85, 0.06, [0, 0, -0.3]));
    g.add(ellipse(1.9, 0.55, C.water, 0.04, [0, 0, 0.9], { opacity: 0.85, rough: 0.2 }));
    A(g, "stones", 1.4, [-0.9, 0.06, -0.3], 0);
    A(g, "stones", 1.2, [0.3, 0.06, -0.6], 1.6);
    A(g, "stones", 1.3, [1.1, 0.06, -0.1], 3.1);
    A(g, "flowerRocks", 1.0, [-0.2, 0.06, 0.2], 0.7);
    g.add(wave(1.4, [-0.6, 0, 1.05], 0, t));
    palms(g, [[-1.5, -0.9, 1.3, 0.1], [1.5, -0.9, 1.2]]);
    boat(g, t, [1.2, 0.04, 1.1], -0.4, 0.8);
  },

  "naked-island"(g, t) {
    g.add(disc(1.9, C.water, 0.02, [0, -0.05, 0], 14, { opacity: 0.6, rough: 0.2 }));
    const bar = ellipse(1.4, 0.5, C.whiteSand, 0.12, [0, 0, 0]);
    bar.rotation.y = 0.3;
    g.add(bar);
    g.add(ellipse(0.75, 0.28, 0xfffaf0, 0.14, [0.2, 0, -0.05]));
    g.add(umbrella([0.3, 0.12, 0.0], 0xff7aa8));
    boat(g, t, [-1.25, 0.0, 0.7], 0.4);
    boat(g, t, [1.35, 0.0, 0.75], -0.3);
  },

  "daku-island"(g, t) {
    g.add(disc(1.9, C.whiteSand, 0.3, [0, -0.15, 0], 14));
    g.add(ellipse(1.4, 1.0, C.grass, 0.1, [0, 0.12, -0.3]));
    const rand = seeded(16);
    for (let i = 0; i < 8; i++) {
      const a = rand() * Math.PI * 2;
      const r = 0.3 + rand() * 0.8;
      g.add(palm(1.0 + rand() * 0.5, [Math.cos(a) * r, 0.2, Math.sin(a) * r * 0.7 - 0.4]));
    }
    A(g, "house", 0.9, [-0.7, 0.15, 0.95], 0.2);
    A(g, "hut", 0.7, [0.1, 0.15, 1.1], -0.1);
    A(g, "hut", 0.7, [0.8, 0.15, 0.9], -0.3);
    boat(g, t, [-1.35, 0.02, 1.4], 0.5);
    A(g, "boats", 1.1, [1.3, 0.02, 1.45], -0.4);
  },

  "maasin-river"(g, t) {
    g.add(disc(1.9, C.grass, 0.05));
    const pts = [[-1.9, -0.8], [-0.8, -0.2], [0.2, 0.1], [1.0, 0.5], [1.9, 0.7]];
    for (let i = 0; i < pts.length - 1; i++) {
      const [ax, az] = pts[i];
      const [bx, bz] = pts[i + 1];
      const len = Math.hypot(bx - ax, bz - az);
      g.add(box(len + 0.2, 0.04, 0.6, 0x3cb8c8, [(ax + bx) / 2, 0.06, (az + bz) / 2], [0, -Math.atan2(bz - az, bx - ax), 0], { rough: 0.2 }));
    }
    // the famous bent coconut tree leaning out over the river
    const bent = new THREE.Group();
    const big = asset("bigPalm", 1.8) || palm(1.6);
    bent.add(big);
    bent.position.set(-0.1, 0.05, -0.5);
    bent.rotation.set(0, 0.4, -0.9);
    g.add(bent);
    const swing = new THREE.Group();
    swing.add(cyl(0.006, 0.006, 0.45, 0xe8d8b0, [0, -0.22, 0], null, 3));
    swing.add(box(0.08, 0.02, 0.04, C.wood, [0, -0.45, 0]));
    swing.position.set(0.5, 0.65, -0.1);
    g.add(swing);
    t.push((time) => (swing.rotation.z = Math.sin(time * 1.8) * 0.35));
    const b = A(g, "barco", 0.6, [0.9, 0.08, 0.45], 0.4);
    if (b) bob(b, t);
    A(g, "ferns", 1.2, [1.2, 0.05, -0.8], 1.2);
    palms(g, [[-1.3, 0.6, 1.2], [0.5, -1.3, 1.1]]);
  },

  "pacifico-beach"(g, t) {
    g.add(ellipse(1.9, 0.85, C.sand, 0.06, [0, 0, -0.5]));
    g.add(ellipse(1.9, 0.8, 0x2fa8d8, 0.04, [0, 0, 0.75], { opacity: 0.85, rough: 0.2 }));
    g.add(wave(1.8, [-0.5, 0, 0.8], 0, t, { surfer: true }));
    g.add(wave(1.6, [0.8, 0, 1.35], 0, t, { phase: 1.5 }));
    [[0.2, 0xffd23a], [0.45, 0xff7aa8], [0.7, 0x3a8fd8]].forEach(([x, c], i) => g.add(box(0.07, 0.38, 0.02, c, [x, 0.25, -0.35], [0.1, 0, (i - 1) * 0.15])));
    palms(g, [[-1.4, -0.85, 1.5, 0.12], [-0.8, -1.05, 1.3], [1.4, -0.95, 1.4, -0.1]]);
    A(g, "hut", 0.75, [-0.2, 0.06, -0.95], 0.2);
  },

  "taktak-falls"(g, t) {
    g.add(disc(1.9, C.grass, 0.05));
    A(g, "waterfall", 2.6, [0, 0.03, -0.6], 0.3);
    A(g, "plateaus", 1.8, [0.1, 0.03, 0.6], 1.1);
    A(g, "boulders", 1.3, [-1.2, 0.03, 0.6], 0.7);
    A(g, "ferns", 1.1, [1.3, 0.03, 0.4], 2.5);
    g.add(splash([0, 0.06, 0.1], t));
  },

  "tiktikan-lake"(g, t) {
    g.add(disc(1.9, C.jungle, 0.05));
    g.add(disc(1.25, 0x2fb8a8, 0.06, [0, 0.01, 0], 12, { rough: 0.2 }));
    A(g, "boulders", 1.4, [-1.3, 0.05, -0.8], 0.2);
    A(g, "ferns", 1.3, [1.2, 0.05, -1.0], 1.0);
    A(g, "ferns", 1.1, [-1.2, 0.05, 1.0], 3.0);
    const rand = seeded(20);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + 0.3;
      g.add(forestTree([Math.cos(a) * (1.55 + rand() * 0.2), 0.05, Math.sin(a) * (1.55 + rand() * 0.2)], 1 + rand() * 0.5));
    }
    for (let i = 0; i < 7; i++) g.add(jellyfish([Math.cos(i * 0.9) * 0.7, 0.12, Math.sin(i * 1.3) * 0.6], t, i));
    g.add(boardwalk([[0.95, 0.95], [0.5, 0.5]], 0.14));
  },

  "lake-mainit"(g, t) {
    g.add(disc(1.9, C.grass, 0.05));
    g.add(ellipse(1.6, 1.15, 0x3a8fd8, 0.06, [0, 0.01, 0.25], { rough: 0.25 }));
    g.add(ellipse(0.9, 0.6, 0x1f5fb0, 0.065, [0, 0.01, 0.25], { rough: 0.25 }));
    A(g, "mountain", 3.0, [0, 0.03, -1.25], 0);
    [[-0.7, 0.5], [0.75, -0.1]].forEach(([x, z]) => {
      for (const [dx, dz, w, d] of [[0, -0.18, 0.4, 0.02], [0, 0.18, 0.4, 0.02], [-0.2, 0, 0.02, 0.38], [0.2, 0, 0.02, 0.38]]) g.add(box(w, 0.04, d, 0xd7c08a, [x + dx, 0.1, z + dz]));
    });
    boat(g, t, [0.2, 0.08, 0.75], 0.5, 0.7);
    const b = A(g, "barco", 0.55, [-0.3, 0.08, -0.05], -0.8);
    if (b) bob(b, t);
    A(g, "hut", 0.7, [1.5, 0.05, 0.7], -0.8);
  },

  "lake-mahucdam"(g, t) {
    g.add(disc(1.9, C.grass, 0.05));
    A(g, "boulders", 1.8, [-0.9, 0.03, -1.0], 0.3);
    A(g, "plateaus", 1.5, [1.0, 0.03, -1.0], 2.0);
    g.add(ellipse(1.0, 0.7, 0x3aa0c8, 0.06, [0, 0.01, 0.3], { rough: 0.2 }));
    const rand = seeded(22);
    for (let i = 0; i < 7; i++) g.add(forestTree([-1.5 + rand() * 3.0, 0.05, 1.05 + rand() * 0.5], 1 + rand() * 0.5, 0x2a6f3a));
    const a = new THREE.Vector3(-1.3, 1.0, -0.3);
    const b = new THREE.Vector3(1.3, 0.55, 0.7);
    g.add(cyl(0.025, 0.025, 1.0, C.darkWood, [a.x, 0.5, a.z], null, 4));
    g.add(cyl(0.025, 0.025, 0.55, C.darkWood, [b.x, 0.28, b.z], null, 4));
    const line = mesh(new THREE.CylinderGeometry(0.006, 0.006, a.distanceTo(b), 3), mat(0x333333));
    line.position.copy(a).add(b).multiplyScalar(0.5);
    line.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
    g.add(line);
    const rider = cyl(0.03, 0.035, 0.12, 0xff7a3a, [0, 0, 0], null, 5);
    g.add(rider);
    t.push((time) => rider.position.copy(a).lerp(b, (time * 0.18) % 1).add(new THREE.Vector3(0, -0.09, 0)));
    A(g, "hut", 0.75, [0.9, 0.05, 0.15], -0.4);
  },

  "day-asan-floating-village"(g, t) {
    g.add(disc(1.9, 0x3aa8b0, 0.05, [0, 0, 0], 14, { rough: 0.2 }));
    A(g, "ferns", 1.4, [-1.2, 0.03, -1.0], 0.2);
    A(g, "ferns", 1.4, [1.2, 0.03, -1.0], 1.8);
    A(g, "ferns", 1.2, [1.3, 0.03, 0.9], 3.3);
    const houses = [[-0.8, -0.3, 0.2], [-0.2, -0.6, -0.1], [0.5, -0.4, 0.3], [0.8, 0.3, -0.2], [-0.5, 0.45, 0.1]];
    houses.forEach(([x, z, r], i) => {
      for (const [dx, dz] of [[-0.18, -0.15], [0.18, -0.15], [-0.18, 0.15], [0.18, 0.15]]) g.add(cyl(0.02, 0.02, 0.32, C.darkWood, [x + dx, 0.16, z + dz], null, 3));
      A(g, i === 2 ? "house" : "hut", i === 2 ? 0.75 : 0.6, [x, 0.32, z], r);
    });
    g.add(boardwalk([[-0.8, -0.3], [-0.2, -0.6], [0.5, -0.4], [0.8, 0.3], [-0.5, 0.45], [-0.8, -0.3]], 0.32, 0.1));
    boat(g, t, [0.1, 0.06, 1.0], 0.3, 0.75);
    A(g, "boats", 1.0, [-1.0, 0.06, 1.0], -0.5);
  },

  "cagbuntog-beach"(g, t) {
    g.add(ellipse(1.9, 0.9, C.sand, 0.06, [0, 0, -0.35]));
    g.add(ellipse(1.9, 0.6, C.water, 0.04, [0, 0, 0.9], { opacity: 0.85, rough: 0.2 }));
    g.add(wave(1.5, [0, 0, 1.05], 0, t));
    const p1 = [-0.7, 0.06, -0.6];
    const p2 = [0.1, 0.06, -0.75];
    g.add(palm(1.4, p1, 0.08));
    g.add(palm(1.35, p2, -0.08));
    const hammock = mesh(
      new THREE.CylinderGeometry(0.09, 0.09, 0.7, 8, 1, true, Math.PI, Math.PI),
      mat(0xff8a3a, { side: THREE.DoubleSide }),
      [(p1[0] + p2[0]) / 2, 0.32, (p1[2] + p2[2]) / 2],
      [0, -Math.atan2(p2[2] - p1[2], p2[0] - p1[0]), Math.PI / 2],
    );
    g.add(hammock);
    t.push((time) => (hammock.rotation.x = Math.sin(time * 1.3) * 0.12));
    palms(g, [[1.4, -0.85, 1.5, -0.1]]);
    A(g, "house", 0.9, [0.9, 0.06, -0.35], -0.3);
    boat(g, t, [-1.2, 0.04, 1.05], 0.4);
  },
};

/** Returns the spot's diorama, or null when there's no custom scene. */
export function buildSpotScene(spot) {
  const build = scenes[spot.slug];
  if (!build) return null;
  const g = new THREE.Group();
  const ticks = [];
  build(g, ticks);
  g.userData.ticks = ticks;
  g.userData.height = new THREE.Box3().setFromObject(g).max.y;
  return g;
}

export const hasSpotScene = (slug) => Boolean(scenes[slug]);
