import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { CSS2DRenderer, CSS2DObject } from "three/examples/jsm/renderers/CSS2DRenderer.js";
import { Water } from "three/examples/jsm/objects/Water.js";
import { MUNICIPALITIES, SPOT_CATEGORIES, SPOTS, spotsByMunicipality } from "./src/data/catalog.js";
import { project } from "./src/data/projection.js";
import { loadAssets, asset, instanced, footprint, assets } from "./src/map-assets.js";
import { buildSpotScene } from "./src/spot-scenes.js";
import { classifyCoast, makeElevation, buildTownTerrain, buildShoreBands } from "./src/terrain.js";

// =====================================================================
// 3D province map of Surigao del Norte
//   Province view: all 21 towns, click one.
//   Town view: camera flies in, that town's tourist spots appear as pins.
// 1 scene unit = 1 km (see src/data/projection.js).
// =====================================================================

const LAND_DEPTH = 0.9;
const FOCUS_LIFT = 0.5;
const FALLBACK_SPOT_IMAGE = "/map.png";

// bright, saturated greens like the grass of the original island model
const AREA_COLORS = {
  Mainland: [0x3fc63a, 0x34b52f, 0x4fd445, 0x2ea82a, 0x5cdc4c],
  Siargao: [0x62d64a, 0x4cc93c, 0x76e05a, 0x43bd35],
  "Bucas Grande": [0x55cf42],
};
const SAND = 0xf3c27f;
const CATEGORY_ICONS = {
  Beach: "🏖️",
  Cave: "🕳️",
  Waterfall: "💦",
  Island: "🏝️",
  "Lagoon & Cove": "🛶",
  Viewpoint: "⛰️",
  Landmark: "📍",
  "Lake & Spring": "🌊",
};
const SPOT_COLORS = {
  Beach: 0xf3d58a,
  Cave: 0x5b4a3c,
  Waterfall: 0x5fc7f0,
  Island: 0x8bd45f,
  "Lagoon & Cove": 0x36c2b4,
  Viewpoint: 0xc8643c,
  Landmark: 0xd9a35f,
  "Lake & Spring": 0x4aa3df,
};

const categoryName = Object.fromEntries(SPOT_CATEGORIES.map((c) => [c.id, c.name]));

// ---------------------------------------------------------------------
// Scene, camera, renderer
// ---------------------------------------------------------------------
const scene = new THREE.Scene();
scene.background = new THREE.Color(0xe8c7a5);
scene.fog = new THREE.Fog(0xffc89c, 140, 520);

const camera = new THREE.PerspectiveCamera(50, window.innerWidth / window.innerHeight, 0.1, 5000);
camera.position.set(0, 160, 170);

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
renderer.domElement.classList.add("render-canvas");
document.body.appendChild(renderer.domElement);

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.screenSpacePanning = false;
controls.minPolarAngle = 0.15;
controls.maxPolarAngle = Math.PI / 2 - 0.12;
controls.minDistance = 4;
controls.maxDistance = 260;
controls.rotateSpeed = 0.7;

const hemiLight = new THREE.HemisphereLight(0xffe8cf, 0x7a6a55, 1.6);
scene.add(hemiLight);
const sun = new THREE.DirectionalLight(0xffd9b0, 2.4);
sun.position.set(60, 90, 40);
scene.add(sun);

const waterNormals = new THREE.TextureLoader().load("/waternormals.jpg", (t) => {
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
});
const water = new Water(new THREE.PlaneGeometry(4000, 4000), {
  textureWidth: 1024,
  textureHeight: 1024,
  waterNormals,
  sunDirection: sun.position.clone().normalize(),
  sunColor: 0xffd1a1,
  waterColor: 0x2a5d9a,
  distortionScale: 2.2,
  fog: true,
});
water.rotation.x = -Math.PI / 2;
water.position.y = 0;
scene.add(water);

const labelRenderer = new CSS2DRenderer();
labelRenderer.setSize(window.innerWidth, window.innerHeight);
Object.assign(labelRenderer.domElement.style, { position: "absolute", top: "0", left: "0", pointerEvents: "none" });
labelRenderer.domElement.classList.add("label-renderer");
document.body.appendChild(labelRenderer.domElement);

if (import.meta.env.DEV) window.__sdn = { THREE, scene, camera, controls };

// ---------------------------------------------------------------------
// Main menu / loading screen (unchanged behaviour)
// ---------------------------------------------------------------------
const mainScene = document.getElementById("mainScene");
const showcaseBtn = document.getElementById("showcase-btn");
const bookingBtn = document.getElementById("booking-btn");
const loadingScreen = document.getElementById("loadingScreen");
const loadingPercent = document.getElementById("loadingPercent");
const loadingBarFill = document.getElementById("loadingBarFill");
const loadingEnterBtn = document.getElementById("loadingEnterBtn");
const mainSceneTransitionMs = 420;
const loadingScreenTransitionMs = 420;
const skipLoadingFromQuery = new URLSearchParams(window.location.search).get("skipLoading") === "1";
const skipLoadingFromReturn = sessionStorage.getItem("skipMainLoadingOnce") === "1";
const skipLoadingScreen = skipLoadingFromQuery || skipLoadingFromReturn;

let mapReady = false;
let pendingShowcaseZoom = false;
let mainSceneHideTimer = null;
let mainSceneShowTimer = null;
let sceneTransitionInProgress = false;
let loadingProgress = 0;
let loadingReady = false;

window.musicManager?.mountControls({ defaultTrack: "lofi" });

function setLoadingProgress(pct) {
  if (loadingPercent) loadingPercent.textContent = `${pct}%`;
  if (loadingBarFill) loadingBarFill.style.width = `${pct}%`;
}

const loadingProgressTimer = window.setInterval(() => {
  if (loadingReady) return;
  loadingProgress = Math.min(30, loadingProgress + 2);
  setLoadingProgress(loadingProgress);
}, 180);

if (skipLoadingScreen) {
  loadingReady = true;
  window.clearInterval(loadingProgressTimer);
  if (skipLoadingFromReturn && mainScene) mainScene.classList.add("is-returning");
  loadingScreen?.setAttribute("data-state", "hidden");
  setLoadingProgress(100);
  if (loadingEnterBtn) loadingEnterBtn.disabled = false;
  if (skipLoadingFromReturn) sessionStorage.removeItem("skipMainLoadingOnce");
  window.history.replaceState({}, document.title, window.location.pathname);
  if (skipLoadingFromReturn && mainScene) {
    window.setTimeout(() => mainScene.classList.remove("is-returning"), mainSceneTransitionMs);
  }
}

function hideLoadingScreen() {
  if (!loadingScreen || loadingScreen.dataset.state === "hidden") return;
  window.musicManager?.playTrack("lofi", { forceEnable: true });
  loadingScreen.setAttribute("data-state", "exiting");
  window.setTimeout(() => loadingScreen.setAttribute("data-state", "hidden"), loadingScreenTransitionMs);
}

function setLoadingReady() {
  loadingReady = true;
  window.clearInterval(loadingProgressTimer);
  setLoadingProgress(100);
  if (loadingScreen && loadingScreen.dataset.state !== "hidden") loadingScreen.setAttribute("data-state", "ready");
  if (loadingEnterBtn) loadingEnterBtn.disabled = false;
}

loadingEnterBtn?.addEventListener("click", hideLoadingScreen);

function clearSceneTimers() {
  if (mainSceneHideTimer) clearTimeout(mainSceneHideTimer);
  if (mainSceneShowTimer) clearTimeout(mainSceneShowTimer);
  mainSceneHideTimer = mainSceneShowTimer = null;
}

function enterShowcase() {
  if (sceneTransitionInProgress) return;
  sceneTransitionInProgress = true;
  window.musicManager?.playTrack("beach", { forceEnable: true });
  clearSceneTimers();
  document.body.classList.remove("pre-render-active");

  if (mainScene) {
    mainScene.classList.add("is-exiting");
    mainSceneHideTimer = setTimeout(() => {
      mainScene.classList.add("is-hidden");
      mainScene.classList.remove("is-exiting");
      sceneTransitionInProgress = false;
      mainSceneHideTimer = null;
    }, mainSceneTransitionMs);
  } else {
    sceneTransitionInProgress = false;
  }

  if (mapReady) showProvince();
  else pendingShowcaseZoom = true;
}

function enterBooking() {
  if (sceneTransitionInProgress) return;
  sceneTransitionInProgress = true;
  clearSceneTimers();
  mainScene?.classList.add("is-exiting");
  window.setTimeout(() => (window.location.href = "/landing.html"), mainSceneTransitionMs);
}

function returnToMainScene() {
  if (sceneTransitionInProgress) return;
  sceneTransitionInProgress = true;
  if (window.musicManager?.getEnabled()) window.musicManager.playTrack("lofi");
  else window.musicManager?.setTrackName("lofi");
  clearSceneTimers();
  closeSpotFrame();
  if (focusedTown) showProvince({ instant: false });

  if (mainScene) {
    mainScene.classList.remove("is-hidden");
    mainScene.classList.add("is-exiting");
    requestAnimationFrame(() => requestAnimationFrame(() => mainScene.classList.remove("is-exiting")));
    mainSceneShowTimer = setTimeout(() => {
      document.body.classList.add("pre-render-active");
      sceneTransitionInProgress = false;
      mainSceneShowTimer = null;
    }, mainSceneTransitionMs);
  } else {
    document.body.classList.add("pre-render-active");
    sceneTransitionInProgress = false;
  }
}

showcaseBtn?.addEventListener("click", enterShowcase);
bookingBtn?.addEventListener("click", enterBooking);

// ---------------------------------------------------------------------
// Camera flights
// ---------------------------------------------------------------------
const cameraTargetPosition = new THREE.Vector3();
const cameraTargetLookAt = new THREE.Vector3();
let movingCamera = false;

function flyTo(position, target) {
  cameraTargetPosition.copy(position);
  cameraTargetLookAt.copy(target);
  movingCamera = true;
}

// stop an automatic flight as soon as the user grabs the camera
controls.addEventListener("start", () => (movingCamera = false));

// ---------------------------------------------------------------------
// Province data → meshes
// ---------------------------------------------------------------------
const towns = []; // { muni, psgc, group, meshes, label, centroid, box, polygons, spots, baseColor }
const townByMuniId = {};
const pickables = [];
let focusedTown = null;
let hoveredTown = null;
let provinceView = { position: new THREE.Vector3(0, 150, 160), target: new THREE.Vector3() };

const inkLine = new THREE.LineBasicMaterial({ color: 0x1f4a17, transparent: true, opacity: 0.35 });

function pointInPolygon([x, z], poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, zi] = poly[i];
    const [xj, zj] = poly[j];
    if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside;
  }
  return inside;
}

function insideTown(p, town) {
  return town.polygons.some((poly) => pointInPolygon(p, poly));
}

/** Moves a point that fell in the sea (or a neighbour) onto the town's land. */
function snapIntoTown(p, town) {
  if (insideTown(p, town)) return p;
  let best = null;
  let bestD = Infinity;
  for (const poly of town.polygons) {
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const [ax, az] = poly[j];
      const [bx, bz] = poly[i];
      const dx = bx - ax;
      const dz = bz - az;
      const len = dx * dx + dz * dz || 1;
      const t = Math.max(0, Math.min(1, ((p[0] - ax) * dx + (p[1] - az) * dz) / len));
      const q = [ax + t * dx, az + t * dz];
      const d = Math.hypot(q[0] - p[0], q[1] - p[1]);
      if (d < bestD) (bestD = d), (best = { q, poly });
    }
  }
  // step inward toward that polygon's middle until we're on land
  const c = best.poly.reduce((a, [x, z]) => [a[0] + x / best.poly.length, a[1] + z / best.poly.length], [0, 0]);
  for (const step of [0.08, 0.15, 0.25, 0.4, 0.6]) {
    const r = [best.q[0] + (c[0] - best.q[0]) * step, best.q[1] + (c[1] - best.q[1]) * step];
    if (insideTown(r, town)) return r;
  }
  return town.centroid;
}

/** Keeps pins of the same town from sitting on top of each other. */
function spreadPoints(points, town, minGap, free = []) {
  const ok = (p, i) => free[i] || insideTown(p, town);
  for (let iter = 0; iter < 30; iter++) {
    let moved = false;
    for (let i = 0; i < points.length; i++) {
      for (let j = i + 1; j < points.length; j++) {
        const dx = points[j][0] - points[i][0];
        const dz = points[j][1] - points[i][1];
        const d = Math.hypot(dx, dz);
        if (d < minGap) {
          const push = (minGap - d) / 2 + 0.01;
          const ux = d ? dx / d : 1;
          const uz = d ? dz / d : 0;
          const a = [points[i][0] - ux * push, points[i][1] - uz * push];
          const b = [points[j][0] + ux * push, points[j][1] + uz * push];
          if (ok(a, i)) points[i] = a;
          if (ok(b, j)) points[j] = b;
          moved = true;
        }
      }
    }
    if (!moved) break;
  }
  return points;
}

function shapeFromRing(ring) {
  // projected z is "south"; the shape lives in XY and is rotated onto the ground
  const shape = new THREE.Shape();
  ring.forEach(([x, z], i) => (i ? shape.lineTo(x, -z) : shape.moveTo(x, -z)));
  shape.closePath();
  return shape;
}

function buildTown(data, muni, colorIndex) {
  const palette = AREA_COLORS[muni.area] || AREA_COLORS.Mainland;
  const baseColor = new THREE.Color(palette[colorIndex % palette.length]);
  const group = new THREE.Group();
  group.name = `town-${muni.id}`;

  // terrain surface (vertex-coloured, added once the whole province is known)
  const material = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.92,
    flatShading: true,
    transparent: true,
    opacity: 1,
  });
  const sideMaterial = new THREE.MeshStandardMaterial({ color: SAND, roughness: 1, flatShading: true, transparent: true });
  const skirtMaterial = new THREE.MeshStandardMaterial({ color: 0xa87a4a, roughness: 1, flatShading: true, transparent: true, side: THREE.DoubleSide });

  const meshes = [];
  for (const ring of data.polygons) {
    const geometry = new THREE.ExtrudeGeometry(shapeFromRing(ring), {
      depth: LAND_DEPTH,
      bevelEnabled: false,
    });
    geometry.rotateX(-Math.PI / 2); // XY shape → XZ ground, extrude upward
    const mesh = new THREE.Mesh(geometry, [sideMaterial, sideMaterial]);
    mesh.userData.townId = muni.id;
    group.add(mesh);
    meshes.push(mesh);
    pickables.push(mesh);

    const edges = new THREE.LineSegments(new THREE.EdgesGeometry(geometry, 25), inkLine);
    edges.raycast = () => {};
    group.add(edges);
  }
  group.position.y = -0.25; // sit slightly in the water so shores read as coastline
  scene.add(group);

  const box = new THREE.Box3().setFromObject(group);
  const mainBox = new THREE.Box3();
  data.polygons[0].forEach(([x, z]) => mainBox.expandByPoint(new THREE.Vector3(x, 0, z)));
  const spotsHere = spotsByMunicipality[muni.id] || [];

  // town name label (province view)
  const labelEl = document.createElement("button");
  labelEl.type = "button";
  labelEl.className = `town-label${spotsHere.length ? "" : " is-empty"}`;
  labelEl.innerHTML = `<span class="town-label-name"></span>${
    spotsHere.length ? `<span class="town-label-count">${spotsHere.length}</span>` : ""
  }`;
  labelEl.querySelector(".town-label-name").textContent = muni.name;
  labelEl.title = spotsHere.length ? `${muni.name}: ${spotsHere.length} tourist spot${spotsHere.length > 1 ? "s" : ""}` : `${muni.name}: no spots listed yet`;
  labelEl.addEventListener("click", (e) => {
    e.stopPropagation();
    focusTown(muni.id);
  });
  labelEl.addEventListener("mouseenter", () => setHoveredTown(town));
  labelEl.addEventListener("mouseleave", () => setHoveredTown(null));
  const label = new CSS2DObject(labelEl);
  label.position.set(data.centroid[0], LAND_DEPTH + 0.6, data.centroid[1]);
  group.add(label);

  const areaKm2 = data.polygons.reduce((sum, ring) => sum + Math.abs(THREE.ShapeUtils.area(ring.map(([x, z]) => new THREE.Vector2(x, z)))), 0);
  const town = {
    areaKm2,
    muni,
    group,
    meshes,
    material,
    sideMaterial,
    skirtMaterial,
    baseColor,
    label,
    labelEl,
    centroid: data.centroid,
    polygons: data.polygons,
    box,
    mainBox,
    spots: spotsHere,
    spotObjects: [],
  };
  return town;
}

// ---------------------------------------------------------------------
// Spot pins + small props (town view)
// ---------------------------------------------------------------------
function makeProp(category) {
  const color = SPOT_COLORS[category] ?? 0xf0c030;
  const mat = new THREE.MeshStandardMaterial({ color, roughness: 0.8, flatShading: true });
  const g = new THREE.Group();
  const s = 0.5;
  switch (category) {
    case "Viewpoint": {
      const m = new THREE.Mesh(new THREE.ConeGeometry(1.4 * s, 2.4 * s, 5), mat);
      m.position.y = 1.2 * s;
      g.add(m);
      break;
    }
    case "Waterfall": {
      const rock = new THREE.Mesh(new THREE.BoxGeometry(1.4 * s, 2.2 * s, 0.9 * s), new THREE.MeshStandardMaterial({ color: 0x7d7468, flatShading: true }));
      rock.position.y = 1.1 * s;
      const fall = new THREE.Mesh(new THREE.BoxGeometry(0.6 * s, 2 * s, 0.2 * s), mat);
      fall.position.set(0, 1 * s, 0.5 * s);
      g.add(rock, fall);
      break;
    }
    case "Cave": {
      const m = new THREE.Mesh(new THREE.DodecahedronGeometry(1 * s, 0), mat);
      m.position.y = 0.6 * s;
      m.scale.y = 0.8;
      g.add(m);
      break;
    }
    case "Lagoon & Cove":
    case "Lake & Spring": {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(1.2 * s, 1.2 * s, 0.12, 7), mat);
      m.position.y = 0.08;
      g.add(m);
      break;
    }
    case "Landmark": {
      const m = new THREE.Mesh(new THREE.BoxGeometry(1 * s, 1.4 * s, 1 * s), mat);
      m.position.y = 0.7 * s;
      const roof = new THREE.Mesh(new THREE.ConeGeometry(0.85 * s, 0.8 * s, 4), new THREE.MeshStandardMaterial({ color: 0x9b4a2c, flatShading: true }));
      roof.position.y = 1.8 * s;
      roof.rotation.y = Math.PI / 4;
      g.add(m, roof);
      break;
    }
    default: {
      // Beach / Island: a little palm tree on sand
      const sand = new THREE.Mesh(new THREE.CylinderGeometry(1 * s, 1.1 * s, 0.12, 7), mat);
      sand.position.y = 0.06;
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.1 * s, 0.14 * s, 1.8 * s, 5), new THREE.MeshStandardMaterial({ color: 0x8a5a33, flatShading: true }));
      trunk.position.y = 0.95 * s;
      const leaves = new THREE.Mesh(new THREE.ConeGeometry(0.9 * s, 0.6 * s, 6), new THREE.MeshStandardMaterial({ color: 0x2f8f3a, flatShading: true }));
      leaves.position.y = 1.9 * s;
      g.add(sand, trunk, leaves);
    }
  }
  return g;
}

// Spot props, made from the original island model's pieces when it loaded,
// otherwise from the simple shapes above.
function disc(radius, color, height = 0.12) {
  const m = new THREE.Mesh(
    new THREE.CylinderGeometry(radius, radius * 1.08, height, 9),
    new THREE.MeshStandardMaterial({ color, roughness: 0.6, flatShading: true }),
  );
  m.position.y = height / 2;
  return m;
}

function place(obj, x, z, rotY = 0, y = 0) {
  if (!obj) return null;
  obj.position.set(x, y, z);
  obj.rotation.y = rotY;
  return obj;
}

function makeSpotProp(spot, offshore) {
  // hand-built diorama of the actual place, when there is one
  const scene3d = buildSpotScene(spot);
  if (scene3d) return scene3d;
  const category = categoryName[spot.categoryId];
  if (!assets.ready) return makeProp(category);
  const g = new THREE.Group();
  const add = (o) => o && g.add(o);
  const palm = (x, z, size = 1.5) => add(place(asset("palm", size * (0.85 + Math.random() * 0.3)), x, z, Math.random() * 6.28));
  const name = spot.name.toLowerCase();

  if (offshore || category === "Island") {
    add(disc(1.5, SAND, 0.35));
    const top = disc(1.05, 0x4fd445, 0.2);
    top.position.y = 0.4;
    add(top);
    palm(-0.4, -0.2, 1.6);
    palm(0.45, 0.25, 1.3);
    add(place(asset("boat", 1.1), 1.6, 1.0, 0.6, 0.02));
  } else if (name.includes("bridge") || name.includes("boardwalk")) {
    add(place(asset("bridge", 3.2), 0, 0, 0.3, 0.05));
    palm(-1.7, 0.6);
    palm(1.8, -0.5, 1.2);
  } else if (category === "Cave") {
    add(place(asset("arch", 3), 0, 0, 0.5));
    palm(1.4, 0.9, 1.2);
  } else if (category === "Waterfall") {
    add(place(asset("waterfall", 2.6), 0, 0, 0.2));
    palm(-1.3, 0.9, 1.2);
    palm(1.3, 1.0, 1.1);
  } else if (category === "Viewpoint") {
    add(place(asset("mountain", 3.4), 0, 0, Math.random() * 6.28));
  } else if (category === "Landmark") {
    add(place(asset("house", 1.8), 0, 0, 0.4));
    palm(1.3, 0.6);
    palm(-1.2, -0.4, 1.3);
  } else if (category === "Lagoon & Cove") {
    add(disc(1.6, 0x35d0c0, 0.14));
    add(place(asset("boats", 1.5), 0.2, 0.3, 0.8, 0.12));
    add(place(asset("rock", 0.9), -1.5, -0.7));
    palm(1.6, -0.9, 1.2);
  } else if (category === "Lake & Spring") {
    add(disc(1.5, 0x4aa8e8, 0.14));
    add(place(asset("hut", 1.1), 1.7, -0.6, 2.4));
    add(place(asset("boat", 0.9), -0.3, 0.2, 1.1, 0.12));
    palm(-1.6, 0.8, 1.2);
  } else {
    // Beach
    add(disc(1.6, SAND, 0.1));
    palm(-0.6, -0.3, 1.7);
    palm(0.5, -0.6, 1.4);
    palm(0.1, 0.5, 1.2);
    add(place(asset("boat", 1.1), 1.5, 1.1, 0.5, 0.05));
  }
  if (!g.children.length) return makeProp(category);
  const box = new THREE.Box3().setFromObject(g);
  g.userData.height = box.max.y;
  return g;
}

const pulseRings = [];

// Where each spot goes and how big its diorama is. Worked out before the
// terrain is built so the land can be kept flat under every spot.
const SPOT_SIZE = 2.4;
function planSpots(town) {
  // Islands keep their real (offshore) position — tiny islets aren't in the
  // boundary data, so they get their own little sand-and-palm islet.
  const free = town.spots.map((s) => categoryName[s.categoryId] === "Island" && !insideTown(project(s.lat, s.lng), town));
  const raw = town.spots.map((s, i) => (free[i] ? project(s.lat, s.lng) : snapIntoTown(project(s.lat, s.lng), town)));
  const size = Math.max(town.mainBox.max.x - town.mainBox.min.x, town.mainBox.max.z - town.mainBox.min.z);
  const propScale = SPOT_SIZE * THREE.MathUtils.clamp(size / 18, 0.75, 1.3);
  const points = spreadPoints(raw, town, Math.max(3.9 * propScale, size * 0.16), free);
  town.spotPlan = { free, points, propScale, radius: 2.0 * propScale };
}

function buildSpotPins(town) {
  if (town.spotObjects.length) return;
  const { free, points, propScale } = town.spotPlan;

  town.spots.forEach((spot, i) => {
    const [x, z] = points[i];
    const category = categoryName[spot.categoryId];
    const accent = `#${new THREE.Color(SPOT_COLORS[category] ?? 0xf0c030).getHexString()}`;
    const holder = new THREE.Group();
    holder.position.set(x, free[i] ? 0.25 : LAND_DEPTH + (elevation ? elevation.elevation(x, z) : 0) + 0.02, z);

    const prop = makeSpotProp(spot, free[i]);
    prop.scale.multiplyScalar(propScale);
    holder.add(prop);
    const ringHolder = new THREE.Group();
    ringHolder.scale.setScalar(propScale);
    holder.add(ringHolder);

    // pulsing ring on the ground
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(2.05, 2.3, 40),
      new THREE.MeshBasicMaterial({ color: accent, transparent: true, opacity: 0.8, side: THREE.DoubleSide, depthWrite: false }),
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.06;
    ring.userData.phase = i * 0.37;
    ring.raycast = () => {};
    ringHolder.add(ring);
    pulseRings.push(ring);

    const div = document.createElement("button");
    div.type = "button";
    div.className = "spot-pin";
    div.style.setProperty("--accent", accent);
    div.style.setProperty("--delay", `${(i * 0.23) % 1.6}s`);
    div.setAttribute("aria-label", spot.name);
    div.innerHTML = `
      <span class="spot-pin-bubble">
        <span class="spot-pin-photo"><img alt="" loading="lazy" /></span>
        <span class="spot-pin-num">${i + 1}</span>
        <span class="spot-pin-icon"></span>
      </span>
      <span class="spot-pin-name"></span>`;
    const icon = CATEGORY_ICONS[category] || "📍";
    const photo = div.querySelector(".spot-pin-photo");
    const showIcon = () => {
      photo.classList.add("is-icon");
      photo.textContent = icon;
    };
    const img = div.querySelector("img");
    img.onerror = showIcon;
    if (spot.image) img.src = spot.image;
    else showIcon();
    div.querySelector(".spot-pin-icon").textContent = icon;
    div.querySelector(".spot-pin-name").textContent = spot.name;
    div.addEventListener("mouseenter", () => showHoverCard(div, spot.id));
    div.addEventListener("mouseleave", hideHoverCard);
    div.addEventListener("click", (e) => {
      e.stopPropagation();
      goToSpot(spot.id);
    });
    const pin = new CSS2DObject(div);
    pin.position.set(0, ((prop.userData.height || 1) + 0.45) * propScale, 0);
    holder.add(pin);

    holder.visible = false;
    town.group.add(holder);
    town.spotObjects.push({ spot, holder, div, ticks: prop.userData.ticks || [], world: new THREE.Vector3(x, 0, z) });
  });
}

// ---------------------------------------------------------------------
// Scenery: palms along the coast, grassy hills, a few huts per town,
// drifting clouds and a rainbow — the original island's look, map-wide.
// ---------------------------------------------------------------------
// low-poly trees: round broadleaf crowns low down, pines higher up
const treeTrunkGeometry = new THREE.CylinderGeometry(0.07, 0.1, 0.5, 5).translate(0, 0.25, 0);
const pineGeometry = new THREE.ConeGeometry(0.42, 1.1, 6).translate(0, 0.95, 0);
const broadleafGeometry = new THREE.IcosahedronGeometry(0.48, 0).translate(0, 0.8, 0);
const treeTrunkMaterial = new THREE.MeshStandardMaterial({ color: 0x7a4b28, roughness: 1, flatShading: true });
const treeCrownMaterial = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, flatShading: true });
const TREE_GREENS = [0x2f9a35, 0x3cae3a, 0x23772c, 0x4fc23f, 0x2a8a3a].map((c) => new THREE.Color(c));
let elevation = null;
const clouds = [];

function seededRandom(seed) {
  let t = seed >>> 0;
  return () => {
    t += 0x6d2b79f5;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

function decorateTown(town) {
  const rand = seededRandom(town.muni.id * 9973);
  const decor = new THREE.Group();
  const heightAt = (x, z) => LAND_DEPTH + (elevation ? elevation.elevation(x, z) : 0);
  const plan = town.spotPlan;
  const nearSpot = (p, extra = 0.6) =>
    plan && plan.points.some(([sx, sz]) => Math.hypot(sx - p[0], sz - p[1]) < plan.radius + extra);
  const m4 = (x, z, scale, rotY, y = heightAt(x, z)) =>
    new THREE.Matrix4().compose(
      new THREE.Vector3(x, y, z),
      new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), rotY),
      new THREE.Vector3(scale, scale, scale),
    );
  const randomPointInside = () => {
    const b = town.box;
    const p = [b.min.x + rand() * (b.max.x - b.min.x), b.min.z + rand() * (b.max.z - b.min.z)];
    return insideTown(p, town) ? p : null;
  };

  // palms just inside the coastline
  const palmScale = 1.5 / footprint("palm");
  const palms = [];
  const coastline = [];
  town.polygons.forEach((poly, pi) => {
    for (let i = 0; i < poly.length; i++) {
      if (town.edgeIsCoast && !town.edgeIsCoast[pi][i]) continue;
      const [ax, az] = poly[i];
      const [bx, bz] = poly[(i + 1) % poly.length];
      const len = Math.hypot(bx - ax, bz - az);
      const steps = Math.floor(len / 1.6);
      for (let k = 0; k < steps; k++) {
        const t = (k + rand()) / steps;
        const px = ax + (bx - ax) * t;
        const pz = az + (bz - az) * t;
        const nx = -(bz - az) / len;
        const nz = (bx - ax) / len;
        for (const sign of [1, -1]) {
          const inset = 0.4 + rand() * 0.7;
          const q = [px + nx * inset * sign, pz + nz * inset * sign];
          if (insideTown(q, town)) {
            coastline.push({ p: [px, pz], out: [-nx * sign, -nz * sign] });
            if (rand() < 0.6 && !nearSpot(q, 0)) palms.push(m4(q[0], q[1], palmScale * (0.75 + rand() * 0.6), rand() * 6.28));
            break;
          }
        }
      }
    }
  });
  const palmMesh = instanced("palm", palms.slice(0, 260));
  if (palmMesh) decor.add(palmMesh);

  // forests on the hills
  const pines = [];
  const broad = [];
  const target = Math.min(320, Math.floor(town.areaKm2 * 0.9));
  for (let tries = 0; pines.length + broad.length < target && tries < target * 6; tries++) {
    const p = randomPointInside();
    if (!p || nearSpot(p)) continue;
    const d = elevation ? elevation.coastDistance(p[0], p[1]) : 2;
    const h = elevation ? elevation.elevation(p[0], p[1], d) : 1;
    if (d < 0.7 || h > 3.6) continue;
    if (h < 0.5 && rand() < 0.75) continue; // leave the lowland meadows open
    const s = 0.8 + rand() * 0.7;
    (h > 1.8 ? pines : broad).push(m4(p[0], p[1], s, rand() * 6.28, LAND_DEPTH + h - 0.05));
  }
  const addTrees = (geometry, list) => {
    if (!list.length) return;
    const crown = new THREE.InstancedMesh(geometry, treeCrownMaterial, list.length);
    const trunk = new THREE.InstancedMesh(treeTrunkGeometry, treeTrunkMaterial, list.length);
    list.forEach((m, i) => {
      crown.setMatrixAt(i, m);
      trunk.setMatrixAt(i, m);
      crown.setColorAt(i, TREE_GREENS[Math.floor(rand() * TREE_GREENS.length)]);
    });
    crown.raycast = trunk.raycast = () => {};
    decor.add(crown, trunk);
  };
  addTrees(pineGeometry, pines);
  addTrees(broadleafGeometry, broad);

  // villages: clusters of huts and houses on flat ground near the shore
  const hutScale = 0.9 / footprint("hut");
  const houseScale = 1.1 / footprint("house");
  const huts = [];
  const houses = [];
  const villageCount = town.areaKm2 > 200 ? 3 : town.areaKm2 > 40 ? 2 : 1;
  const villages = [];
  for (let tries = 0; villages.length < villageCount && tries < 200; tries++) {
    const p = randomPointInside();
    if (!p || nearSpot(p, 1.5)) continue;
    const d = elevation ? elevation.coastDistance(p[0], p[1]) : 1;
    if (d < 0.6 || d > 2.5 || (elevation && elevation.elevation(p[0], p[1], d) > 0.8)) continue;
    if (villages.some((v) => Math.hypot(v[0] - p[0], v[1] - p[1]) < 5)) continue;
    villages.push(p);
  }
  if (!villages.length && insideTown(town.centroid, town)) villages.push(town.centroid);
  for (const [vx, vz] of villages) {
    const n = 4 + Math.floor(rand() * 4);
    for (let k = 0; k < n; k++) {
      const a = rand() * Math.PI * 2;
      const r = 0.3 + rand() * 1.0;
      const q = [vx + Math.cos(a) * r, vz + Math.sin(a) * r];
      if (!insideTown(q, town) || nearSpot(q, 0)) continue;
      (rand() < 0.3 ? houses : huts).push(m4(q[0], q[1], (rand() < 0.3 ? houseScale : hutScale) * (0.85 + rand() * 0.3), rand() * 6.28));
    }
  }
  [instanced("hut", huts), instanced("house", houses)].forEach((m) => m && decor.add(m));

  // boats and rocks off the coast
  const boatScale = 1.0 / footprint("boat");
  const stoneScale = 0.9 / footprint("stones");
  const boats = [];
  const stones = [];
  const wantBoats = Math.min(8, 2 + Math.floor(coastline.length / 25));
  for (let tries = 0; tries < 80 && boats.length < wantBoats; tries++) {
    const c = coastline[Math.floor(rand() * coastline.length)];
    if (!c) break;
    const off = 0.9 + rand() * 1.6;
    const q = [c.p[0] + c.out[0] * off, c.p[1] + c.out[1] * off];
    if (towns.some((t) => insideTown(q, t)) || nearSpot(q, 0)) continue;
    boats.push(m4(q[0], q[1], boatScale * (0.8 + rand() * 0.4), rand() * 6.28, 0.28));
  }
  for (let tries = 0; tries < 40 && stones.length < 6; tries++) {
    const c = coastline[Math.floor(rand() * coastline.length)];
    if (!c) break;
    const q = [c.p[0] + c.out[0] * 0.25, c.p[1] + c.out[1] * 0.25];
    if (nearSpot(q, 0)) continue;
    stones.push(m4(q[0], q[1], stoneScale * (0.7 + rand() * 0.6), rand() * 6.28, 0.25));
  }
  [instanced("boat", boats), instanced("stones", stones)].forEach((m) => m && decor.add(m));

  town.group.add(decor);
  town.decor = decor;
}

/** Builds the hilly, colourful land surface for every town. */
function buildTerrain() {
  const coast = classifyCoast(towns);
  elevation = makeElevation(coast);
  towns.forEach(planSpots);
  elevation.setFlatten(
    towns.flatMap((t) => t.spotPlan.points.filter((_, i) => !t.spotPlan.free[i]).map(([x, z]) => ({ x, z, r: t.spotPlan.radius }))),
  );
  for (const town of towns) {
    const { geometry, skirtGeometry } = buildTownTerrain(town, elevation, LAND_DEPTH + 0.005);
    const surface = new THREE.Mesh(geometry, town.material);
    surface.userData.townId = town.muni.id;
    town.group.add(surface);
    pickables.push(surface);
    if (skirtGeometry) {
      const skirt = new THREE.Mesh(skirtGeometry, town.skirtMaterial);
      skirt.raycast = () => {};
      town.group.add(skirt);
    }
    const [cx, cz] = town.centroid;
    town.label.position.y = LAND_DEPTH + elevation.elevation(cx, cz) + 1.0;
  }
  scene.add(buildShoreBands(coast));
}

function addSky(box) {
  const rand = seededRandom(42);
  const w = box.max.x - box.min.x;
  const d = box.max.z - box.min.z;
  for (let i = 0; i < 7; i++) {
    const c = asset("clouds", 14 + rand() * 10);
    if (!c) break;
    c.position.set(box.min.x + rand() * w, 16 + rand() * 8, box.min.z + rand() * d);
    c.rotation.y = rand() * 6.28;
    c.userData.speed = 0.4 + rand() * 0.5;
    scene.add(c);
    clouds.push(c);
  }
  cloudBounds = { min: box.min.x - 20, max: box.max.x + 20 };

  const rainbow = asset("rainbow", 34);
  if (rainbow) {
    // arching over the Surigao Strait, north of the mainland
    rainbow.position.set(box.min.x + w * 0.42, -1, box.min.z - 2);
    scene.add(rainbow);
  }
}
let cloudBounds = null;

// ---------------------------------------------------------------------
// Views
// ---------------------------------------------------------------------
function setTownStyle(town, mode) {
  // mode: "normal" | "dim" | "focus" | "hover"
  const dim = mode === "dim";
  const tint = mode === "hover" ? 1.2 : dim ? 0.72 : 1;
  town.material.color.setRGB(tint, tint, dim ? tint * 0.92 : tint);
  for (const m of [town.material, town.sideMaterial, town.skirtMaterial]) m.opacity = dim ? 0.55 : 1;
  town.targetLift = mode === "focus" ? FOCUS_LIFT : mode === "hover" ? 0.25 : 0;
  if (town.decor) town.decor.visible = !dim;
}

function setHoveredTown(town) {
  if (focusedTown || hoveredTown === town) return;
  if (hoveredTown) {
    setTownStyle(hoveredTown, "normal");
    hoveredTown.labelEl.classList.remove("is-hover");
  }
  hoveredTown = town;
  if (town) {
    setTownStyle(town, "hover");
    town.labelEl.classList.add("is-hover");
  }
  renderer.domElement.style.cursor = town ? "pointer" : "";
}

function showProvince() {
  closeSpotFrame();
  hideHoverCard();
  if (focusedTown) {
    focusedTown.spotObjects.forEach((o) => (o.holder.visible = false));
  }
  focusedTown = null;
  spotTourIndex = 0;
  towns.forEach((t) => {
    setTownStyle(t, "normal");
    t.label.visible = true;
  });
  document.body.classList.remove("town-view");
  townPanel.classList.remove("is-open");
  townPanel.setAttribute("aria-hidden", "true");
  backSceneButton.textContent = "← Back to Main Menu";
  markerTourButton.title = "Go to the next town with tourist spots";
  flyTo(provinceView.position, provinceView.target);
}

function focusTown(muniId) {
  const town = townByMuniId[muniId];
  if (!town) return;
  closeSpotFrame();
  hideHoverCard();
  if (hoveredTown) hoveredTown.labelEl.classList.remove("is-hover");
  hoveredTown = null;
  renderer.domElement.style.cursor = "";

  if (focusedTown && focusedTown !== town) focusedTown.spotObjects.forEach((o) => (o.holder.visible = false));
  focusedTown = town;
  spotTourIndex = 0;
  townTourIndex = Math.max(0, townsWithSpots.indexOf(town)) + 1;

  towns.forEach((t) => {
    setTownStyle(t, t === town ? "focus" : "dim");
    t.label.visible = false;
  });

  buildSpotPins(town);
  town.spotObjects.forEach((o) => (o.holder.visible = true));

  // frame the town's main land plus its spots (ignores far-off islets)
  const frame = town.mainBox.clone();
  const r = town.spotPlan?.radius || 0;
  town.spotObjects.forEach((o) => {
    frame.expandByPoint(o.world.clone().addScalar(r));
    frame.expandByPoint(o.world.clone().addScalar(-r));
  });
  const size = Math.max(frame.max.x - frame.min.x, frame.max.z - frame.min.z, 6);
  const center = new THREE.Vector3((frame.min.x + frame.max.x) / 2, LAND_DEPTH, (frame.min.z + frame.max.z) / 2);
  // on wide screens the town panel covers the left side, so aim a bit left
  if (window.innerWidth > 768) center.x -= size * 0.18;
  const dist = (size * 1.2 + 6) * Math.max(1, 1.2 / camera.aspect);
  flyTo(center.clone().add(new THREE.Vector3(0, dist * 0.85, dist * 0.75)), center);

  document.body.classList.add("town-view");
  renderTownPanel(town);
  backSceneButton.textContent = "← All Towns";
  markerTourButton.title = "Go to the next tourist spot in this town";
}

function goToSpot(spotId) {
  const town = focusedTown;
  const obj = town?.spotObjects.find((o) => o.spot.id === spotId);
  if (!obj) return;
  const p = obj.holder.position.clone();
  p.y += town.group.position.y;
  const k = (town.spotPlan?.propScale || 2) / 1.6;
  flyTo(p.clone().add(new THREE.Vector3(2.5 * k, 6 * k, 7.5 * k)), p.clone().add(new THREE.Vector3(0, 0.8 * k, 0)));
  showSpotModalWithTransition(spotId);
  townPanel.querySelectorAll(".town-spot").forEach((li) => li.classList.toggle("is-active", Number(li.dataset.spotId) === spotId));
}

// ---------------------------------------------------------------------
// Town panel (list of spots in the focused town)
// ---------------------------------------------------------------------
const townPanel = document.getElementById("townPanel");

function renderTownPanel(town) {
  const m = town.muni;
  townPanel.querySelector(".town-panel-title").textContent = m.name;
  townPanel.querySelector(".town-panel-meta").textContent = `${m.type} · ${m.area}`;
  townPanel.querySelector(".town-panel-desc").textContent = m.description || "";
  const list = townPanel.querySelector(".town-panel-spots");
  list.innerHTML = "";
  if (!town.spots.length) {
    const li = document.createElement("li");
    li.className = "town-spot-empty";
    li.textContent = "No tourist spots listed here yet — coming soon!";
    list.appendChild(li);
  }
  town.spots.forEach((s, i) => {
    const li = document.createElement("li");
    li.className = "town-spot";
    li.dataset.spotId = s.id;
    const btn = document.createElement("button");
    btn.type = "button";
    btn.innerHTML = `<span class="town-spot-num">${i + 1}</span><span class="town-spot-name"></span><span class="town-spot-cat"></span>`;
    btn.querySelector(".town-spot-name").textContent = s.name;
    btn.querySelector(".town-spot-cat").textContent = categoryName[s.categoryId] || "";
    btn.addEventListener("click", () => goToSpot(s.id));
    li.appendChild(btn);
    list.appendChild(li);
  });
  townPanel.querySelector(".town-panel-packages").href = `/tours.html?town=${m.id}`;
  townPanel.classList.add("is-open");
  townPanel.setAttribute("aria-hidden", "false");
}

townPanel.querySelector(".town-panel-close")?.addEventListener("click", showProvince);

// ---------------------------------------------------------------------
// Spot details frame (video / photo, description)
// ---------------------------------------------------------------------
const spotModalElement = document.getElementById("spotDetailsModal");
const spotModalCloseButton = document.getElementById("spotDetailsClose");
const spotById = Object.fromEntries(SPOTS.map((s) => [s.id, s]));
const muniById = Object.fromEntries(MUNICIPALITIES.map((m) => [m.id, m]));
let activeSpotId = null;
let goFrameTransitionTimer = null;

function positionSpotFrame() {
  const margin = 14;
  const w = spotModalElement.offsetWidth || Math.min(320, window.innerWidth - 32);
  // the town panel sits on the left, so the spot frame always goes top-right
  spotModalElement.style.left = `${Math.max(margin, window.innerWidth - w - margin)}px`;
  spotModalElement.style.top = `${margin}px`;
  spotModalElement.style.right = "auto";
}

function autoplaySpotVideo(videoElement) {
  videoElement.muted = false;
  const playResult = videoElement.play();
  playResult?.catch?.(() => {
    videoElement.muted = true;
    videoElement.play().catch(() => {});
  });
}

function closeSpotFrame() {
  const videoElement = spotModalElement.querySelector("#spotDetailsVideo");
  videoElement.pause();
  videoElement.currentTime = 0;
  activeSpotId = null;
  if (goFrameTransitionTimer) clearTimeout(goFrameTransitionTimer);
  goFrameTransitionTimer = null;
  spotModalElement.classList.remove("is-open");
  spotModalElement.setAttribute("aria-hidden", "true");
  townPanel?.querySelectorAll(".town-spot").forEach((li) => li.classList.remove("is-active"));
}

function showSpotModalWithTransition(spotId) {
  if (!spotModalElement.classList.contains("is-open")) return showSpotModal(spotId);
  if (goFrameTransitionTimer) clearTimeout(goFrameTransitionTimer);
  spotModalElement.querySelector("#spotDetailsVideo").pause();
  spotModalElement.classList.remove("is-open");
  goFrameTransitionTimer = setTimeout(() => {
    showSpotModal(spotId);
    goFrameTransitionTimer = null;
  }, 180);
}

function showSpotModal(spotId) {
  const spot = spotById[spotId];
  if (!spot) return;
  const muni = muniById[spot.municipalityId];
  const videoElement = spotModalElement.querySelector("#spotDetailsVideo");
  const imageElement = spotModalElement.querySelector("#spotDetailsImage");
  const fallbackElement = spotModalElement.querySelector("#spotDetailsVideoFallback");

  spotModalElement.querySelector("#spotDetailsModalLabel").textContent = spot.name;
  if (spot.video) {
    videoElement.src = spot.video;
    videoElement.style.display = "block";
    imageElement.style.display = "none";
    fallbackElement.textContent = "";
  } else {
    videoElement.pause();
    videoElement.removeAttribute("src");
    videoElement.load();
    videoElement.style.display = "none";
    imageElement.onerror = () => {
      imageElement.onerror = null;
      imageElement.src = FALLBACK_SPOT_IMAGE;
    };
    imageElement.src = spot.image || FALLBACK_SPOT_IMAGE;
    imageElement.alt = spot.name;
    imageElement.style.display = "block";
    fallbackElement.textContent = "Video coming soon.";
  }
  spotModalElement.querySelector("#spotDetailsMunicipality").textContent = `📍 ${muni?.name ?? ""} · ${muni?.area ?? ""}, Surigao del Norte`;
  spotModalElement.querySelector("#spotDetailsDescription").textContent = spot.longDescription || spot.description;
  spotModalElement.querySelector("#spotDetailsPackages").href = `/tours.html?town=${spot.municipalityId}`;

  activeSpotId = spotId;
  spotModalElement.classList.add("is-open");
  spotModalElement.setAttribute("aria-hidden", "false");
  requestAnimationFrame(positionSpotFrame);
  if (spot.video) {
    videoElement.currentTime = 0;
    autoplaySpotVideo(videoElement);
    videoElement.onloadedmetadata = () => activeSpotId && positionSpotFrame();
  }
}

spotModalCloseButton?.addEventListener("click", closeSpotFrame);

// ---------------------------------------------------------------------
// Hover card for spot pins
// ---------------------------------------------------------------------
const hoverCard = document.createElement("div");
hoverCard.className = "tooltip-card card text-white bg-dark shadow";
hoverCard.innerHTML = `
  <img class="card-img-top" alt="" />
  <div class="card-body p-2">
    <h6 class="card-title mb-1"></h6>
    <div class="card-municipality small mb-1"></div>
    <p class="card-text small mb-0"></p>
  </div>`;
document.body.appendChild(hoverCard);

function showHoverCard(target, spotId) {
  const spot = spotById[spotId];
  if (!spot) return;
  const img = hoverCard.querySelector("img");
  img.onerror = () => {
    img.onerror = null;
    img.src = FALLBACK_SPOT_IMAGE;
  };
  img.src = spot.image || FALLBACK_SPOT_IMAGE;
  img.alt = spot.name;
  hoverCard.querySelector(".card-title").textContent = spot.name;
  hoverCard.querySelector(".card-municipality").textContent = `📍 ${muniById[spot.municipalityId]?.name ?? ""}`;
  hoverCard.querySelector(".card-text").textContent = spot.description;
  hoverCard.style.display = "block";
  const rect = target.getBoundingClientRect();
  const w = hoverCard.offsetWidth;
  const h = hoverCard.offsetHeight;
  hoverCard.style.left = `${Math.min(window.innerWidth - w - 12, Math.max(12, rect.left + rect.width / 2 - w / 2))}px`;
  const top = rect.top - h - 8;
  hoverCard.style.top = `${top < 8 ? rect.bottom + 8 : top}px`;
}

function hideHoverCard() {
  hoverCard.style.display = "none";
}

// ---------------------------------------------------------------------
// Buttons: Go (next town / next spot) and Back (all towns / main menu)
// ---------------------------------------------------------------------
let townsWithSpots = [];
let townTourIndex = 0;
let spotTourIndex = 0;

const markerTourButton = document.createElement("button");
markerTourButton.type = "button";
markerTourButton.className = "marker-tour-button";
markerTourButton.textContent = "Go";
markerTourButton.title = "Go to the next town with tourist spots";
markerTourButton.setAttribute("aria-label", "Next");
markerTourButton.disabled = true;
markerTourButton.addEventListener("click", () => {
  if (!mapReady) return;
  if (focusedTown && focusedTown.spots.length) {
    const spot = focusedTown.spots[spotTourIndex % focusedTown.spots.length];
    spotTourIndex += 1;
    goToSpot(spot.id);
    return;
  }
  const town = townsWithSpots[townTourIndex % townsWithSpots.length];
  if (town) focusTown(town.muni.id);
});
document.body.appendChild(markerTourButton);

const backSceneButton = document.createElement("button");
backSceneButton.type = "button";
backSceneButton.className = "scene-back-button";
backSceneButton.textContent = "← Back to Main Menu";
backSceneButton.addEventListener("click", () => (focusedTown ? showProvince() : returnToMainScene()));
document.body.appendChild(backSceneButton);

window.addEventListener("keydown", (event) => {
  if (event.target instanceof HTMLElement && event.target.closest("input, textarea, select")) return;
  if (event.key === "Escape") {
    if (spotModalElement.classList.contains("is-open")) closeSpotFrame();
    else if (focusedTown) showProvince();
    return;
  }
  // 1–9 jump to the spots of the focused town
  if (!focusedTown || !mainScene?.classList.contains("is-hidden")) return;
  const n = Number(event.key);
  if (Number.isInteger(n) && n >= 1 && focusedTown.spots[n - 1]) goToSpot(focusedTown.spots[n - 1].id);
});

// ---------------------------------------------------------------------
// Picking towns with the mouse
// ---------------------------------------------------------------------
const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();
let pointerDown = null;

function townAt(event) {
  pointer.x = (event.clientX / window.innerWidth) * 2 - 1;
  pointer.y = -(event.clientY / window.innerHeight) * 2 + 1;
  raycaster.setFromCamera(pointer, camera);
  const hit = raycaster.intersectObjects(pickables, false)[0];
  return hit ? townByMuniId[hit.object.userData.townId] : null;
}

renderer.domElement.addEventListener("pointermove", (e) => {
  if (!mapReady || focusedTown || e.buttons) return;
  setHoveredTown(townAt(e));
});
renderer.domElement.addEventListener("pointerdown", (e) => (pointerDown = { x: e.clientX, y: e.clientY }));
renderer.domElement.addEventListener("pointerup", (e) => {
  if (!mapReady || !pointerDown) return;
  const dragged = Math.hypot(e.clientX - pointerDown.x, e.clientY - pointerDown.y) > 6;
  pointerDown = null;
  if (dragged) return;
  const town = townAt(e);
  if (town && town !== focusedTown) focusTown(town.muni.id);
});

// ---------------------------------------------------------------------
// Load the province map
// ---------------------------------------------------------------------
async function loadProvince() {
  // the original island model only supplies props (palms, huts, boats...);
  // if it fails the map still works with simple shapes
  const assetsLoading = loadAssets("/SurigaoDelNorteModel.glb", (f) => {
    if (loadingReady) return;
    loadingProgress = Math.max(loadingProgress, Math.min(95, Math.round(f * 95)));
    setLoadingProgress(loadingProgress);
  }).catch((err) => console.warn("Island props unavailable, using simple shapes:", err));

  const res = await fetch("/data/province-map.json");
  if (!res.ok) throw new Error(`province-map.json: HTTP ${res.status}`);
  const data = await res.json();
  const byPsgc = Object.fromEntries(data.municipalities.map((m) => [m.psgc, m]));
  const counters = {};

  for (const muni of MUNICIPALITIES) {
    const shape = byPsgc[muni.psgc];
    if (!shape) {
      console.warn(`No boundary for ${muni.name} (${muni.psgc})`);
      continue;
    }
    counters[muni.area] = (counters[muni.area] || 0) + 1;
    const town = buildTown(shape, muni, counters[muni.area] - 1);
    towns.push(town);
    townByMuniId[muni.id] = town;
  }
  townsWithSpots = towns.filter((t) => t.spots.length);
  buildTerrain();

  // overview camera that fits the whole province
  const box = new THREE.Box3();
  towns.forEach((t) => box.union(t.box));
  const center = box.getCenter(new THREE.Vector3());
  const size = Math.max(box.max.x - box.min.x, box.max.z - box.min.z);
  const aspectFit = Math.max(1, 1.25 / camera.aspect);
  provinceView = {
    target: new THREE.Vector3(center.x, 0, center.z + size * 0.04),
    position: new THREE.Vector3(center.x, size * 0.72 * aspectFit, center.z + size * 0.62 * aspectFit),
  };
  camera.position.copy(provinceView.position).multiplyScalar(1.6);
  controls.target.copy(provinceView.target);
  controls.update();

  await assetsLoading;
  if (assets.ready) {
    towns.forEach(decorateTown);
    addSky(box);
  }

  mapReady = true;
  markerTourButton.disabled = false;
  if (pendingShowcaseZoom) {
    pendingShowcaseZoom = false;
    showProvince();
  }
}

loadProvince()
  .catch((err) => console.error("Failed to load province map:", err))
  .finally(setLoadingReady);

// ---------------------------------------------------------------------
// Animation loop
// ---------------------------------------------------------------------
function animate() {
  requestAnimationFrame(animate);

  if (movingCamera) {
    camera.position.lerp(cameraTargetPosition, 0.07);
    controls.target.lerp(cameraTargetLookAt, 0.07);
    if (camera.position.distanceTo(cameraTargetPosition) < 0.05 && controls.target.distanceTo(cameraTargetLookAt) < 0.05) {
      camera.position.copy(cameraTargetPosition);
      controls.target.copy(cameraTargetLookAt);
      movingCamera = false;
    }
  }

  const now = performance.now() / 1000;
  if (focusedTown) for (const o of focusedTown.spotObjects) for (const tick of o.ticks) tick(now);
  for (const ring of pulseRings) {
    if (!ring.parent?.visible) continue;
    const f = (now * 0.6 + ring.userData.phase) % 1;
    ring.scale.setScalar(0.6 + f * 1.1);
    ring.material.opacity = 0.85 * (1 - f);
  }
  if (cloudBounds) {
    for (const c of clouds) {
      c.visible = !focusedTown;
      c.position.x += c.userData.speed * 0.016;
      if (c.position.x > cloudBounds.max) c.position.x = cloudBounds.min;
    }
  }

  for (const t of towns) {
    const goal = -0.25 + (t.targetLift || 0);
    t.group.position.y += (goal - t.group.position.y) * 0.12;
  }

  controls.update();
  water.material.uniforms.time.value += 0.003;
  renderer.render(scene, camera);
  labelRenderer.render(scene, camera);
  if (++frame % 8 === 0) declutterLabels();
}

// Hide town labels that overlap a more important one (towns with spots win,
// then bigger towns), so small neighbouring towns don't pile up.
let frame = 0;
function declutterLabels() {
  if (focusedTown || !towns.length) return;
  const shown = [];
  const ordered = [...towns].sort((a, b) => b.spots.length - a.spots.length || b.areaKm2 - a.areaKm2);
  for (const t of ordered) {
    const el = t.labelEl;
    el.style.visibility = "";
    const r = el.getBoundingClientRect();
    const hit = shown.some((o) => r.left < o.right + 2 && r.right > o.left - 2 && r.top < o.bottom + 2 && r.bottom > o.top - 2);
    if (hit && t !== hoveredTown) el.style.visibility = "hidden";
    else shown.push(r);
  }
}
animate();

window.addEventListener("resize", () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  labelRenderer.setSize(window.innerWidth, window.innerHeight);
  if (activeSpotId) positionSpotFrame();
});
