import * as THREE from 'three';
import { HEROES, ITEMS, SPACES } from '../game/content';
import type { Combat, Combatant } from '../game/engine';
import { LEVEL_COLORS } from '../game/types';
import type { BoardView } from '../render/BoardView';
import { buildMiniature, buildMonsterMiniature, hasMiniature, hasMonsterMiniature } from '../render/Miniatures';
import { Particles } from '../render/Particles';
import { artUrl, hasArt, heroArtName } from '../render/art';
import { DuelFx, STRIKE_TIMING, isMelee, type StrikeStyle } from './fx';

type Side = 'a' | 'd';

interface Theme { art: string; focus: number; floor: string; glow: string; key: string; rim: string; ember: [number, number, number] }
const THEMES: Theme[] = [
  { art: 'quest_sq_moss', focus: 0.42, floor: '#7f8a80', glow: '#000000', key: '#ffe2b0', rim: '#8fc7ff', ember: [0.8, 0.85, 0.7] },
  { art: 'quest_eq_moonwell', focus: 0.5, floor: '#86907f', glow: '#0b3d3a', key: '#fff0d2', rim: '#8fd8cc', ember: [0.45, 1, 0.75] },
  { art: 'quest_eq_ruins', focus: 0.5, floor: '#b59a6c', glow: '#3a2400', key: '#ffdca0', rim: '#ffb45a', ember: [1, 0.8, 0.45] },
  { art: 'evt_tremor', focus: 0.5, floor: '#6a5248', glow: '#ff4a10', key: '#ffc890', rim: '#ff6a3a', ember: [1, 0.42, 0.1] },
];
const BOSS_ART: Record<string, string> = { mirefang: 'quest_sq_fen', gnarlbark: 'quest_eq_oak', khaz: 'quest_eq_spire', vaelthrax: 'quest_eq_obsidian' };

/** Ranged look per hero; melee looks follow the weapon in hand. */
const HERO_RANGED: Record<string, StrikeStyle> = { sera: 'star', oriel: 'thorn', hadrik: 'light', nyx: 'arrow', grimma: 'fire' };
const HEAVY = new Set(['torvald', 'ysolde']);

export function strikeStyle(x: Combatant, step: 'ranged' | 'melee'): StrikeStyle {
  if (x.hero) {
    const w = x.hero.weapon ? ITEMS[x.hero.weapon] : null;
    if (step === 'ranged') return w?.tag === 'bow' ? 'arrow' : HERO_RANGED[x.hero.hero] ?? 'bolt';
    if (x.hero.shifted) return 'claw';
    return w?.tag === 'axe' || HEAVY.has(x.hero.hero) ? 'heavy' : 'slash';
  }
  const id = x.monster!.id;
  if (step === 'ranged') return id === 'vaelthrax' || id.includes('drake') ? 'breath' : id.includes('archer') ? 'arrow' : 'bolt';
  if (id === 'vaelthrax') return 'breath';
  return id === 'gnarlbark' ? 'heavy' : id === 'khaz' ? 'slash' : 'claw';
}

const clamp01 = (k: number) => Math.min(1, Math.max(0, k));
const smooth = (k: number) => k * k * (3 - 2 * k);
const outCubic = (k: number) => 1 - Math.pow(1 - k, 3);

/** Adds rim light, hit flash, greying and burn-away to a standard material copy. */
function stageMaterial(src: THREE.Material, u: Record<string, THREE.IUniform>): THREE.Material {
  const m = src.clone();
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vStage;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvStage = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vStage; uniform vec3 uRim; uniform vec3 uFlashCol; uniform float uFlash; uniform float uGrey; uniform float uBurn;
      float sh31(vec3 p){ p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
      float sNoise(vec3 p){ vec3 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
        return mix(mix(mix(sh31(i),sh31(i+vec3(1,0,0)),f.x),mix(sh31(i+vec3(0,1,0)),sh31(i+vec3(1,1,0)),f.x),f.y),
                   mix(mix(sh31(i+vec3(0,0,1)),sh31(i+vec3(1,0,1)),f.x),mix(sh31(i+vec3(0,1,1)),sh31(i+vec3(1,1,1)),f.x),f.y),f.z); }`)
      .replace('#include <dithering_fragment>', `
      float rimK = pow(max(0.0001, 1.0 - abs(dot(normalize(vViewPosition), normal))), 3.0);
      gl_FragColor.rgb += uRim * rimK * (1.0 - uGrey);
      gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(dot(gl_FragColor.rgb, vec3(0.3, 0.5, 0.2))) * 0.6, uGrey);
      gl_FragColor.rgb = mix(gl_FragColor.rgb, uFlashCol * 1.15, uFlash);
      if (uBurn > 0.001) {
        float bn = sNoise(vStage * 6.0) * 0.65 + sNoise(vStage * 15.0) * 0.25 + clamp(vStage.y * 0.12, 0.0, 0.2);
        float cut = uBurn * 1.15;
        if (bn < cut) discard;
        gl_FragColor.rgb += vec3(3.2, 1.0, 0.2) * smoothstep(cut + 0.09, cut, bn);
      }
      #include <dithering_fragment>`);
  };
  m.customProgramCacheKey = () => 'duel-stage';
  return m;
}

class Fighter {
  readonly root = new THREE.Group();
  private lean = new THREE.Group();
  private face = new THREE.Group();
  readonly u = {
    uRim: { value: new THREE.Color('#000') }, uFlashCol: { value: new THREE.Color('#fff') },
    uFlash: { value: 0 }, uGrey: { value: 0 }, uBurn: { value: 0 },
  };
  readonly dir: number;
  readonly home: number;
  readonly height: number;
  readonly boss: boolean;
  readonly color: string;
  key = '';
  private owned: (THREE.Material | THREE.BufferGeometry | THREE.Texture)[] = [];
  private atk: { style: StrikeStyle; t: number } | null = null;
  private hitT = 9;
  private hitPow = 0;
  private dodgeT = 9;
  private fallT = -1;
  private cheerT = 9;
  private landed = false;
  private enterT = 0;

  constructor(readonly side: Side, public who: Combatant, rim: string, private readonly standee: boolean, private readonly onLand: () => void) {
    this.dir = side === 'a' ? 1 : -1;
    const mon = who.monster;
    this.boss = !!mon && hasMonsterMiniature(mon.id);
    this.color = who.hero ? HEROES[who.hero.hero].color : LEVEL_COLORS[mon!.level];
    this.height = mon?.id === 'vaelthrax' ? 1.35 : this.boss ? 1.1 : 1.05;
    this.home = -this.dir * (mon?.id === 'vaelthrax' ? 1.2 : 1.02);
    this.u.uRim.value.set(rim).multiplyScalar(0.55);
    this.root.position.x = this.home;
    const baseR = this.boss ? 0.62 : 0.4;
    const geo = new THREE.CylinderGeometry(baseR, baseR * 1.12, 0.1, 36);
    const mat = new THREE.MeshStandardMaterial({ color: '#17110d', roughness: 0.45, metalness: 0.35 });
    const base = new THREE.Mesh(geo, mat);
    base.position.y = 0.05;
    base.castShadow = base.receiveShadow = true;
    const ringGeo = new THREE.TorusGeometry(baseR * 1.03, 0.022, 8, 48);
    const ringMat = new THREE.MeshStandardMaterial({ color: this.color, emissive: this.color, emissiveIntensity: 1.1, roughness: 0.3 });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.1;
    this.owned.push(geo, mat, ringGeo, ringMat);
    this.lean.add(base, ring, this.face);
    this.face.position.y = 0.1;
    this.root.add(this.lean);
    this.build();
  }

  /** The figure to show now; a shapeshifter changes figure mid-fight. */
  private wanted() {
    const h = this.who.hero;
    if (!h) return this.who.monster!.id;
    return h.shifted ? `${h.hero}_form` : h.hero;
  }

  /** Rebuild when the hero has changed form. Returns true if it did. */
  sync() {
    if (this.key === this.wanted()) return false;
    this.build();
    return true;
  }

  private build() {
    this.key = this.wanted();
    this.face.clear();
    const h = this.who.hero;
    const prep = (g: THREE.Group) => g.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      m.material = stageMaterial(m.material as THREE.Material, this.u);
      this.owned.push(m.material);
    });
    const card = () => {
      this.face.clear();
      this.card();
    };
    if (h && !this.standee && hasMiniature(this.key)) {
      this.face.rotation.y = this.dir * 1.0;
      const fig = buildMiniature(this.key, card, prep);
      fig.scale.setScalar(1.16);
      this.face.add(fig);
    } else if (this.boss) {
      this.face.rotation.y = this.dir * 0.85;
      this.face.add(buildMonsterMiniature(this.key, card, prep));
    } else this.card();
  }

  /** Foes without a sculpt fight as a framed painting standing on its base. */
  private card() {
    this.u.uRim.value.set('#ffffff').multiplyScalar(0.05);
    const h = this.who.hero;
    const name = h ? heroArtName(h.hero, h.level, h.shifted) : this.who.monster!.art;
    this.face.rotation.y = this.dir * 0.42;
    const g = new THREE.Group();
    const make = (aspect: number, tex: THREE.Texture | null) => {
      const H = h ? 1.08 : 1.0;
      const W = Math.min(1.12, H * aspect);
      const frameGeo = new THREE.BoxGeometry(W + 0.09, H + 0.09, 0.05);
      const artGeo = new THREE.PlaneGeometry(W, H);
      if (tex) {
        const img = tex.image as { width: number; height: number };
        const over = img.width / img.height / (W / H); // crop, never stretch
        const trim = h ? 1 : 0.9; // a few monster paintings carry a pale border
        tex.repeat.set(trim / over, trim);
        tex.offset.set((1 - trim / over) / 2, (1 - trim) / 2);
      }
      const frameMat = stageMaterial(new THREE.MeshStandardMaterial({ color: '#b98a3a', metalness: 0.85, roughness: 0.34 }), this.u);
      const artMat = stageMaterial(new THREE.MeshStandardMaterial({ map: tex, color: tex ? '#ffffff' : this.color, roughness: 0.6, emissive: '#ffffff', emissiveMap: tex, emissiveIntensity: tex ? 0.35 : 0 }), this.u);
      const frame = new THREE.Mesh(frameGeo, frameMat);
      const art = new THREE.Mesh(artGeo, artMat);
      art.position.z = 0.027;
      frame.castShadow = true;
      g.add(frame, art);
      g.position.y = (H + 0.09) / 2;
      this.owned.push(frameGeo, artGeo, frameMat, artMat);
      if (tex) this.owned.push(tex);
    };
    if (!h && !hasArt(name)) make(1, null);
    else {
      new THREE.TextureLoader().load(artUrl(name), (t) => {
        t.colorSpace = THREE.SRGBColorSpace;
        t.anisotropy = 4;
        make((t.image as HTMLImageElement).width / (t.image as HTMLImageElement).height, t);
      }, undefined, () => make(1, null));
    }
    this.face.add(g);
  }

  get chest() {
    return new THREE.Vector3(this.root.position.x, this.height * 0.55, this.root.position.z);
  }
  /** Where shots leave from: the raised weapon, or a boss's jaws. */
  get muzzle() {
    return new THREE.Vector3(this.root.position.x + this.dir * (this.boss ? 0.5 : 0.36), this.height * (this.boss ? 0.72 : 0.66), 0.22);
  }

  attack(style: StrikeStyle) { this.atk = { style, t: 0 }; }
  hit(power: number, color: string) {
    this.hitT = 0;
    this.hitPow = power;
    this.u.uFlashCol.value.set(color).lerp(new THREE.Color('#fff'), 0.35);
  }
  dodge() { this.dodgeT = 0; }
  fall() { if (this.fallT < 0) this.fallT = 0; }
  cheer() { this.cheerT = 0; }

  update(dt: number, time: number, reach: number) {
    let x = 0;
    let y = 0;
    let z = 0;
    let lean = 0;
    let roll = 0;
    let sq = 1 + Math.sin(time * 2.1 + (this.side === 'a' ? 0 : 1.7)) * 0.008;
    // drop onto the stage like a piece being placed
    this.enterT += dt;
    const ek = clamp01((this.enterT - (this.side === 'a' ? 0 : 0.14)) / 0.34);
    y += (1 - ek * ek) * 1.6;
    if (ek >= 1 && !this.landed) {
      this.landed = true;
      this.onLand();
    }
    if (ek >= 1) sq *= 1 - 0.09 * Math.exp(-(this.enterT - 0.48) * 9) * Math.cos((this.enterT - 0.34) * 24);
    if (this.atk) {
      const a = this.atk;
      a.t += dt;
      const T = STRIKE_TIMING[a.style];
      const melee = isMelee(a.style);
      const w = smooth(clamp01(a.t / (T.release * 0.85)));
      const go = clamp01((a.t - T.release) / (T.impact - T.release));
      const back = smooth(clamp01((a.t - T.impact - 0.14) / 0.36));
      if (melee) {
        x = (-0.24 * w * (1 - go) + reach * go * go) * (1 - back);
        y += Math.sin(go * Math.PI) * 0.12 + Math.sin(back * Math.PI) * 0.16;
        lean = (-0.24 * w * (1 - go) + 0.34 * go) * (1 - back);
      } else {
        const snap = go > 0 ? Math.exp(-(a.t - T.release) * 7) : 0;
        x = -0.1 * w * (1 - go) - 0.12 * snap;
        lean = (-0.13 * w * (1 - go) + 0.2 * go) * (1 - back);
        y += 0.05 * w * (1 - go);
      }
      sq *= 1 - 0.05 * w * (1 - go);
      if (a.t >= T.total) this.atk = null;
    }
    this.hitT += dt;
    if (this.hitT < 1) {
      const p = this.hitPow;
      const k = Math.exp(-this.hitT * 5.5) * clamp01(this.hitT / 0.04);
      x -= 0.3 * p * k;
      lean -= 0.36 * p * k * Math.cos(this.hitT * 11);
      this.u.uFlash.value = 0.5 * Math.exp(-this.hitT * 13);
    } else this.u.uFlash.value = 0;
    this.dodgeT += dt;
    if (this.dodgeT < 0.6) {
      const k = Math.sin((this.dodgeT / 0.6) * Math.PI);
      z = -0.5 * k;
      roll = -0.22 * k;
      y += 0.14 * k;
    }
    this.cheerT += dt;
    if (this.cheerT < 0.8) {
      y += Math.abs(Math.sin((this.cheerT / 0.8) * Math.PI * 2)) * 0.2;
      lean -= 0.06;
    }
    if (this.fallT >= 0) {
      const was = this.fallT;
      this.fallT += dt;
      const k = clamp01(this.fallT / 0.48);
      const bounce = this.fallT > 0.48 ? 0.09 * Math.exp(-(this.fallT - 0.48) * 6) * Math.abs(Math.sin((this.fallT - 0.48) * 13)) : 0;
      if (this.who.hero) {
        lean = -1.42 * k * k + bounce;
        x += 0.42 * smooth(k); // land inside the frame, clear of the side plates
        this.u.uGrey.value = clamp01((this.fallT - 0.25) / 0.6);
        if (was < 0.48 && this.fallT >= 0.48) this.onLand();
      } else {
        lean = -0.22 * smooth(k);
        this.u.uBurn.value = clamp01((this.fallT - 0.05) / 1.05);
      }
    }
    this.root.position.set(this.home + this.dir * x, y, z);
    this.lean.rotation.set(roll, 0, -this.dir * lean);
    this.face.scale.set(1 / Math.sqrt(sq), sq, 1 / Math.sqrt(sq));
  }

  dispose() {
    this.owned.forEach((o) => o.dispose());
  }
}

const BACK_VERT = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.9999, 1.0); }';
const BACK_FRAG = /* glsl */ `
  uniform sampler2D uTex; uniform float uAspect; uniform float uImg; uniform float uFocus; uniform float uHorizon; uniform float uZoom;
  uniform vec2 uShift; uniform vec3 uGround; uniform vec3 uFlashCol; uniform float uFlash; varying vec2 vUv;
  void main(){
    // the painting fills the area above the horizon line and never stretches
    float top = 1.0 - uHorizon * 0.72;
    float h = max(top, uAspect / uImg) / uZoom;
    vec2 p = vec2((vUv.x - 0.5) * uAspect / (h * uImg) + uFocus, (vUv.y - uHorizon * 0.72) / h + 0.02);
    p += uShift;
    vec3 c = texture2D(uTex, clamp(p, 0.004, 0.996)).rgb * 0.62;
    float g = smoothstep(uHorizon * 1.15, uHorizon * 0.62, vUv.y);
    c = mix(c, uGround, g);
    float v = length((vUv - vec2(0.5, uHorizon + 0.12)) * vec2(1.0, 0.85));
    c *= 1.0 - 0.72 * smoothstep(0.24, 0.78, v);
    gl_FragColor = vec4(mix(c, uFlashCol, uFlash), 1.0);
  }`;

/** Flagstone dais with an inlaid ring; `glow` is the emissive map (cracks and runes). */
function floorTextures() {
  const S = 1024;
  const mk = () => {
    const cv = document.createElement('canvas');
    cv.width = cv.height = S;
    return cv;
  };
  const a = mk();
  const e = mk();
  const c = a.getContext('2d')!;
  const g = e.getContext('2d')!;
  let seed = 11;
  const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  c.fillStyle = '#3c3936';
  c.fillRect(0, 0, S, S);
  g.fillStyle = '#000';
  g.fillRect(0, 0, S, S);
  const rings = [0, 90, 176, 262, 350, 440, 540];
  c.translate(S / 2, S / 2);
  g.translate(S / 2, S / 2);
  for (let i = 0; i < rings.length - 1; i++) {
    const n = i === 0 ? 5 : 6 + i * 4;
    const off = r() * 6;
    for (let k = 0; k < n; k++) {
      const a0 = off + (k / n) * 6.2832 + 0.012;
      const a1 = off + ((k + 1) / n) * 6.2832 - 0.012;
      const l = 118 + r() * 62;
      c.fillStyle = `rgb(${l},${l * 0.97},${l * 0.92})`;
      c.beginPath();
      c.arc(0, 0, rings[i + 1] - 4, a0, a1);
      c.arc(0, 0, rings[i] + 3, a1, a0, true);
      c.fill();
      c.strokeStyle = 'rgba(255,250,235,.16)';
      c.lineWidth = 3;
      c.beginPath();
      c.arc(0, 0, rings[i + 1] - 7, a0, a1);
      c.stroke();
    }
  }
  for (let i = 0; i < 5200; i++) {
    c.fillStyle = r() < 0.5 ? 'rgba(0,0,0,.10)' : 'rgba(255,245,220,.07)';
    const s = 1 + r() * 5;
    c.fillRect((r() - 0.5) * S, (r() - 0.5) * S, s, s);
  }
  for (let i = 0; i < 15; i++) {
    let ang = r() * 6.28;
    let x = Math.cos(ang) * (60 + r() * 300);
    let y = Math.sin(ang) * (60 + r() * 300);
    c.strokeStyle = 'rgba(12,8,5,.75)';
    g.strokeStyle = 'rgba(255,255,255,.85)';
    c.beginPath();
    g.beginPath();
    c.moveTo(x, y);
    g.moveTo(x, y);
    for (let k = 0; k < 9; k++) {
      ang += (r() - 0.5) * 1.3;
      x += Math.cos(ang) * 26;
      y += Math.sin(ang) * 26;
      c.lineTo(x, y);
      g.lineTo(x, y);
    }
    c.lineWidth = 5;
    g.lineWidth = 3;
    c.stroke();
    g.stroke();
  }
  // brass inlay with tick runes
  c.strokeStyle = '#c79a4a';
  c.lineWidth = 7;
  for (const rr of [262, 288]) {
    c.beginPath();
    c.arc(0, 0, rr, 0, 6.2832);
    c.stroke();
  }
  for (let i = 0; i < 36; i++) {
    c.save();
    c.rotate((i / 36) * 6.2832);
    c.lineWidth = 3;
    c.beginPath();
    c.moveTo(-5, 268);
    c.lineTo(5 * (i % 3 - 1), 282);
    if (i % 2) c.lineTo(7, 270);
    c.stroke();
    c.restore();
  }
  // fade the rim into the backdrop
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.globalCompositeOperation = 'destination-in';
  const f = c.createRadialGradient(S / 2, S / 2, S * 0.24, S / 2, S / 2, S * 0.5);
  f.addColorStop(0, 'rgba(0,0,0,1)');
  f.addColorStop(1, 'rgba(0,0,0,0)');
  c.fillStyle = f;
  c.fillRect(0, 0, S, S);
  return [a, e].map((cv) => {
    const t = new THREE.CanvasTexture(cv);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    return t;
  });
}

/**
 * The 3D duel: both combatants face off on a dais in front of a painted
 * backdrop. Drawn by the board's renderer in place of the board.
 * Timing is reported in milliseconds so the presenter can wait on its own
 * clock; a throttled tab therefore never stalls the game.
 */
export class DuelStage {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(30, 1, 0.1, 60);
  private readonly parts: Particles;
  private readonly fx: DuelFx;
  private readonly key = new THREE.DirectionalLight('#fff', 3);
  private readonly rimA = new THREE.DirectionalLight('#fff', 2.2);
  private readonly hemi = new THREE.HemisphereLight('#cfd8ff', '#2a1c12', 0.75);
  private readonly floorMat: THREE.MeshStandardMaterial;
  private readonly back: THREE.ShaderMaterial;
  private fighters: Partial<Record<Side, Fighter>> = {};
  private theme = THEMES[0];
  private time = 0;
  private speed = 1;
  private freeze = 0;
  private shake = 0;
  private punch = 0;
  private lookX = 0;
  private lookGoal = 0;
  private introT = 9;
  private introDur = 0.9;
  private bossIntro = false;
  private emberAcc = 0;
  private flashT = 9;
  private cues: { t: number; run: () => void }[] = [];
  private spread = 1.75;
  active = false;
  reducedMotion = false;
  onThud: () => void = () => {};

  constructor(private readonly view: BoardView) {
    const s = this.scene;
    s.environment = view.scene.environment;
    s.environmentIntensity = 0.75;
    this.key.position.set(-2.2, 5, 4);
    this.key.castShadow = true;
    this.key.shadow.mapSize.set(1024, 1024);
    const sc = this.key.shadow.camera;
    sc.left = -3;
    sc.right = 3;
    sc.top = 3;
    sc.bottom = -3;
    this.key.shadow.bias = -0.0005;
    this.key.shadow.normalBias = 0.02;
    this.rimA.position.set(1.5, 3, -5);
    s.add(this.key, this.rimA, this.hemi);
    const [map, glow] = floorTextures();
    this.floorMat = new THREE.MeshStandardMaterial({ map, emissiveMap: glow, emissive: '#000', roughness: 0.82, transparent: true });
    const floor = new THREE.Mesh(new THREE.CircleGeometry(3.6, 64), this.floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    s.add(floor);
    this.back = new THREE.ShaderMaterial({
      depthWrite: false, depthTest: false, vertexShader: BACK_VERT, fragmentShader: BACK_FRAG,
      uniforms: {
        uTex: { value: null }, uAspect: { value: 1 }, uImg: { value: 1.7 }, uFocus: { value: 0.5 }, uHorizon: { value: 0.5 }, uZoom: { value: 1 },
        uShift: { value: new THREE.Vector2() }, uGround: { value: new THREE.Color('#0a0806') }, uFlashCol: { value: new THREE.Color('#fff') }, uFlash: { value: 0 },
      },
    });
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.back);
    quad.frustumCulled = false;
    quad.renderOrder = -10;
    s.add(quad);
    this.parts = new Particles(s);
    this.parts.ambient(0);
    this.fx = new DuelFx(s, (p) => this.parts.spawn(p));
  }

  private backs = new Map<string, Promise<THREE.Texture>>();
  /** The painting, shrunk so it reads as out-of-focus scenery behind the figures. */
  private backdrop(name: string) {
    let p = this.backs.get(name);
    if (!p) {
      p = new THREE.ImageLoader().loadAsync(artUrl(name)).then((img) => {
        const cv = document.createElement('canvas');
        cv.width = 224;
        cv.height = Math.round((224 * img.height) / img.width);
        const c = cv.getContext('2d')!;
        c.imageSmoothingQuality = 'high';
        c.drawImage(img, 0, 0, cv.width, cv.height);
        const t = new THREE.CanvasTexture(cv);
        t.colorSpace = THREE.SRGBColorSpace;
        t.generateMipmaps = false;
        t.minFilter = THREE.LinearFilter;
        return t;
      });
      this.backs.set(name, p);
    }
    return p;
  }

  /** Fetch every backdrop ahead of the first fight. */
  preload() {
    for (const n of [...THEMES.map((t) => t.art), ...Object.values(BOSS_ART)]) this.backdrop(n).catch(() => this.backs.delete(n));
  }

  /** Set up both sides and take over the view. Returns the length of the entrance in ms. */
  open(c: Combat, speed: number): number {
    this.closeFighters();
    this.speed = speed;
    this.active = true;
    const sp = SPACES[c.space];
    const boss = c.d.monster && hasMonsterMiniature(c.d.monster.id) ? c.d.monster.id : null;
    this.theme = THEMES[c.d.monster?.level ?? sp.level] ?? THEMES[0];
    const th = this.theme;
    const art = boss ? BOSS_ART[boss] : sp.city && c.pvp ? 'quest_eq_citadel' : th.art;
    this.back.uniforms.uTex.value = null;
    this.backdrop(art).then((t) => {
      this.back.uniforms.uTex.value = t;
      const i = t.image as HTMLCanvasElement;
      this.back.uniforms.uImg.value = i.width / i.height;
      this.back.uniforms.uFocus.value = art === th.art ? th.focus : 0.5;
    }).catch(() => {});
    this.floorMat.color.set(th.floor);
    this.floorMat.emissive.set(th.glow);
    this.floorMat.emissiveIntensity = 1.6;
    this.back.uniforms.uGround.value.set(th.floor).multiplyScalar(0.09);
    this.key.color.set(th.key);
    this.rimA.color.set(th.rim);
    const standee = this.view.figureStyle === 'standee';
    for (const x of [c.a, c.d]) {
      const f = new Fighter(x.side, x, th.rim, standee, () => {
        this.fx.dust(f.root.position.x, 0.1, 12);
        if (!this.reducedMotion) this.shake = Math.max(this.shake, f.boss ? 0.05 : 0.02);
        this.onThud();
      });
      this.fighters[x.side] = f;
      this.scene.add(f.root);
    }
    this.spread = boss === 'vaelthrax' ? 2.15 : 1.8;
    this.introT = 0;
    this.bossIntro = !!boss && !this.reducedMotion;
    this.introDur = this.bossIntro ? 2.3 : 0.9;
    this.lookX = this.lookGoal = 0;
    this.view.stage = { scene: this.scene, camera: this.camera };
    return (this.introDur * 1000) / speed;
  }

  close() {
    this.active = false;
    this.view.stage = null;
    this.closeFighters();
  }

  private closeFighters() {
    for (const f of Object.values(this.fighters)) {
      this.scene.remove(f.root);
      f.dispose();
    }
    this.fighters = {};
    this.fx.clear();
    this.cues = [];
    this.freeze = this.shake = this.punch = 0;
    this.flashT = 9;
  }

  /** Swap the figure of a hero who changed form during the fight. */
  sync() {
    for (const f of Object.values(this.fighters)) if (f.sync()) this.fx.power(f.root.position, f.color);
  }

  power(side: Side) {
    const f = this.fighters[side];
    if (f) this.fx.power(new THREE.Vector3(f.home, 0, 0), f.color);
  }

  /** Damage taken outside a strike (retaliation). */
  jolt(side: Side) {
    const f = this.fighters[side];
    if (!f) return;
    f.hit(0.6, '#ffb060');
    this.fx.impact('bolt', f.chest, -f.dir, '#ffb060', 0.4);
  }

  /** Start a strike. Returns when it is released, when it lands and when it is over, in ms. */
  strike(c: Combat, side: Side, step: 'ranged' | 'melee', hit: boolean, dmg: number, lethal: boolean) {
    const f = this.fighters[side]!;
    const foe = this.fighters[side === 'a' ? 'd' : 'a']!;
    const style = strikeStyle(side === 'a' ? c.a : c.d, step);
    const T = STRIKE_TIMING[style];
    const color = style === 'light' ? '#ffd98a' : style === 'breath' ? '#ff5a1e' : f.color;
    f.attack(style);
    this.lookGoal = f.home * 0.32;
    if (!isMelee(style) && style !== 'thorn' && style !== 'arrow') this.fx.gather(f.muzzle, color, T.release);
    this.cue(T.release, () => {
      const to = foe.chest;
      // a miss sails past the target instead of stopping on it
      if (!hit && !isMelee(style) && style !== 'thorn' && style !== 'light') to.add(new THREE.Vector3(f.dir * 1.3, 0.25, 0.25));
      const from = f.muzzle;
      if (style === 'thorn') from.y = 0;
      this.fx.release(style, from, to, f.dir, color, T.impact - T.release);
      this.lookGoal = foe.home * 0.3;
      if (!hit) foe.dodge();
    });
    this.cue(T.impact, () => {
      if (!hit) return;
      const at = foe.chest;
      if (dmg === 0) {
        this.fx.ward(at.clone().setX(at.x - f.dir * 0.05), f.dir, '#7fc4ff');
        foe.hit(0.25, '#9fd4ff');
        this.kick(0.03, 0.05, 0.02);
        return;
      }
      const p = Math.min(2, dmg) * 0.5 + (lethal ? 0.5 : 0);
      this.fx.impact(style, at, f.dir, color, p);
      foe.hit(0.7 + p * 0.5, color);
      this.kick(0.05 + p * 0.07, 0.07 + p * 0.07, 0.05 + p * 0.06);
      if (lethal && !this.reducedMotion) {
        this.flashT = 0;
        this.back.uniforms.uFlashCol.value.set(color).lerp(new THREE.Color('#fff'), 0.25);
      }
    });
    const ms = (s: number) => (s * 1000) / this.speed;
    return { style, release: ms(T.release), impact: ms(T.impact), total: ms(T.total + (lethal ? 0.25 : 0)) };
  }

  /** Final beat: the beaten fall, the winner celebrates. */
  finish(c: Combat) {
    this.lookGoal = 0;
    for (const [x, f] of [[c.a, this.fighters.a], [c.d, this.fighters.d]] as const) {
      if (!f) continue;
      if (x.defeated) {
        f.fall();
        if (x.monster) for (let i = 0; i < 46; i++) {
          this.cue(0.1 + i * 0.02, () => this.parts.spawn({ x: f.home + (Math.random() - 0.5) * 0.8, y: Math.random() * f.height, z: 0.1 + (Math.random() - 0.5) * 0.4,
            vx: (Math.random() - 0.5) * 0.5, vy: 0.5 + Math.random() * 1.3, max: 0.8 + Math.random() * 0.8, size: 0.03 + Math.random() * 0.05, r: 1, g: 0.4 + Math.random() * 0.3, b: 0.12, drag: 0.98, swirl: 1.5 }));
        }
      } else if (c.result === 'won' || c.result === 'lost') {
        this.cue(0.45, () => f.cheer());
        this.lookGoal = f.home * 0.35;
      }
    }
  }

  private cue(t: number, run: () => void) {
    this.cues.push({ t: this.time + t, run });
  }

  private kick(shake: number, freeze: number, punch: number) {
    if (this.reducedMotion) return;
    this.shake = shake;
    this.freeze = freeze;
    this.punch = punch;
  }

  resizeTo(w: number, h: number) {
    const cam = this.camera;
    cam.aspect = w / h;
    const portrait = cam.aspect < 0.9;
    // screen height (0 = top) where the figures' middle sits, clear of the plates and the hand of cards
    const anchor = portrait ? 0.21 : h < 560 ? 0.33 : 0.37;
    cam.setViewOffset(w, h, 0, (0.5 - anchor) * h, w, h);
    this.back.uniforms.uAspect.value = cam.aspect;
    this.back.uniforms.uHorizon.value = 1 - anchor - (portrait ? 0.035 : 0.09);
  }

  /** Real time in small steps: on a slow device the fight drops frames but stays in time with its sounds. */
  advance(raw: number) {
    let left = Math.min(raw, 1.5);
    while (left > 0) {
      this.update(Math.min(left, 1 / 30));
      left -= 1 / 30;
    }
  }

  update(dt: number) {
    if (!this.active) return;
    const cv = this.view.renderer.domElement;
    if (cv.clientWidth && cv.clientHeight) this.resizeTo(cv.clientWidth, cv.clientHeight);
    this.freeze -= dt;
    const real = dt;
    dt *= this.speed * (this.freeze > 0 ? 0.04 : 1);
    this.time += dt;
    if (this.cues.length) {
      const due = this.cues.filter((q) => q.t <= this.time);
      this.cues = this.cues.filter((q) => q.t > this.time);
      due.forEach((q) => q.run());
    }
    const { a, d } = this.fighters;
    if (a && d) {
      const reach = d.home - a.home - (a.boss || d.boss ? 1.1 : 0.82);
      a.update(dt, this.time, reach);
      d.update(dt, this.time, reach);
    }
    this.fx.update(dt);
    // drifting motes or embers
    this.emberAcc += dt * (this.view.quality === 'high' ? 16 : 7);
    while (this.emberAcc > 1) {
      this.emberAcc--;
      const [r, g, b] = this.theme.ember;
      this.parts.spawn({ x: (Math.random() - 0.5) * 6, y: Math.random() * 1.2, z: -1.6 + Math.random() * 2.8, vx: 0.1, vy: 0.12 + Math.random() * 0.35, max: 2 + Math.random() * 2, size: 0.014 + Math.random() * 0.022,
        r, g, b, drag: 1, swirl: 0.4, ambient: true });
    }
    this.parts.update(dt, this.camera);
    this.flashT += real;
    const fl = this.flashT < 0.09 ? 1 : 0;
    this.back.uniforms.uFlash.value = fl;
    this.key.intensity = fl ? 0 : 4.4;
    this.hemi.intensity = fl ? 0 : 1.15;
    this.frameCamera(dt, real);
  }

  private readonly eye = new THREE.Vector3();
  private readonly look = new THREE.Vector3();
  private readonly eye2 = new THREE.Vector3();
  private readonly look2 = new THREE.Vector3();
  private frameCamera(dt: number, real: number) {
    const cam = this.camera;
    const tan = Math.tan((cam.fov * Math.PI) / 360);
    // on wide screens the side plates cover the outer fifths, so the pair must fit the middle
    const usable = cam.aspect < 0.9 ? 0.97 : cam.aspect < 1.5 ? 0.62 : 0.56;
    const boss = this.fighters.d?.boss || this.fighters.a?.boss;
    const dist = Math.max(boss ? 7.2 : 6.4, (this.spread + (cam.aspect < 0.9 ? 0.12 : 0)) / (tan * cam.aspect * usable));
    this.lookX += (this.lookGoal - this.lookX) * (1 - Math.exp(-dt * 5));
    this.punch *= Math.exp(-real * 6);
    this.shake *= Math.exp(-real * 7);
    const sway = this.reducedMotion ? 0 : Math.sin(this.time * 0.35) * 0.12;
    this.look.set(this.lookX * 0.5, 0.52, 0);
    this.eye.set(this.lookX + sway, 0.52 + dist * 0.2, dist * (1 - this.punch * 1.4));
    this.introT += dt;
    if (this.introT < this.introDur && !this.reducedMotion) {
      if (this.bossIntro) {
        // low and close on the boss, then pull back to the duel
        const k = smooth(clamp01((this.introT - 1.15) / 1.1));
        const dx = this.fighters.d!.home;
        const near = Math.max(2.6, 0.95 / (tan * Math.min(1, cam.aspect)));
        this.look2.set(dx, 0.72, 0);
        this.eye2.set(dx - 0.9 + this.introT * 0.28, 0.28, near - this.introT * 0.12);
        this.eye.lerpVectors(this.eye2, this.eye, k);
        this.look.lerpVectors(this.look2, this.look, k);
      } else {
        const k = 1 - outCubic(this.introT / this.introDur);
        this.eye.y += k * 2.4;
        this.eye.z += k * 1.6;
        this.eye.x -= k * 1.4;
      }
    }
    if (this.shake > 0.0005) {
      const t = this.flashT * 60 + this.time * 55;
      this.eye.x += Math.sin(t * 1.3) * this.shake;
      this.eye.y += Math.cos(t * 1.7) * this.shake;
    }
    cam.position.copy(this.eye);
    cam.lookAt(this.look);
    this.back.uniforms.uShift.value.set(this.eye.x * 0.012, (this.eye.y - 1.8) * 0.01);
    this.back.uniforms.uZoom.value = 1.04 + this.punch * 0.8;
  }
}
