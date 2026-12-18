import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";

// Re-uses the hand-made props from the original island model
// (public/SurigaoDelNorteModel.glb) so the province map keeps its look:
// palms, huts, boats, the hanging bridge, the rock arch, the waterfall,
// clouds and the rainbow.
//
// Each prop is "baked": its meshes are copied with their transforms applied
// and re-centred so the prop stands on y = 0, centred on x/z.

const templates = {};
export const assets = { ready: false };

function meshesOf(obj) {
  const list = [];
  obj?.traverse((o) => o.isMesh && list.push(o));
  return list;
}

const vertexCount = (m) => m.geometry.attributes.position.count;
const materialName = (m) => [].concat(m.material)[0]?.name ?? "";
const boxOf = (m) => new THREE.Box3().setFromObject(m);

function bake(meshes) {
  if (!meshes.length) return null;
  const box = new THREE.Box3();
  const parts = meshes.map((m) => {
    const geometry = m.geometry.clone().applyMatrix4(m.matrixWorld);
    geometry.computeBoundingBox();
    box.union(geometry.boundingBox);
    return { geometry, material: m.material };
  });
  const center = box.getCenter(new THREE.Vector3());
  parts.forEach((p) => {
    p.geometry.translate(-center.x, -box.min.y, -center.z);
    p.geometry.computeBoundingSphere();
  });
  return { parts, size: box.getSize(new THREE.Vector3()) };
}

function pickPalm(palmMeshes, barkVertices) {
  // the palm group holds bark+leaf mesh pairs; take the most symmetric bark
  // of the requested model and the leaf crown sitting on top of it
  const barks = palmMeshes.filter((m) => materialName(m) === "bark" && vertexCount(m) === barkVertices);
  if (!barks.length) return null;
  const bark = barks
    .map((m) => ({ m, s: boxOf(m).getSize(new THREE.Vector3()) }))
    .sort((a, b) => Math.abs(a.s.x - a.s.z) - Math.abs(b.s.x - b.s.z))[0].m;
  const c = boxOf(bark).getCenter(new THREE.Vector3());
  const leaf = palmMeshes
    .filter((m) => materialName(m) === "leaf" && vertexCount(m) > 100)
    .sort((a, b) => boxOf(a).getCenter(new THREE.Vector3()).distanceTo(c) - boxOf(b).getCenter(new THREE.Vector3()).distanceTo(c))[0];
  return bake(leaf ? [bark, leaf] : [bark]);
}

export async function loadAssets(url, onProgress) {
  const gltf = await new GLTFLoader().loadAsync(url, (e) => e.total && onProgress?.(e.loaded / e.total));
  const root = gltf.scene;
  root.updateMatrixWorld(true);
  const get = (name) => root.getObjectByName(name);

  const palmMeshes = meshesOf(get("palm_tree"));
  const add = (key, baked) => baked && (templates[key] = baked);

  add("palm", pickPalm(palmMeshes, 666));
  add("bigPalm", pickPalm(palmMeshes, 2886));
  add("hut", bake(meshesOf(get("huts"))));
  add("house", bake(meshesOf(get("defaultMaterial017"))));
  add("boats", bake(meshesOf(get("Sketchfab_model012"))));
  add("bridge", bake(meshesOf(get("Sketchfab_model006"))));
  add("arch", bake(meshesOf(get("Sketchfab_model005"))));
  add("rock", bake(meshesOf(get("Sketchfab_model010"))));
  add("plateaus", bake(meshesOf(get("Sketchfab_model009"))));
  add("rockIslet", bake(meshesOf(get("Sketchfab_model002"))));
  add("boulders", bake(meshesOf(get("Sketchfab_model008"))));
  add("road", bake(meshesOf(get("Sketchfab_model011"))));
  add("ferns", bake(meshesOf(get("Sketchfab_model014"))));
  add("stones", bake(meshesOf(get("Sketchfab_model015"))));
  add("flowerRocks", bake(meshesOf(get("Sketchfab_model"))));
  // pieces of the main island model, found by mesh name
  const island = meshesOf(get("Sketchfab_model001"));
  const named = (...prefixes) => island.filter((m) => prefixes.some((p) => m.name.startsWith(p)));
  add("mountain", bake(named("Montanha", "mountain")));
  add("barco", bake(named("Barco")));
  add("pond", bake(named("Agua")));
  add("waterfall", bake([...meshesOf(get("waterfall")), ...meshesOf(get("Plane004")), ...meshesOf(get("Plane005"))]));
  add("clouds", bake(meshesOf(get("Sketchfab_model020"))));
  add("rainbow", bake(meshesOf(get("Sketchfab_model019"))));

  // a single boat, taken out of the three-boat group
  const boatMeshes = meshesOf(get("Sketchfab_model012"));
  if (boatMeshes.length) add("boat", bake([boatMeshes.sort((a, b) => vertexCount(b) - vertexCount(a))[0]]));

  assets.ready = true;
  return templates;
}

export const hasAsset = (key) => Boolean(templates[key]);

/** Footprint (largest of width / depth) of a prop at scale 1. */
export function footprint(key) {
  const t = templates[key];
  return t ? Math.max(t.size.x, t.size.z) : 1;
}

/** A copy of a prop whose footprint is `size` scene units. Geometry is shared. */
export function asset(key, size, { flatten = 1 } = {}) {
  const t = templates[key];
  if (!t) return null;
  const group = new THREE.Group();
  t.parts.forEach((p) => group.add(new THREE.Mesh(p.geometry, p.material)));
  const k = size / Math.max(t.size.x, t.size.z);
  group.scale.set(k, k * flatten, k);
  group.userData.height = t.size.y * k * flatten;
  return group;
}

/** Many copies of a prop in a few draw calls. `matrices` already include scale. */
export function instanced(key, matrices) {
  const t = templates[key];
  if (!t || !matrices.length) return null;
  const group = new THREE.Group();
  t.parts.forEach((p) => {
    const mesh = new THREE.InstancedMesh(p.geometry, p.material, matrices.length);
    matrices.forEach((m, i) => mesh.setMatrixAt(i, m));
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
    mesh.raycast = () => {};
    group.add(mesh);
  });
  return group;
}
