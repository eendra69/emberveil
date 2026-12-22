import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { MOVE_DIE } from '../game/content';
import { drawIcon } from './icons';

export type DieKind = 'move' | 'red' | 'black';
// material order for BoxGeometry faces: +x, -x, +y, -y, +z, -z
const FACE_VALUES = [1, 6, 2, 5, 3, 4];
const FACE_EULER: [number, number, number][] = [
  [0, 0, Math.PI / 2], // +x up
  [0, 0, -Math.PI / 2], // -x up
  [0, 0, 0], // +y up
  [Math.PI, 0, 0], // -y up
  [-Math.PI / 2, 0, 0], // +z up
  [Math.PI / 2, 0, 0], // -z up
];

interface Throw {
  mesh: THREE.Mesh;
  from: THREE.Vector3;
  to: THREE.Vector3;
  q0: THREE.Quaternion;
  q1: THREE.Quaternion;
  spin: THREE.Vector3;
  t: number;
  dur: number;
  resolve: () => void;
}

function faceTexture(kind: DieKind, value: number): THREE.Texture {
  const cv = document.createElement('canvas');
  cv.width = cv.height = 256;
  const c = cv.getContext('2d')!;
  const bg = kind === 'red' ? '#a3181a' : kind === 'black' ? '#1b1716' : '#efe1bd';
  const fg = kind === 'move' ? '#2a1a10' : '#f7ead0';
  const g = c.createRadialGradient(128, 110, 20, 128, 128, 180);
  g.addColorStop(0, kind === 'red' ? '#c8302a' : kind === 'black' ? '#36302c' : '#fff6dc');
  g.addColorStop(1, bg);
  c.fillStyle = g;
  c.fillRect(0, 0, 256, 256);
  c.fillStyle = fg;
  if (kind === 'move') {
    const [mv, en] = MOVE_DIE[value];
    c.font = 'bold 132px Georgia';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText(String(mv), 128, 108);
    for (let i = 0; i < en; i++) {
      c.save();
      c.translate(128 - (en - 1) * 30 + i * 60 - 22, 178);
      c.scale(0.45, 0.45);
      drawIcon(c, 'energy', '#2f7fd8');
      c.restore();
    }
  } else if (value === 6) {
    c.save();
    c.translate(28, 28);
    c.scale(2, 2);
    drawIcon(c, 'star', kind === 'red' ? '#ffd76a' : '#e8c46a');
    c.restore();
  } else {
    const pip = (x: number, y: number) => {
      c.beginPath();
      c.arc(x, y, 22, 0, Math.PI * 2);
      c.fill();
    };
    const L = 66, M = 128, R = 190;
    const layouts: Record<number, [number, number][]> = {
      1: [[M, M]], 2: [[L, L], [R, R]], 3: [[L, L], [M, M], [R, R]], 4: [[L, L], [R, L], [L, R], [R, R]],
      5: [[L, L], [R, L], [M, M], [L, R], [R, R]],
    };
    layouts[value].forEach(([x, y]) => pip(x, y));
  }
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

export class DiceLayer {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(28, 1, 0.1, 100);
  private dice: THREE.Mesh[] = [];
  private throws: Throw[] = [];
  private mats = new Map<DieKind, THREE.Material[]>();
  private geo = new RoundedBoxGeometry(1, 1, 1, 4, 0.14);
  private shadowPlane: THREE.Mesh;
  private fade = 0;
  private fadeTarget = 0;

  readonly renderer: THREE.WebGLRenderer;

  constructor(private readonly canvas: HTMLCanvasElement) {
    const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true });
    renderer.setClearColor(0x000000, 0);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer = renderer;
    this.camera.position.set(0, 14, 7);
    this.camera.lookAt(0, 0, 0);
    const pmrem = new THREE.PMREMGenerator(renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = 0.6;
    this.scene.add(new THREE.AmbientLight('#ffe8c8', 0.6));
    const key = new THREE.DirectionalLight('#fff0d6', 2.2);
    key.position.set(-3, 10, 4);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.camera.left = -8;
    key.shadow.camera.right = 8;
    key.shadow.camera.top = 8;
    key.shadow.camera.bottom = -8;
    this.scene.add(key);
    this.shadowPlane = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), new THREE.ShadowMaterial({ opacity: 0.45 }));
    this.shadowPlane.rotation.x = -Math.PI / 2;
    this.shadowPlane.receiveShadow = true;
    this.scene.add(this.shadowPlane);
    for (const kind of ['move', 'red', 'black'] as DieKind[]) {
      const order = kind === 'move' ? [0, 5, 1, 4, 2, 3] : FACE_VALUES; // move faces are die indices
      this.mats.set(kind, order.map((v) => new THREE.MeshStandardMaterial({
        map: faceTexture(kind, kind === 'move' ? v : v), roughness: kind === 'move' ? 0.45 : 0.25, metalness: 0.0,
      })));
    }
  }

  get visible() {
    return this.dice.length > 0;
  }

  /** Throw dice; each settles showing `value` (1-6, or move-die face index 0-5). */
  roll(dice: { kind: DieKind; value: number }[], region: 'low' | 'center' = 'center', speed = 1): Promise<void> {
    this.clearNow();
    this.fadeTarget = 1;
    const promises: Promise<void>[] = [];
    const n = dice.length;
    const aspect = this.camera.aspect;
    dice.forEach((d, i) => {
      const mesh = new THREE.Mesh(this.geo, this.mats.get(d.kind)!);
      mesh.castShadow = true;
      mesh.scale.setScalar(d.kind === 'move' ? 0.8 : 0.72);
      this.scene.add(mesh);
      this.dice.push(mesh);
      const order = d.kind === 'move' ? [0, 5, 1, 4, 2, 3] : FACE_VALUES;
      const faceIdx = order.indexOf(d.value);
      const e = FACE_EULER[faceIdx];
      const q1 = new THREE.Quaternion().setFromEuler(new THREE.Euler(e[0], e[1], e[2]));
      const yaw = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), (Math.random() - 0.5) * 0.7);
      q1.premultiply(yaw);
      // on portrait screens the combat dice land on the arena floor between the fighters, clear of the plates below
      const portrait = aspect < 0.9;
      const spread = portrait ? 1.5 : 1.25;
      const halfW = 15.6 * Math.tan((this.camera.fov * Math.PI) / 360) * aspect;
      const x = region === 'low' ? Math.min(halfW * 0.5, 3.6) : (i - (n - 1) / 2) * spread;
      const z = region === 'low' ? 0.1 : portrait ? -2.45 : 1.1;
      const side = d.kind === 'black' ? 1 : -1;
      const from = new THREE.Vector3(x + side * 6, 4, z + 5);
      mesh.position.copy(from);
      const q0 = new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.random() * 6, Math.random() * 6, Math.random() * 6));
      mesh.quaternion.copy(q0);
      const dur = (1.15 + i * 0.12) / speed;
      promises.push(new Promise((res) => {
        const resolve = safeResolve(res, dur);
        this.throws.push({
          mesh, from, to: new THREE.Vector3(x, 0.62, z), q0, q1,
          spin: new THREE.Vector3(Math.random() * 14 + 8, Math.random() * 10, Math.random() * 14 + 8), t: 0, dur, resolve,
        });
      }));
    });
    return Promise.all(promises).then(() => undefined);
  }

  /** Re-roll a single die in place (boots / reroll effects). */
  reroll(index: number, kind: DieKind, value: number): Promise<void> {
    const mesh = this.dice[index];
    if (!mesh) return this.roll([{ kind, value }]);
    const order = kind === 'move' ? [0, 5, 1, 4, 2, 3] : FACE_VALUES;
    const e = FACE_EULER[order.indexOf(value)];
    const q1 = new THREE.Quaternion().setFromEuler(new THREE.Euler(e[0], e[1], e[2]));
    return new Promise((res) => {
      const resolve = safeResolve(res, 0.8);
      this.throws.push({ mesh, from: mesh.position.clone().add(new THREE.Vector3(0, 2.5, 0)), to: mesh.position.clone(), q0: mesh.quaternion.clone(), q1,
        spin: new THREE.Vector3(12, 4, 9), t: 0, dur: 0.8, resolve });
    });
  }

  clear() {
    this.fadeTarget = 0;
  }

  private clearNow() {
    for (const d of this.dice) this.scene.remove(d);
    this.dice = [];
    for (const t of this.throws) t.resolve();
    this.throws = [];
  }

  resize() {
    const w = this.canvas.clientWidth;
    const h = this.canvas.clientHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (!w || !h) return;
    // the camera must follow the canvas shape even when the backing store already has the right size
    if (this.canvas.width === Math.floor(w * dpr) && this.canvas.height === Math.floor(h * dpr) && Math.abs(this.camera.aspect - w / h) < 1e-3) return;
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.fov = w / h < 0.9 ? 44 : 28;
    this.camera.updateProjectionMatrix();
  }

  update(dt: number) {
    for (const th of [...this.throws]) {
      th.t += dt / th.dur;
      const k = Math.min(1, th.t);
      // decaying bounces
      const travel = 1 - Math.pow(1 - k, 2.4);
      th.mesh.position.lerpVectors(th.from, th.to, travel);
      const bounce = Math.abs(Math.cos(k * Math.PI * 2.5)) * Math.pow(1 - k, 1.6) * 3.2;
      th.mesh.position.y = th.to.y + bounce * (1 - k * 0.2);
      // free spin, then settle
      const settle = THREE.MathUtils.smoothstep(k, 0.55, 1);
      const sp = th.spin.clone().multiplyScalar((1 - settle) * dt);
      const free = th.mesh.quaternion.clone().multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(sp.x, sp.y, sp.z)));
      th.mesh.quaternion.copy(free).slerp(th.q1, settle * settle);
      if (k >= 1) {
        th.mesh.position.copy(th.to);
        th.mesh.quaternion.copy(th.q1);
        this.throws.splice(this.throws.indexOf(th), 1);
        th.resolve();
      }
    }
    this.fade += (this.fadeTarget - this.fade) * Math.min(1, dt * (this.fadeTarget ? 6 : 13));
    if (this.fadeTarget === 0 && this.fade < 0.02 && this.dice.length && !this.throws.length) this.clearNow();
    for (const d of this.dice) {
      const s = d.userData.base ?? (d.userData.base = d.scale.x);
      d.scale.setScalar(s * (this.fadeTarget ? 0.6 + 0.4 * this.fade : this.fade));
    }
  }

  private wasEmpty = false;
  render() {
    if (!this.dice.length) {
      if (!this.wasEmpty) this.renderer.clear();
      this.wasEmpty = true;
      return;
    }
    this.wasEmpty = false;
    this.renderer.render(this.scene, this.camera);
  }
}

/** Resolve once, either when the animation finishes or after a timer, so a throttled background tab never stalls the game. */
function safeResolve(res: () => void, dur: number): () => void {
  let done = false;
  const fire = () => {
    if (!done) {
      done = true;
      res();
    }
  };
  setTimeout(fire, dur * 1000 + 600);
  return fire;
}
