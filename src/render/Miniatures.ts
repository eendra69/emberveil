import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

/**
 * Sculpted hero miniatures loaded from public/models/hero_<id>.glb (generated
 * from the hero portraits, decimated and meshopt-compressed). A hero listed
 * here stands on the board as a miniature; every other hero keeps its standee.
 * A key ending in _form is a shapeshifter's alternate form, shown while shifted.
 * Each figure's origin is at its feet, facing +Z, scaled to MINI_HEIGHT.
 */
const MODELS = new Set(['hadrik', 'ysolde', 'grimma', 'saelith', 'aldric', 'oriel', 'oriel_form', 'torvald', 'kaelen', 'nyx', 'sera']);
/** Keys that reuse another key's model file. */
const SAME_AS: Record<string, string> = { oriel: 'oriel_form' };
const file = (key: string) => SAME_AS[key] ?? key;
const MINI_HEIGHT = 0.9;

const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
const cache = new Map<string, Promise<THREE.Object3D>>();

function footCentroid(root: THREE.Object3D, belowY: number): THREE.Vector3 | null {
  root.updateMatrixWorld(true);
  const sum = new THREE.Vector3();
  const v = new THREE.Vector3();
  let n = 0;
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    const pos = m.geometry.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld);
      if (v.y < belowY) {
        sum.add(v);
        n++;
      }
    }
  });
  return n ? sum.divideScalar(n) : null;
}

/** Load and normalise a model: feet at y=0, centred, scaled by fit(size). */
function loadModel(name: string, fit: (size: THREE.Vector3) => number): Promise<THREE.Object3D> {
  let p = cache.get(name);
  if (!p) {
    p = loader.loadAsync(`${import.meta.env.BASE_URL}models/${name}.glb`).then((gltf) => {
      const root = gltf.scene;
      const box = new THREE.Box3().setFromObject(root);
      const size = box.getSize(new THREE.Vector3());
      const s = fit(size);
      // Centre between the bounding box and the feet (lowest 12% of vertices),
      // so action poses stand on the base instead of hanging off its rim.
      const feet = footCentroid(root, box.min.y + size.y * 0.12);
      root.scale.setScalar(s);
      const cx = feet ? (box.min.x + box.max.x) / 4 + feet.x / 2 : (box.min.x + box.max.x) / 2;
      const cz = feet ? (box.min.z + box.max.z) / 4 + feet.z / 2 : (box.min.z + box.max.z) / 2;
      root.position.set(-cx * s, -box.min.y * s, -cz * s);
      root.traverse((o) => {
        const m = o as THREE.Mesh;
        if (!m.isMesh) return;
        m.castShadow = true;
        m.receiveShadow = true;
        const mat = m.material as THREE.MeshStandardMaterial;
        if (mat.map) mat.map.anisotropy = 8;
      });
      const holder = new THREE.Group();
      holder.add(root);
      return holder;
    });
    cache.set(name, p);
  }
  return p;
}

const load = (hero: string) => loadModel(`hero_${file(hero)}`, (size) => MINI_HEIGHT / size.y);

export const hasMiniature = (hero: string) => MODELS.has(hero);

/** Start fetching every miniature so figures appear without a pop-in. */
export function preloadMiniatures() {
  for (const h of MODELS) load(h).catch(() => {}); // reported by buildMiniature
}

/**
 * Returns a group at once; the model is cloned into it when loaded. If the
 * model cannot load, the hero is dropped from MODELS and onFail runs so the
 * caller can fall back to the portrait standee.
 */
export function buildMiniature(hero: string, onFail: () => void, onReady?: (g: THREE.Group) => void): THREE.Group {
  const g = new THREE.Group();
  load(hero).then(
    (model) => {
      g.add(model.clone());
      onReady?.(g);
    },
    (err) => {
      console.warn(`miniature ${hero} failed to load`, err);
      if (MODELS.delete(hero)) onFail();
    },
  );
  return g;
}

// ------------------------------------------------------------------ lair monsters
/** Lair bosses with a model at public/models/mon_<id>.glb, and their largest dimension in board units. */
const MONSTER_MODELS: Record<string, number> = { mirefang: 1.2, khaz: 1.2, gnarlbark: 1.35, vaelthrax: 1.9 };

export const hasMonsterMiniature = (id: string) => id in MONSTER_MODELS;

/** A model scaled so its largest dimension is `size`; on failure the id is dropped from `table` and onFail runs. */
function buildSized(name: string, table: Record<string, number>, id: string, onFail: () => void, onReady?: (g: THREE.Group) => void): THREE.Group {
  const g = new THREE.Group();
  const size = table[id];
  loadModel(name, (s) => size / Math.max(s.x, s.y, s.z)).then(
    (model) => {
      g.add(model.clone());
      onReady?.(g);
    },
    (err) => {
      console.warn(`model ${name} failed to load`, err);
      delete table[id];
      onFail();
    },
  );
  return g;
}

/** Like buildMiniature, for a lair monster; onFail lets the caller restore the chip. */
export const buildMonsterMiniature = (id: string, onFail: () => void, onReady?: (g: THREE.Group) => void) => buildSized(`mon_${id}`, MONSTER_MODELS, id, onFail, onReady);

// ------------------------------------------------------------------ cities
/** City dioramas at public/models/city_<id>.glb, and their largest dimension in board units. */
const CITY_MODELS: Record<string, number> = { highmere: 2.0, saltreach: 2.1, cinderhold: 1.75 };

export const hasCityModel = (id: string) => id in CITY_MODELS;

/** A city diorama; onFail lets the caller restore the simple castle. */
export const buildCityModel = (id: string, onFail: () => void) => buildSized(`city_${id}`, CITY_MODELS, id, onFail);
