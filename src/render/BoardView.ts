import * as THREE from 'three';
import { MapControls } from 'three/addons/controls/MapControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { SPACES, SPACE_IDS, MONSTERS, HEROES } from '../game/content';
import { LEVEL_COLORS } from '../game/types';
import type { Undefeated } from '../game/types';
import { drawIcon, type IconId } from './icons';
import { Particles, type BurstKind } from './Particles';
import { artUrl, hasArt, heroArtName } from './art';
import { buildCityModel, buildMiniature, buildMonsterMiniature, hasCityModel, hasMiniature, hasMonsterMiniature, preloadMiniatures } from './Miniatures';

const BOARD = 20; // world units across the painted map
const SPACE_Y = 0.02;

export type FigureInfo = { idx: number; hero: string; color: string };

function easeInOut(t: number) {
  return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
}

export class BoardView {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(38, 1, 0.1, 200);
  readonly controls: MapControls;
  private composer!: EffectComposer;
  private bloom!: UnrealBloomPass;
  private renderPass!: RenderPass;
  /** While set, this scene is drawn in place of the board (the duel stage). */
  stage: { scene: THREE.Scene; camera: THREE.PerspectiveCamera } | null = null;
  private loader = new THREE.TextureLoader();
  private spaceMeshes = new Map<string, THREE.Object3D>();
  private pickables: THREE.Mesh[] = [];
  private rings = new Map<string, THREE.Mesh>();
  private figures = new Map<number, THREE.Group>();
  private figureSpace = new Map<number, string>();
  private figureLevel = new Map<number, number>();
  private figureForm = new Map<number, boolean>();
  private figureList: FigureInfo[] = [];
  figureStyle: 'mini' | 'standee' = (localStorage.getItem('ev-figures') as 'mini' | 'standee') || 'mini';
  private discGroup = new THREE.Group();
  private undefGroup = new THREE.Group();
  private locGroup = new THREE.Group();
  private questGroup = new THREE.Group();
  private hovered: string | null = null;
  private highlighted = new Set<string>();
  private raycaster = new THREE.Raycaster();
  private pointer = new THREE.Vector2(9, 9);
  private focusTarget: THREE.Vector3 | null = null;
  /** Camera direction (target → camera) to ease back to on a view reset. */
  private focusDir: THREE.Vector3 | null = null;
  private static readonly DEFAULT_DIR = new THREE.Vector3(0, 21, 14.5).normalize();
  private focusDistance: number | null = null;
  private time = 0;
  particles!: Particles;
  private pillars: { mesh: THREE.Mesh; t: number }[] = [];
  private activeIdx = -1;
  onHover: (space: string | null, x: number, y: number) => void = () => {};
  onPick: (space: string) => void = () => {};
  private downAt = { x: 0, y: 0, t: 0 };
  private chipTextures = new Map<string, THREE.Texture>();
  private pointerClient = { x: 0, y: 0 };
  quality: 'high' | 'low' = 'high';

  constructor(private readonly canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.shadowMap.enabled = true;
    this.renderer.info.autoReset = false;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.camera.position.set(0, 21, 15);
    this.controls = new MapControls(this.camera, canvas);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.screenSpacePanning = false;
    this.controls.minDistance = 7;
    this.controls.maxDistance = 30;
    this.controls.minPolarAngle = 0.25;
    this.controls.maxPolarAngle = 1.05;
    this.controls.target.set(0, 0, 0.5);
    this.controls.addEventListener('start', () => {
      this.focusTarget = null;
      this.focusDistance = null;
      this.focusDir = null;
    });
    canvas.addEventListener('pointermove', (e) => this.onPointerMove(e));
    canvas.addEventListener('pointerdown', (e) => {
      this.downAt = { x: e.clientX, y: e.clientY, t: performance.now() };
    });
    canvas.addEventListener('pointerup', (e) => this.onPointerUp(e));
    canvas.addEventListener('pointerleave', () => {
      this.pointer.set(9, 9);
      this.setHover(null);
    });
  }

  async load(onProgress: (f: number) => void) {
    const tex = async (url: string, srgb = true) => {
      const t = await this.loader.loadAsync(url);
      if (srgb) t.colorSpace = THREE.SRGBColorSpace;
      t.anisotropy = this.renderer.capabilities.getMaxAnisotropy();
      return t;
    };
    const [board, table] = await Promise.all([tex('art/board.jpg'), tex('art/table.jpg')]);
    onProgress(0.5);
    this.buildScene(board, table);
    onProgress(0.8);
    preloadMiniatures();
    const names = [...new Set(Object.keys(HEROES).flatMap((h) => [0, 1, 2, 3].map((l) => heroArtName(h, l))))];
    const portraits = await Promise.all(names.map((n) => tex(artUrl(n))));
    names.forEach((n, i) => this.portraitTex.set(n, portraits[i]));
    onProgress(1);
  }
  private portraitTex = new Map<string, THREE.Texture>();

  private buildScene(boardTex: THREE.Texture, tableTex: THREE.Texture) {
    const s = this.scene;
    s.background = new THREE.Color('#0d0a08');
    s.fog = new THREE.Fog('#0d0a08', 34, 70);
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    s.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    s.environmentIntensity = 0.35;

    // Lights: warm key "lamp over the table", cool fill, rim.
    s.add(new THREE.HemisphereLight('#ffe9c7', '#1b1410', 0.55));
    const key = new THREE.DirectionalLight('#ffd9a0', 2.4);
    key.position.set(-8, 18, 9);
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    key.shadow.camera.left = -14;
    key.shadow.camera.right = 14;
    key.shadow.camera.top = 14;
    key.shadow.camera.bottom = -14;
    key.shadow.camera.far = 50;
    key.shadow.bias = -0.0004;
    key.shadow.normalBias = 0.02;
    s.add(key);
    const fill = new THREE.DirectionalLight('#7fa6ff', 0.45);
    fill.position.set(10, 8, -12);
    s.add(fill);
    const lamp = new THREE.SpotLight('#ffcf8a', 60, 60, 0.75, 0.6, 1.6);
    lamp.position.set(0, 22, 4);
    lamp.target.position.set(0, 0, 0);
    s.add(lamp, lamp.target);

    // Table
    tableTex.wrapS = tableTex.wrapT = THREE.RepeatWrapping;
    tableTex.repeat.set(5, 5);
    const table = new THREE.Mesh(
      new THREE.PlaneGeometry(120, 120),
      new THREE.MeshStandardMaterial({ map: tableTex, roughness: 0.55, metalness: 0.0, color: '#a48a74' }),
    );
    table.rotation.x = -Math.PI / 2;
    table.position.y = -0.42;
    table.receiveShadow = true;
    s.add(table);

    // Board slab: painted top, bound edges
    const edgeMat = new THREE.MeshStandardMaterial({ color: '#2b1b12', roughness: 0.7 });
    const topMat = new THREE.MeshStandardMaterial({ map: boardTex, roughness: 0.82, metalness: 0 });
    const slab = new THREE.Mesh(new THREE.BoxGeometry(BOARD + 1.2, 0.4, BOARD + 1.2), [edgeMat, edgeMat, edgeMat, edgeMat, edgeMat, edgeMat]);
    slab.position.y = -0.2;
    slab.receiveShadow = true;
    slab.castShadow = true;
    s.add(slab);
    const top = new THREE.Mesh(new THREE.PlaneGeometry(BOARD, BOARD), topMat);
    top.rotation.x = -Math.PI / 2;
    top.position.y = 0.002;
    top.receiveShadow = true;
    s.add(top);
    // gilded frame
    const gold = new THREE.MeshStandardMaterial({ color: '#c9973f', metalness: 0.85, roughness: 0.32 });
    const fw = 0.22;
    const len = BOARD + 0.44;
    for (const [x, z, w, d] of [
      [0, -BOARD / 2 - fw / 2, len, fw], [0, BOARD / 2 + fw / 2, len, fw],
      [-BOARD / 2 - fw / 2, 0, fw, len], [BOARD / 2 + fw / 2, 0, fw, len],
    ] as const) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(w, 0.1, d), gold);
      bar.position.set(x, 0.04, z);
      bar.castShadow = true;
      s.add(bar);
    }
    // corner studs
    for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      const stud = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.38, 0.16, 24), gold);
      stud.position.set((x * (BOARD + 0.44)) / 2, 0.06, (z * (BOARD + 0.44)) / 2);
      s.add(stud);
      const gem = new THREE.Mesh(new THREE.SphereGeometry(0.16, 20, 12), new THREE.MeshStandardMaterial({ color: '#b3261e', emissive: '#5a0d08', roughness: 0.15, metalness: 0.2 }));
      gem.position.copy(stud.position).add(new THREE.Vector3(0, 0.1, 0));
      s.add(gem);
    }

    this.buildRoads();
    this.buildSpaces();
    s.add(this.discGroup, this.undefGroup, this.locGroup, this.questGroup);
    this.particles = new Particles(s);
    this.particles.ambient(this.quality === 'high' ? 1 : 0.4);

    this.composer = new EffectComposer(this.renderer, new THREE.WebGLRenderTarget(512, 512, { type: THREE.HalfFloatType, samples: 4 }));
    this.renderPass = new RenderPass(s, this.camera);
    this.composer.addPass(this.renderPass);
    this.bloom = new UnrealBloomPass(new THREE.Vector2(512, 512), 0.32, 0.55, 0.9);
    this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());
  }

  private buildRoads() {
    const dots: THREE.Vector3[] = [];
    const seen = new Set<string>();
    for (const id of SPACE_IDS) {
      const a = SPACES[id];
      for (const nb of a.links) {
        const key = [id, nb].sort().join('|');
        if (seen.has(key)) continue;
        seen.add(key);
        const b = SPACES[nb];
        const dx = b.x - a.x;
        const dz = b.z - a.z;
        const len = Math.hypot(dx, dz);
        const ra = a.city ? 0.75 : 0.55;
        const rb = b.city ? 0.75 : 0.55;
        const usable = len - ra - rb;
        const n = Math.max(1, Math.round(usable / 0.32));
        // slight curve for a hand-drawn feel
        const nx = -dz / len;
        const nz = dx / len;
        const bend = ((id.charCodeAt(0) + nb.charCodeAt(1)) % 5 - 2) * 0.08;
        for (let i = 0; i <= n; i++) {
          const t = (ra + (usable * i) / n) / len;
          const curve = Math.sin(t * Math.PI) * bend * len;
          dots.push(new THREE.Vector3(a.x + dx * t + nx * curve, 0.012, a.z + dz * t + nz * curve));
        }
      }
    }
    const geo = new THREE.CylinderGeometry(0.065, 0.075, 0.03, 10);
    const mat = new THREE.MeshStandardMaterial({ color: '#f1dfb4', roughness: 0.6 });
    const inst = new THREE.InstancedMesh(geo, mat, dots.length);
    const m = new THREE.Matrix4();
    dots.forEach((p, i) => {
      m.makeTranslation(p.x, p.y, p.z);
      inst.setMatrixAt(i, m);
    });
    inst.receiveShadow = true;
    this.scene.add(inst);
    // dark under-dots for contrast
    const shadow = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.1, 0.1, 0.01, 10), new THREE.MeshBasicMaterial({ color: '#000', transparent: true, opacity: 0.35 }), dots.length);
    dots.forEach((p, i) => {
      m.makeTranslation(p.x, 0.006, p.z);
      shadow.setMatrixAt(i, m);
    });
    this.scene.add(shadow);
  }

  private medAtlas: { cv: HTMLCanvasElement; tex: THREE.CanvasTexture; cells: Map<string, number> } | null = null;

  /** Draws a medallion face into a shared 2048px atlas and returns its cell index (8x8 grid of 256px cells). */
  private medallionCell(level: number, res: string | undefined, city: boolean): number {
    if (!this.medAtlas) {
      const cv = document.createElement('canvas');
      cv.width = cv.height = 2048;
      const tex = new THREE.CanvasTexture(cv);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = 8;
      this.medAtlas = { cv, tex, cells: new Map() };
    }
    const key = `med|${level}|${res}|${city}`;
    const hit = this.medAtlas.cells.get(key);
    if (hit !== undefined) return hit;
    const cell = this.medAtlas.cells.size;
    this.medAtlas.cells.set(key, cell);
    const c = this.medAtlas.cv.getContext('2d')!;
    c.save();
    c.translate((cell % 8) * 256, Math.floor(cell / 8) * 256);
    c.beginPath();
    c.rect(0, 0, 256, 256);
    c.clip();
    const col = LEVEL_COLORS[level];
    const g = c.createRadialGradient(128, 110, 10, 128, 128, 128);
    g.addColorStop(0, '#3a2f26');
    g.addColorStop(0.8, '#1b1511');
    g.addColorStop(1, '#0f0c0a');
    c.fillStyle = g;
    c.fillRect(0, 0, 256, 256);
    c.strokeStyle = col;
    c.lineWidth = 14;
    c.beginPath();
    c.arc(128, 128, 114, 0, Math.PI * 2);
    c.stroke();
    c.strokeStyle = '#d9b46a';
    c.lineWidth = 3;
    c.beginPath();
    c.arc(128, 128, 102, 0, Math.PI * 2);
    c.stroke();
    c.save();
    c.translate(48, 48);
    c.scale(1.6, 1.6);
    drawIcon(c, (city ? 'castle' : res ?? 'star') as IconId, city ? '#f3e2b0' : '#f3e2b0', '#d23b2a');
    c.restore();
    c.restore();
    this.medAtlas.tex.needsUpdate = true;
    return cell;
  }

  private static remapUv(geo: THREE.BufferGeometry, u0: number, v0: number, du: number, dv: number) {
    const uv = geo.attributes.uv as THREE.BufferAttribute;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, u0 + uv.getX(i) * du, v0 + uv.getY(i) * dv);
    uv.needsUpdate = true;
  }

  /** Draws a name ribbon at (ox, oy) of a shared label atlas; returns its pixel width. */
  private static labelWidth(c: CanvasRenderingContext2D, text: string, city: boolean) {
    c.font = `${city ? 700 : 600} ${city ? 44 : 36}px Georgia, 'Times New Roman', serif`;
    return Math.ceil(c.measureText(text).width) + 56;
  }

  private static drawLabel(ctx: CanvasRenderingContext2D, text: string, city: boolean, ox: number, oy: number, w: number) {
    const c = ctx;
    c.save();
    c.translate(ox, oy);
    c.font = `${city ? 700 : 600} ${city ? 44 : 36}px Georgia, 'Times New Roman', serif`;
    // ribbon
    c.fillStyle = city ? 'rgba(60,24,14,0.9)' : 'rgba(28,20,14,0.78)';
    c.beginPath();
    c.moveTo(10, 8);
    c.lineTo(w - 10, 8);
    c.lineTo(w - 2, 32);
    c.lineTo(w - 10, 56);
    c.lineTo(10, 56);
    c.lineTo(2, 32);
    c.closePath();
    c.fill();
    c.strokeStyle = city ? '#e2b65a' : 'rgba(226,182,90,0.55)';
    c.lineWidth = 2.5;
    c.stroke();
    c.fillStyle = city ? '#ffe7ad' : '#f0e2c2';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText(text, w / 2, 34);
    c.restore();
  }

  private buildSpaces() {
    const stone = new THREE.MeshStandardMaterial({ color: '#3b332c', roughness: 0.8, metalness: 0.05 });
    const gilt = new THREE.MeshStandardMaterial({ color: '#c6963e', metalness: 0.85, roughness: 0.3 });
    const sizes = [0.46, 0.62];
    const counts = [0, 0];
    for (const id of SPACE_IDS) counts[SPACES[id].city ? 1 : 0]++;
    // instanced stone bases + gilt rims: 4 draw calls for every medallion on the board
    const bases = sizes.map((r, i) => {
      const m = new THREE.InstancedMesh(new THREE.CylinderGeometry(r, r + 0.05, 0.12, 40), stone, counts[i]);
      m.castShadow = true;
      m.receiveShadow = true;
      this.scene.add(m);
      return m;
    });
    const rims = sizes.map((r, i) => {
      const geo = new THREE.TorusGeometry(r, 0.035, 8, 48);
      geo.rotateX(Math.PI / 2);
      const m = new THREE.InstancedMesh(geo, gilt, counts[i]);
      this.scene.add(m);
      return m;
    });
    const fill = [0, 0];
    const mtx = new THREE.Matrix4();
    // shared label atlas, packed in rows
    const lcv = document.createElement('canvas');
    lcv.width = 2048;
    lcv.height = 1024;
    const lc = lcv.getContext('2d')!;
    let lx = 0;
    let ly = 0;
    const labelGeos: THREE.BufferGeometry[] = [];
    const placed: { id: string; x: number; y: number; w: number }[] = [];
    for (const id of SPACE_IDS) {
      const sp = SPACES[id];
      const w = BoardView.labelWidth(lc, sp.name, !!sp.city);
      if (lx + w > 2048) {
        lx = 0;
        ly += 66;
      }
      placed.push({ id, x: lx, y: ly, w });
      lx += w + 2;
    }
    for (const pl of placed) BoardView.drawLabel(lc, SPACES[pl.id].name, !!SPACES[pl.id].city, pl.x, pl.y, pl.w);
    const labelTex = new THREE.CanvasTexture(lcv);
    labelTex.colorSpace = THREE.SRGBColorSpace;
    labelTex.anisotropy = 8;

    for (const [n, id] of SPACE_IDS.entries()) {
      const sp = SPACES[id];
      const g = new THREE.Group();
      g.position.set(sp.x, SPACE_Y, sp.z);
      const ci = sp.city ? 1 : 0;
      const r = sizes[ci];
      mtx.makeTranslation(sp.x, SPACE_Y + 0.06, sp.z);
      bases[ci].setMatrixAt(fill[ci], mtx);
      mtx.makeTranslation(sp.x, SPACE_Y + 0.12, sp.z);
      rims[ci].setMatrixAt(fill[ci], mtx);
      fill[ci]++;
      const cell = this.medallionCell(sp.level, sp.res, !!sp.city);
      const topGeo = new THREE.CircleGeometry(r - 0.02, 40);
      BoardView.remapUv(topGeo, (cell % 8) / 8, 1 - (Math.floor(cell / 8) + 1) / 8, 1 / 8, 1 / 8);
      const topMat = new THREE.MeshStandardMaterial({
        map: this.medAtlas!.tex, roughness: 0.55, metalness: 0.1,
        emissive: new THREE.Color('#ffd27a'), emissiveIntensity: 0.0,
      });
      const top = new THREE.Mesh(topGeo, topMat);
      top.rotation.x = -Math.PI / 2;
      top.position.y = 0.121;
      top.receiveShadow = true;
      g.add(top);
      // pick proxy
      const pick = new THREE.Mesh(new THREE.CylinderGeometry(r + 0.12, r + 0.12, 0.6, 16), new THREE.MeshBasicMaterial({ visible: false }));
      pick.position.y = 0.3;
      pick.userData.space = id;
      g.add(pick);
      this.pickables.push(pick);
      // highlight ring (only drawn while lit)
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(r + 0.04, r + 0.26, 48),
        new THREE.MeshBasicMaterial({ color: '#ffe6a0', transparent: true, opacity: 0, depthWrite: false, toneMapped: false }),
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.03;
      ring.visible = false;
      g.add(ring);
      this.rings.set(id, ring);
      // name ribbon: one quad in the merged label mesh
      const pl = placed[n];
      const lh = sp.city ? 0.34 : 0.27;
      const lg = new THREE.PlaneGeometry((pl.w / 64) * lh, lh);
      BoardView.remapUv(lg, pl.x / 2048, 1 - (pl.y + 64) / 1024, pl.w / 2048, 64 / 1024);
      lg.rotateX(-Math.PI / 2);
      lg.translate(sp.x, SPACE_Y + 0.015, sp.z + r + 0.3);
      labelGeos.push(lg);
      if (sp.city) g.add(this.makeCity(id, sp.level));
      if (sp.board) g.add(this.makeLair(sp.board));
      g.userData.topMat = topMat;
      this.scene.add(g);
      this.spaceMeshes.set(id, g);
    }
    for (const m of [...bases, ...rims]) {
      m.instanceMatrix.needsUpdate = true;
      m.computeBoundingSphere();
    }
    const labels = new THREE.Mesh(mergeGeometries(labelGeos), new THREE.MeshBasicMaterial({ map: labelTex, transparent: true, depthWrite: false }));
    labels.renderOrder = 1;
    this.scene.add(labels);
    labelGeos.forEach((lg) => lg.dispose());
  }

  /** The city's sculpted diorama behind its space, or the simple castle if it has none (or it fails to load). */
  private makeCity(id: string, level: number): THREE.Group {
    if (!hasCityModel(id)) return this.makeCastle(level);
    const g = new THREE.Group();
    const model = buildCityModel(id, () => {
      g.clear();
      g.add(this.makeCastle(level));
    });
    model.position.set(0, 0, -1.3);
    g.add(model);
    return g;
  }

  private makeCastle(level: number): THREE.Group {
    void level;
    const g = new THREE.Group();
    const wall = new THREE.MeshStandardMaterial({ color: '#cbbba0', roughness: 0.85 });
    const roof = new THREE.MeshStandardMaterial({ color: '#3d5f9e', roughness: 0.6 });
    const roofRed = new THREE.MeshStandardMaterial({ color: '#9e3a2d', roughness: 0.6 });
    const towers: [number, number, number, number][] = [[-0.62, -0.42, 0.16, 0.6], [0.62, -0.42, 0.16, 0.6], [0, -0.66, 0.22, 0.9]];
    towers.forEach(([x, z, r, h], i) => {
      const t = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 1.1, h, 14), wall);
      t.position.set(x, h / 2 + 0.12, z);
      t.castShadow = true;
      g.add(t);
      const c = new THREE.Mesh(new THREE.ConeGeometry(r * 1.35, r * 2.4, 14), i === 2 ? roofRed : roof);
      c.position.set(x, h + 0.12 + r * 1.2, z);
      c.castShadow = true;
      g.add(c);
      const flag = new THREE.Mesh(new THREE.PlaneGeometry(0.16, 0.09), new THREE.MeshStandardMaterial({ color: '#e0b648', side: THREE.DoubleSide }));
      flag.position.set(x + 0.08, h + 0.12 + r * 2.4 + 0.02, z);
      g.add(flag);
    });
    const wallMesh = new THREE.Mesh(new THREE.BoxGeometry(1.24, 0.3, 0.1), wall);
    wallMesh.position.set(0, 0.27, -0.42);
    wallMesh.castShadow = true;
    g.add(wallMesh);
    for (let i = -5; i <= 5; i += 2) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 0.12), wall);
      m.position.set(i * 0.11, 0.46, -0.42);
      g.add(m);
    }
    g.position.set(0, 0, 0);
    return g;
  }

  /** Painted portrait chip for a monster (falls back to a procedural crest when art is missing). */
  monsterChipTexture(monster: string, rimColor: string, label?: string): THREE.Texture {
    const key = `chip|${monster}|${rimColor}|${label}`;
    const hit = this.chipTextures.get(key);
    if (hit) return hit;
    const cv = document.createElement('canvas');
    cv.width = cv.height = 256;
    const c = cv.getContext('2d')!;
    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    const paint = (img?: HTMLImageElement) => {
      c.clearRect(0, 0, 256, 256);
      c.save();
      c.beginPath();
      c.arc(128, 128, 116, 0, Math.PI * 2);
      c.clip();
      if (img) c.drawImage(img, 0, 0, 256, 256);
      else {
        const m = MONSTERS[monster];
        const g = c.createRadialGradient(128, 100, 10, 128, 128, 140);
        g.addColorStop(0, LEVEL_COLORS[m.level]);
        g.addColorStop(1, '#120b08');
        c.fillStyle = g;
        c.fillRect(0, 0, 256, 256);
        c.translate(58, 50);
        c.scale(1.4, 1.4);
        drawIcon(c, m.board ? 'crown' : 'skull', '#f6e2b5');
      }
      c.restore();
      c.strokeStyle = rimColor;
      c.lineWidth = 16;
      c.beginPath();
      c.arc(128, 128, 118, 0, Math.PI * 2);
      c.stroke();
      if (label) {
        c.fillStyle = '#120b08';
        c.beginPath();
        c.arc(200, 200, 34, 0, Math.PI * 2);
        c.fill();
        c.strokeStyle = rimColor;
        c.lineWidth = 6;
        c.stroke();
        c.fillStyle = '#fff2cf';
        c.font = 'bold 40px Georgia';
        c.textAlign = 'center';
        c.textBaseline = 'middle';
        c.fillText(label, 200, 202);
      }
      tex.needsUpdate = true;
    };
    paint();
    const art = MONSTERS[monster].art;
    if (hasArt(art)) {
      const img = new Image();
      img.onload = () => paint(img);
      img.src = artUrl(art);
    }
    this.chipTextures.set(key, tex);
    return tex;
  }

  private makeLair(monster: string): THREE.Group {
    const g = new THREE.Group();
    if (hasMonsterMiniature(monster)) {
      // sculpted boss on a rocky plinth behind the space, facing the players
      const plinth = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.4, 0.1, 9), new THREE.MeshStandardMaterial({ color: '#2b2420', roughness: 0.9, flatShading: true }));
      plinth.position.set(0.62, 0.05, -0.5);
      plinth.castShadow = plinth.receiveShadow = true;
      const mini = buildMonsterMiniature(monster, () => {
        g.clear();
        g.add(this.makeLair(monster));
      });
      mini.position.set(0.62, 0.1, -0.5);
      g.add(plinth, mini);
      return g;
    }
    const chip = new THREE.Mesh(
      new THREE.CylinderGeometry(0.34, 0.34, 0.08, 36),
      [
        new THREE.MeshStandardMaterial({ color: '#2a1a12' }),
        new THREE.MeshStandardMaterial({ map: this.monsterChipTexture(monster, '#8f1d16'), roughness: 0.5 }),
        new THREE.MeshStandardMaterial({ color: '#2a1a12' }),
      ],
    );
    chip.position.set(0.52, 0.2, -0.36);
    chip.rotation.set(-0.35, 0, 0.25);
    chip.castShadow = true;
    g.add(chip);
    return g;
  }

  // ---------------------------------------------------------------- figures
  private standeeTexture(hero: string, color: string, level = 0): THREE.Texture {
    const cv = document.createElement('canvas');
    cv.width = 300;
    cv.height = 400;
    const c = cv.getContext('2d')!;
    const img = this.portraitTex.get(heroArtName(hero, level))!.image as HTMLImageElement;
    c.fillStyle = '#120c08';
    c.beginPath();
    c.roundRect(0, 0, 300, 400, 28);
    c.fill();
    c.save();
    c.beginPath();
    c.roundRect(14, 14, 272, 372, 20);
    c.clip();
    c.drawImage(img, 14, 14, 272, 372);
    c.restore();
    c.strokeStyle = color;
    c.lineWidth = 10;
    c.beginPath();
    c.roundRect(9, 9, 282, 382, 24);
    c.stroke();
    c.strokeStyle = level > 0 ? LEVEL_COLORS[level] : '#e8c27a';
    c.lineWidth = level > 0 ? 6 : 3;
    c.beginPath();
    c.roundRect(18, 18, 264, 364, 18);
    c.stroke();
    // level gems along the bottom edge
    for (let i = 0; i < level; i++) {
      const x = 150 + (i - (level - 1) / 2) * 34;
      c.fillStyle = '#120c08';
      c.beginPath();
      c.arc(x, 372, 14, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = LEVEL_COLORS[level];
      c.beginPath();
      c.arc(x, 372, 9, 0, Math.PI * 2);
      c.fill();
    }
    const t = new THREE.CanvasTexture(cv);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    return t;
  }

  /** Swap a hero's standee to the portrait and frame of their new level. */
  setFigureLevel(idx: number, level: number) {
    const g = this.figures.get(idx);
    if (!g) return;
    this.figureLevel.set(idx, level);
    if (g.userData.mini) {
      this.setMiniLevel(g, level);
      return;
    }
    const info = g.userData.info as FigureInfo;
    const mat = (g.userData.front as THREE.Mesh).material as THREE.MeshStandardMaterial;
    mat.map?.dispose();
    mat.map = this.standeeTexture(info.hero, info.color, level);
    mat.needsUpdate = true;
  }

  /** Level gems around the front of a miniature's base. */
  private setMiniLevel(g: THREE.Group, level: number) {
    const old = g.userData.gems as THREE.Group | undefined;
    if (old) g.remove(old);
    const gems = new THREE.Group();
    const mat = new THREE.MeshStandardMaterial({ color: LEVEL_COLORS[level], emissive: LEVEL_COLORS[level], emissiveIntensity: 0.9, roughness: 0.25 });
    for (let i = 0; i < level; i++) {
      const a = Math.PI / 2 + (i - (level - 1) / 2) * 0.42;
      const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.045), mat);
      gem.position.set(Math.cos(a) * 0.285, 0.13, Math.sin(a) * 0.285);
      gems.add(gem);
    }
    g.userData.gems = gems;
    (g.userData.card as THREE.Object3D).add(gems);
  }

  /** Switch between painted miniatures and portrait standees; heroes without a miniature keep their standee. */
  setFigureStyle(style: 'mini' | 'standee') {
    this.figureStyle = style;
    localStorage.setItem('ev-figures', style);
    if (!this.figureList.length) return;
    const spaces: string[] = [];
    for (const [i, s] of this.figureSpace) spaces[i] = s;
    this.setPlayers(this.figureList, spaces, true);
    for (const [i, l] of this.figureLevel) if (l) this.setFigureLevel(i, l);
  }

  /** Shapeshifters swap to their alternate-form miniature (if one exists) while shifted. */
  setFigureForm(idx: number, shifted: boolean) {
    if ((this.figureForm.get(idx) ?? false) === shifted) return;
    this.figureForm.set(idx, shifted);
    const hero = this.figureList.find((f) => f.idx === idx)?.hero;
    if (hero && (hasMiniature(hero) || hasMiniature(`${hero}_form`))) this.setFigureStyle(this.figureStyle);
  }

  setPlayers(list: FigureInfo[], spaces: string[], keepState = false) {
    for (const f of this.figures.values()) this.scene.remove(f);
    this.figures.clear();
    if (!keepState) {
      this.figureLevel.clear();
      this.figureForm.clear();
    }
    this.figureList = list;
    const back = new THREE.MeshStandardMaterial({ color: '#3a1d14', roughness: 0.7 });
    list.forEach((info) => {
      const g = new THREE.Group();
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.3, 0.12, 28), new THREE.MeshStandardMaterial({ color: '#1a1410', roughness: 0.4, metalness: 0.3 }));
      base.position.y = 0.06;
      base.castShadow = true;
      g.add(base);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.035, 8, 32), new THREE.MeshStandardMaterial({ color: info.color, emissive: info.color, emissiveIntensity: 0.6, roughness: 0.3 }));
      ring.rotation.x = Math.PI / 2;
      ring.position.y = 0.1;
      g.add(ring);
      const model = this.figureForm.get(info.idx) ? `${info.hero}_form` : info.hero;
      if (this.figureStyle === 'mini' && hasMiniature(model)) {
        const mini = new THREE.Group();
        const fig = buildMiniature(model, () => this.setFigureStyle(this.figureStyle));
        fig.position.y = 0.12;
        mini.add(fig);
        g.add(mini);
        g.userData.card = mini;
        g.userData.mini = fig;
        g.userData.info = info;
        g.userData.ring = ring;
        this.setMiniLevel(g, 0);
        g.scale.setScalar(1.35);
        this.scene.add(g);
        this.figures.set(info.idx, g);
        this.figureSpace.set(info.idx, spaces[info.idx]);
        return;
      }
      const card = new THREE.Group();
      const front = new THREE.Mesh(new THREE.PlaneGeometry(0.66, 0.88), new THREE.MeshStandardMaterial({ map: this.standeeTexture(info.hero, info.color), roughness: 0.45, alphaTest: 0.5, transparent: false }));
      front.position.z = 0.017;
      front.castShadow = true;
      const backM = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.84), back);
      backM.rotation.y = Math.PI;
      backM.position.z = -0.009;
      const edge = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.86, 0.02), back);
      edge.position.z = 0.004;
      card.add(front, backM, edge);
      g.userData.front = front;
      g.userData.info = info;
      card.position.y = 0.58;
      g.add(card);
      g.userData.card = card;
      g.userData.ring = ring;
      g.scale.setScalar(1.35);
      this.scene.add(g);
      this.figures.set(info.idx, g);
      this.figureSpace.set(info.idx, spaces[info.idx]);
    });
    this.layoutFigures(true);
  }

  private slotOffset(idx: number, space: string): THREE.Vector3 {
    const here = [...this.figureSpace.entries()].filter(([, s]) => s === space).map(([i]) => i).sort();
    const n = here.length;
    const k = here.indexOf(idx);
    const sp = SPACES[space];
    if (n <= 1) return new THREE.Vector3(sp.x, SPACE_Y + 0.12, sp.z + (sp.city ? 0.15 : 0));
    const a = (k / n) * Math.PI * 2 + Math.PI / 4;
    const r = sp.city ? 0.38 : 0.26;
    return new THREE.Vector3(sp.x + Math.cos(a) * r, SPACE_Y + 0.12, sp.z + Math.sin(a) * r);
  }

  private figureTweens = new Map<number, { from: THREE.Vector3; to: THREE.Vector3; t: number; dur: number; hop: number; resolve: () => void }>();

  layoutFigures(instant = false) {
    for (const [idx, g] of this.figures) {
      const to = this.slotOffset(idx, this.figureSpace.get(idx)!);
      if (instant) g.position.copy(to);
      else this.tweenFigure(idx, to, 0.25, 0);
    }
  }

  private tweenFigure(idx: number, to: THREE.Vector3, dur: number, hop: number): Promise<void> {
    const g = this.figures.get(idx)!;
    return new Promise((res) => {
      let done = false;
      const resolve = () => {
        if (!done) {
          done = true;
          res();
        }
      };
      setTimeout(() => {
        if (!done && this.figureTweens.get(idx)?.resolve === resolve) {
          g.position.copy(to);
          this.figureTweens.delete(idx);
        }
        resolve();
      }, dur * 1000 + 500);
      this.figureTweens.get(idx)?.resolve();
      this.figureTweens.set(idx, { from: g.position.clone(), to, t: 0, dur, hop, resolve });
    });
  }

  async moveFigure(idx: number, path: string[], stepDur = 0.32, onStep?: (space: string) => void) {
    for (let i = 1; i < path.length; i++) {
      this.figureSpace.set(idx, path[i]);
      const to = this.slotOffset(idx, path[i]);
      onStep?.(path[i]);
      await this.tweenFigure(idx, to, stepDur, 0.55);
      this.particles.burst('step', to, 1);
    }
    this.layoutFigures();
  }

  async teleport(idx: number, to: string, kind: string) {
    const g = this.figures.get(idx)!;
    const from = g.position.clone();
    this.particles.burst(kind === 'respawn' ? 'smoke' : 'teleport', from, 1);
    await this.tweenFigure(idx, from.clone().add(new THREE.Vector3(0, 2.5, 0)), 0.35, 0);
    this.figureSpace.set(idx, to);
    const dest = this.slotOffset(idx, to);
    g.position.copy(dest).add(new THREE.Vector3(0, 2.5, 0));
    this.focus(to);
    await this.tweenFigure(idx, dest, 0.45, 0);
    this.particles.burst(kind === 'respawn' ? 'heal' : 'teleport', dest, 1);
    this.layoutFigures();
  }

  setActive(idx: number) {
    this.activeIdx = idx;
  }

  figurePosition(idx: number): THREE.Vector3 {
    return this.figures.get(idx)?.position.clone() ?? new THREE.Vector3();
  }

  spacePosition(space: string): THREE.Vector3 {
    const s = SPACES[space];
    return new THREE.Vector3(s.x, 0.2, s.z);
  }

  // ---------------------------------------------------------------- tokens
  setDiscoveries(map: Record<string, string[]>) {
    this.discGroup.clear();
    const geo = new THREE.CylinderGeometry(0.17, 0.17, 0.06, 6);
    const top = this.chipTextures.get('disc') ?? (() => {
      const cv = document.createElement('canvas');
      cv.width = cv.height = 128;
      const c = cv.getContext('2d')!;
      c.fillStyle = '#16332f';
      c.fillRect(0, 0, 128, 128);
      c.strokeStyle = '#d6b25e';
      c.lineWidth = 8;
      c.strokeRect(10, 10, 108, 108);
      c.fillStyle = '#f0d58c';
      c.font = 'bold 84px Georgia';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText('?', 64, 70);
      const t = new THREE.CanvasTexture(cv);
      t.colorSpace = THREE.SRGBColorSpace;
      this.chipTextures.set('disc', t);
      return t;
    })();
    const mats = [new THREE.MeshStandardMaterial({ color: '#0f2522', roughness: 0.5 }), new THREE.MeshStandardMaterial({ map: top, roughness: 0.4 }), new THREE.MeshStandardMaterial({ color: '#0f2522' })];
    for (const [space, list] of Object.entries(map)) {
      const sp = SPACES[space];
      list.forEach((_, i) => {
        const m = new THREE.Mesh(geo, mats);
        m.position.set(sp.x - 0.5, 0.05 + i * 0.065, sp.z - 0.32);
        m.rotation.y = i * 0.4;
        m.castShadow = true;
        this.discGroup.add(m);
      });
    }
  }

  setUndefeated(list: (Undefeated | null)[]) {
    this.undefGroup.clear();
    for (const u of list) {
      if (!u) continue;
      const sp = SPACES[u.space];
      const rim = u.aggro ? '#d9432f' : '#e6b93a';
      const chip = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.08, 32), [
        new THREE.MeshStandardMaterial({ color: rim, emissive: rim, emissiveIntensity: 0.25 }),
        new THREE.MeshStandardMaterial({ map: this.monsterChipTexture(u.monster, rim, String(u.slot + 1)), roughness: 0.5 }),
        new THREE.MeshStandardMaterial({ color: '#1b120d' }),
      ]);
      chip.position.set(sp.x + 0.46, 0.09, sp.z + 0.2);
      chip.castShadow = true;
      chip.userData.bob = Math.random() * 6;
      this.undefGroup.add(chip);
    }
  }

  setLocationEvents(map: Record<string, string>) {
    this.locGroup.clear();
    for (const space of Object.keys(map)) {
      const sp = SPACES[space];
      const g = new THREE.Group();
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.9, 6), new THREE.MeshStandardMaterial({ color: '#4a3020' }));
      pole.position.y = 0.45;
      const flag = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.26, 6, 1), new THREE.MeshStandardMaterial({ color: '#a3241a', side: THREE.DoubleSide, emissive: '#3d0805' }));
      flag.position.set(0.22, 0.76, 0);
      g.add(pole, flag);
      g.userData.flag = flag;
      g.position.set(sp.x - 0.45, 0, sp.z + 0.35);
      this.locGroup.add(g);
    }
  }

  setQuestMarkers(targets: { space: string; color: string }[]) {
    this.questGroup.clear();
    for (const t of targets) {
      const sp = SPACES[t.space];
      const cv = document.createElement('canvas');
      cv.width = 64;
      cv.height = 128;
      const c = cv.getContext('2d')!;
      c.fillStyle = t.color;
      c.shadowColor = t.color;
      c.shadowBlur = 16;
      c.beginPath();
      c.moveTo(22, 10);
      c.lineTo(42, 10);
      c.lineTo(38, 84);
      c.lineTo(26, 84);
      c.closePath();
      c.fill();
      c.beginPath();
      c.arc(32, 106, 12, 0, Math.PI * 2);
      c.fill();
      const tex = new THREE.CanvasTexture(cv);
      tex.colorSpace = THREE.SRGBColorSpace;
      const spr = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthWrite: false, toneMapped: false }));
      spr.scale.set(0.3, 0.6, 1);
      spr.position.set(sp.x, 1.5, sp.z);
      spr.userData.baseY = 1.5;
      this.questGroup.add(spr);
    }
  }

  // ---------------------------------------------------------------- interaction
  highlight(spaces: string[] | null) {
    this.highlighted = new Set(spaces ?? []);
  }

  private onPointerMove(e: PointerEvent) {
    const r = this.canvas.getBoundingClientRect();
    this.pointer.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    this.pointerClient = { x: e.clientX, y: e.clientY };
  }

  private pick(): string | null {
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const hit = this.raycaster.intersectObjects(this.pickables, false)[0];
    return hit ? (hit.object.userData.space as string) : null;
  }

  private onPointerUp(e: PointerEvent) {
    const moved = Math.hypot(e.clientX - this.downAt.x, e.clientY - this.downAt.y);
    if (moved > 8 || performance.now() - this.downAt.t > 600) return;
    this.onPointerMove(e);
    const s = this.pick();
    if (s) this.onPick(s);
  }

  private setHover(s: string | null) {
    if (s === this.hovered) return;
    this.hovered = s;
    this.canvas.style.cursor = s && this.highlighted.has(s) ? 'pointer' : 'default';
    this.onHover(s, this.pointerClient.x, this.pointerClient.y);
  }

  focus(space: string | THREE.Vector3, distance?: number) {
    const p = typeof space === 'string' ? this.spacePosition(space) : space;
    this.focusTarget = new THREE.Vector3(p.x * 0.8, 0, p.z * 0.8 + 0.5);
    this.focusDistance = distance ?? null;
  }

  overview() {
    this.focusTarget = new THREE.Vector3(0, 0, 0.5);
    this.focusDistance = 25;
  }

  /** Return the camera to the default view: whole board, default angle and rotation. */
  resetView() {
    this.overview();
    this.focusDir = BoardView.DEFAULT_DIR.clone();
  }

  burst(kind: BurstKind, at: THREE.Vector3 | string, scale = 1) {
    const p = typeof at === 'string' ? this.spacePosition(at) : at;
    this.particles.burst(kind, p, scale);
    if (kind === 'level' || kind === 'quest') this.pillar(p, kind === 'level' ? '#ffd877' : '#fff1b8');
  }

  private pillar(p: THREE.Vector3, color: string) {
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      uniforms: { uColor: { value: new THREE.Color(color) }, uT: { value: 0 } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
      fragmentShader: `uniform vec3 uColor; uniform float uT; varying vec2 vUv;
        void main(){ float fade = (1.0 - vUv.y) * smoothstep(0.0,0.15,vUv.y);
          float band = 0.6 + 0.4*sin(vUv.y*30.0 - uT*12.0);
          float life = sin(clamp(uT,0.0,1.0)*3.14159);
          gl_FragColor = vec4(uColor * 2.2 * band, fade * life * 0.75); }`,
    });
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.55, 4.5, 32, 1, true), mat);
    mesh.position.set(p.x, 2.25, p.z);
    this.scene.add(mesh);
    this.pillars.push({ mesh, t: 0 });
  }

  // ---------------------------------------------------------------- frame
  resize() {
    const w = this.canvas.clientWidth;
    const h = this.canvas.clientHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, this.quality === 'high' ? 2 : 1.25);
    if (this.canvas.width !== Math.floor(w * dpr) || this.canvas.height !== Math.floor(h * dpr)) {
      this.renderer.setPixelRatio(dpr);
      this.renderer.setSize(w, h, false);
      this.composer.setPixelRatio(dpr);
      this.composer.setSize(w, h);
      this.camera.aspect = w / h;
      // keep the board framed on portrait screens
      this.camera.fov = w / h < 0.9 ? 52 : 38;
      this.camera.updateProjectionMatrix();
    }
  }

  update(dt: number) {
    this.time += dt;
    // camera auto-focus
    if (this.focusTarget) {
      const k = 1 - Math.pow(0.02, dt);
      const delta = this.focusTarget.clone().sub(this.controls.target).multiplyScalar(k);
      this.controls.target.add(delta);
      this.camera.position.add(delta);
      if (this.focusDistance || this.focusDir) {
        let dir = this.camera.position.clone().sub(this.controls.target);
        const len = dir.length();
        const nl = this.focusDistance ? len + (this.focusDistance - len) * k : len;
        if (this.focusDir) {
          dir = dir.normalize().lerp(this.focusDir, k).normalize();
          if (dir.angleTo(this.focusDir) < 1e-3) { dir.copy(this.focusDir); this.focusDir = null; }
        }
        this.camera.position.copy(this.controls.target).add(dir.setLength(nl));
      }
      if (delta.lengthSq() < 1e-6 && !this.focusDistance) this.focusTarget = null;
    }
    // clamp pan to the board
    const t = this.controls.target;
    const cx = THREE.MathUtils.clamp(t.x, -9, 9) - t.x;
    const cz = THREE.MathUtils.clamp(t.z, -9, 9.5) - t.z;
    if (cx || cz) {
      t.x += cx;
      t.z += cz;
      this.camera.position.x += cx;
      this.camera.position.z += cz;
    }
    this.controls.update();

    // tweens
    for (const [idx, tw] of this.figureTweens) {
      tw.t += dt / tw.dur;
      const g = this.figures.get(idx)!;
      const k = Math.min(1, tw.t);
      g.position.lerpVectors(tw.from, tw.to, easeInOut(k));
      g.position.y += Math.sin(k * Math.PI) * tw.hop;
      const card = g.userData.card as THREE.Object3D;
      card.scale.set(1 + Math.sin(k * Math.PI) * 0.06, 1 - Math.sin(k * Math.PI) * 0.05, 1);
      if (k >= 1) {
        this.figureTweens.delete(idx);
        card.scale.set(1, 1, 1);
        tw.resolve();
      }
    }
    // billboard standees (yaw only) + active glow
    const camYaw = Math.atan2(this.camera.position.x - this.controls.target.x, this.camera.position.z - this.controls.target.z);
    for (const [idx, g] of this.figures) {
      (g.userData.card as THREE.Object3D).rotation.y = camYaw;
      const ring = g.userData.ring as THREE.Mesh;
      const mat = ring.material as THREE.MeshStandardMaterial;
      mat.emissiveIntensity = idx === this.activeIdx ? 1.4 + Math.sin(this.time * 4) * 0.6 : 0.5;
      const mini = g.userData.mini as THREE.Group | undefined;
      if (mini) {
        mini.position.y = 0.12 + (idx === this.activeIdx ? Math.abs(Math.sin(this.time * 2.2)) * 0.015 : 0);
        for (const gl of mini.userData.glow ?? []) gl.mat.emissiveIntensity = gl.base + Math.sin(this.time * gl.speed + idx) * gl.amp;
      }
    }
    // hover + highlight rings
    this.setHover(this.pick());
    for (const [id, ring] of this.rings) {
      const mat = ring.material as THREE.MeshBasicMaterial;
      const on = this.highlighted.has(id);
      const target = on ? (id === this.hovered ? 1 : 0.72 + Math.sin(this.time * 3.2) * 0.22) : id === this.hovered ? 0.22 : 0;
      mat.opacity += (target - mat.opacity) * Math.min(1, dt * 10);
      ring.visible = mat.opacity > 0.01;
      mat.color.set(id === this.hovered && on ? '#ffffff' : '#ffd77a');
      const g = this.spaceMeshes.get(id)!;
      const topMat = g.userData.topMat as THREE.MeshStandardMaterial;
      const glow = on ? (id === this.hovered ? 0.55 : 0.22 + Math.sin(this.time * 3.2) * 0.1) : 0;
      topMat.emissiveIntensity += (glow - topMat.emissiveIntensity) * Math.min(1, dt * 10);
      const s = on && id === this.hovered ? 1.1 : 1;
      g.scale.x += (s - g.scale.x) * Math.min(1, dt * 12);
      g.scale.z = g.scale.x;
    }
    for (const chip of this.undefGroup.children) chip.position.y = 0.09 + Math.sin(this.time * 2 + chip.userData.bob) * 0.03;
    for (const g of this.locGroup.children) {
      const flag = g.userData.flag as THREE.Mesh;
      const pos = flag.geometry.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i) + 0.21;
        pos.setZ(i, Math.sin(this.time * 6 + x * 12) * 0.04 * x * 2.4);
      }
      pos.needsUpdate = true;
    }
    for (const spr of this.questGroup.children) spr.position.y = spr.userData.baseY + Math.sin(this.time * 2.5) * 0.12;
    for (const p of [...this.pillars]) {
      p.t += dt / 2.2;
      (p.mesh.material as THREE.ShaderMaterial).uniforms.uT.value = p.t;
      p.mesh.rotation.y += dt;
      if (p.t >= 1) {
        this.scene.remove(p.mesh);
        p.mesh.geometry.dispose();
        (p.mesh.material as THREE.Material).dispose();
        this.pillars.splice(this.pillars.indexOf(p), 1);
      }
    }
    this.particles.update(dt, this.camera);
  }

  render() {
    this.renderer.info.reset();
    this.renderPass.scene = this.stage?.scene ?? this.scene;
    this.renderPass.camera = this.stage?.camera ?? this.camera;
    this.composer.render();
  }

  setQuality(q: 'high' | 'low') {
    this.quality = q;
    this.renderer.shadowMap.enabled = q === 'high';
    this.bloom.enabled = q === 'high';
    for (const t of [this.composer.renderTarget1, this.composer.renderTarget2]) {
      t.samples = q === 'high' ? 4 : 2;
      t.dispose(); // re-created with the new sample count on the next frame
    }
    this.particles.ambient(q === 'high' ? 1 : 0.4);
    this.canvas.width = 0; // force resize
  }
}
