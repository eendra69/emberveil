import * as THREE from 'three';

/** Attack looks. Each has its own silhouette, so a fight can be read without the log. */
export type StrikeStyle = 'slash' | 'heavy' | 'claw' | 'arrow' | 'fire' | 'star' | 'light' | 'thorn' | 'breath' | 'bolt';

/** Seconds from the start of a strike to contact, and to the end of the swing. */
export const STRIKE_TIMING: Record<StrikeStyle, { release: number; impact: number; total: number }> = {
  slash: { release: 0.3, impact: 0.42, total: 1.0 },
  heavy: { release: 0.42, impact: 0.56, total: 1.15 },
  claw: { release: 0.28, impact: 0.4, total: 0.95 },
  arrow: { release: 0.4, impact: 0.54, total: 1.0 },
  fire: { release: 0.42, impact: 0.68, total: 1.2 },
  star: { release: 0.5, impact: 0.6, total: 1.2 },
  light: { release: 0.42, impact: 0.62, total: 1.2 },
  thorn: { release: 0.36, impact: 0.62, total: 1.2 },
  breath: { release: 0.42, impact: 0.72, total: 1.4 },
  bolt: { release: 0.38, impact: 0.58, total: 1.1 },
};

export const isMelee = (s: StrikeStyle) => s === 'slash' || s === 'heavy' || s === 'claw';

const NOISE = /* glsl */ `
  float h31(vec3 p){ p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
  float vnoise(vec3 p){ vec3 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
    return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),
               mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z); }
  float fbm(vec3 p){ return vnoise(p)*0.55 + vnoise(p*2.1+7.3)*0.3 + vnoise(p*4.3+1.7)*0.15; }`;

const UV_VERT = /* glsl */ `
  varying vec2 vUv; varying vec3 vPos;
  void main(){ vUv = uv; vPos = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;

function material(frag: string, color: THREE.ColorRepresentation, extra: Record<string, THREE.IUniform> = {}, vert = UV_VERT) {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    uniforms: { uCol: { value: new THREE.Color(color) }, uP: { value: 0 }, uT: { value: 0 }, ...extra },
    vertexShader: vert,
    fragmentShader: `uniform vec3 uCol; uniform float uP; uniform float uT; varying vec2 vUv; varying vec3 vPos; ${NOISE} ${frag}`,
  });
}

/** Crescent: uv.x runs along the swing, uv.y from inner to outer edge. */
function arcGeometry(r0: number, r1: number, a0: number, a1: number, seg = 40) {
  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  for (let i = 0; i <= seg; i++) {
    const k = i / seg;
    const a = a0 + (a1 - a0) * k;
    const taper = Math.sin(Math.PI * Math.min(1, Math.max(0, 0.08 + k * 0.84)));
    const inner = r1 - (r1 - r0) * taper;
    pos.push(Math.cos(a) * inner, Math.sin(a) * inner, 0, Math.cos(a) * r1, Math.sin(a) * r1, 0);
    uv.push(k, 0, k, 1);
    if (i < seg) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

/** Jagged ground fissure running along +x. */
function crackGeometry() {
  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  const n = 14;
  const jag = [0, 0.05, -0.04, 0.07, -0.06, 0.03, 0.08, -0.05, 0.04, -0.07, 0.05, -0.02, 0.06, -0.04, 0];
  for (let i = 0; i <= n; i++) {
    const k = i / n;
    const w = 0.075 * Math.sin(Math.PI * Math.min(1, k * 0.9 + 0.1)) + 0.006;
    pos.push(k * 1.7 - 0.55, 0, jag[i] - w, k * 1.7 - 0.55, 0, jag[i] + w);
    uv.push(k, 0, k, 1);
    if (i < n) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

// Geometry is shared by every fight and lives as long as the page.
const GEO = {
  slash: arcGeometry(0.42, 0.98, 2.2, -0.95),
  heavy: arcGeometry(0.5, 1.3, 2.5, -0.75),
  claw: arcGeometry(0.72, 0.9, 1.7, -0.7, 24),
  crack: crackGeometry(),
  plane: new THREE.PlaneGeometry(1, 1),
  ball: new THREE.IcosahedronGeometry(1, 4),
  shaft: new THREE.CylinderGeometry(0.012, 0.012, 0.62, 6).rotateZ(-Math.PI / 2),
  tip: new THREE.ConeGeometry(0.036, 0.13, 6).rotateZ(-Math.PI / 2).translate(0.36, 0, 0),
  vane: new THREE.PlaneGeometry(0.14, 0.1).translate(-0.27, 0, 0),
  shard: new THREE.OctahedronGeometry(0.07).scale(0.5, 1.9, 0.5),
  beam: new THREE.CylinderGeometry(1, 1, 1, 20, 1, true).rotateZ(-Math.PI / 2).translate(0.5, 0, 0),
  pillar: new THREE.CylinderGeometry(0.3, 0.44, 4, 28, 1, true).translate(0, 2, 0),
  thorn: new THREE.ConeGeometry(0.085, 1, 6).translate(0, 0.5, 0),
  cone: new THREE.ConeGeometry(0.62, 1, 28, 12, true).rotateZ(Math.PI / 2).translate(0.5, 0, 0),
  ward: new THREE.CylinderGeometry(0.72, 0.72, 1.35, 28, 1, true, -0.85, 1.7).rotateY(Math.PI / 2),
};

const SLASH = /* glsl */ `
  uniform float uLen;
  void main(){
    float d = uP * (1.0 + uLen) - vUv.x;
    float trail = smoothstep(0.0, 0.03, d) * smoothstep(uLen, 0.0, d);
    float streak = 0.65 + 0.35 * vnoise(vec3(vUv.x * 5.0, vUv.y * 26.0, 1.0));
    float body = smoothstep(0.0, 0.5, vUv.y) * streak;
    float edge = smoothstep(0.72, 0.93, vUv.y);
    vec3 col = mix(uCol * 0.35, uCol * 1.5, body);
    col = mix(col, mix(uCol, vec3(1.0), 0.8) * 3.0, edge);
    gl_FragColor = vec4(col, trail * max(body * 0.8, edge));
  }`;
const CRACK = /* glsl */ `
  void main(){
    float open = smoothstep(vUv.x - 0.05, vUv.x, min(1.0, uP * 5.0));
    float c = 1.0 - abs(vUv.y - 0.5) * 2.0;
    float heat = smoothstep(0.35, 0.9, c) * (1.0 - smoothstep(0.25, 0.8, uP));
    gl_FragColor = vec4(mix(vec3(0.012), uCol * 3.0, heat), open * smoothstep(0.0, 0.3, c) * (1.0 - smoothstep(0.7, 1.0, uP)));
  }`;
const ORB = /* glsl */ `
  varying vec3 vN; varying vec3 vV;
  void main(){
    float f = fbm(vPos * 3.0 + vec3(-uT * 5.0, uT * 2.0, 0.0));
    float rim = 1.0 - abs(dot(normalize(vN + 1e-5), normalize(vV + 1e-5)));
    vec3 col = mix(mix(uCol, vec3(1.0, 0.95, 0.8), 0.6) * 1.5, uCol * 1.05, smoothstep(0.1, 0.5, rim * 0.7 + f * 0.6 - 0.08));
    col = mix(col, uCol * 0.18, smoothstep(0.72, 1.0, rim + f * 0.25));
    float a = 1.0 - smoothstep(0.75, 1.0, rim + (f - 0.5) * 0.5);
    float erode = smoothstep(uP - 0.12, uP + 0.05, f + 0.12);
    gl_FragColor = vec4(col, a * erode);
  }`;
const ORB_VERT = /* glsl */ `
  uniform float uT; varying vec2 vUv; varying vec3 vPos; varying vec3 vN; varying vec3 vV; ${NOISE}
  void main(){ vUv = uv; vPos = position; vec3 p = position * (1.0 + 0.38 * (fbm(position * 2.2 + uT * 3.0) - 0.45));
    vec4 mv = modelViewMatrix * vec4(p, 1.0); vN = normalMatrix * normal; vV = -mv.xyz; gl_Position = projectionMatrix * mv; }`;
const TRAIL = /* glsl */ `
  void main(){
    float c = 1.0 - abs(vUv.y - 0.5) * 2.0;
    float k = vUv.x * vUv.x;
    float n = 0.6 + 0.4 * vnoise(vec3(vUv.x * 7.0 + uT * 14.0, vUv.y * 5.0, 0.0));
    gl_FragColor = vec4(mix(uCol * 1.2, vec3(1.0) * 2.4, smoothstep(0.75, 1.0, c * k)), smoothstep(0.0, 0.7, c) * k * n * (1.0 - uP));
  }`;
const GLINT = /* glsl */ `
  void main(){
    vec2 p = (vUv - 0.5) * 2.0; float r = length(p);
    float star = 0.012 / (abs(p.x) * abs(p.y) + 0.012);
    float a = star * smoothstep(1.0, 0.1, r) + smoothstep(0.35, 0.0, r);
    gl_FragColor = vec4(mix(uCol * 1.4, vec3(1.8), smoothstep(0.3, 0.0, r)), clamp(a, 0.0, 1.0) * (1.0 - uP));
  }`;
const SHOCK = /* glsl */ `
  void main(){
    float r = length(vUv - 0.5) * 2.0; float ang = atan(vUv.y - 0.5, vUv.x - 0.5);
    float w = mix(0.05, 0.3, uP);
    float n = vnoise(vec3(cos(ang) * 4.0, sin(ang) * 4.0, uP * 2.0));
    float ring = smoothstep(uP - w, uP - 0.01, r + n * 0.06) * smoothstep(uP + 0.015, uP, r);
    gl_FragColor = vec4(uCol * 1.6, ring * (1.0 - uP) * (0.5 + 0.5 * n));
  }`;
const BEAM = /* glsl */ `
  void main(){
    float n = fbm(vec3(vPos.x * 3.0 - uT * 9.0, vUv.x * 9.0, uT));
    float fade = 1.0 - smoothstep(0.35, 1.0, uP);
    gl_FragColor = vec4(mix(uCol * 1.4, vec3(1.8), smoothstep(0.45, 0.7, n)), (0.45 + 0.55 * n) * fade);
  }`;
const PILLAR = /* glsl */ `
  void main(){
    float down = smoothstep(1.0 - uP * 6.0 - 0.12, 1.0 - uP * 6.0, vUv.y);
    float rays = 0.35 + 0.65 * smoothstep(0.35, 0.75, vnoise(vec3(vUv.x * 26.0, vUv.y * 1.2 + uT * 1.5, 3.0)));
    float fade = 1.0 - smoothstep(0.4, 1.0, uP);
    vec3 col = mix(uCol * 0.9, vec3(1.0, 0.94, 0.76) * 1.25, rays * (1.0 - vUv.y * 0.6));
    gl_FragColor = vec4(col, down * rays * fade * (1.0 - vUv.y * 0.75) * 0.5);
  }`;
const BREATH = /* glsl */ `
  void main(){
    float along = 1.0 - vUv.y;
    float n = fbm(vec3(vUv.x * 9.0, along * 3.5 - uT * 7.0, uT * 1.4));
    float head = smoothstep(along - 0.12, along, uP * 3.2);
    float far = smoothstep(0.55, 1.0, along);
    float body = smoothstep(0.3 + along * 0.16, 0.62 + along * 0.1, n + 0.12 - far * 0.42);
    float fade = 1.0 - smoothstep(0.62, 1.0, uP);
    vec3 col = mix(vec3(0.22, 0.02, 0.01), uCol * 1.7, smoothstep(0.32, 0.55, n));
    col = mix(col, vec3(1.7, 1.25, 0.6), smoothstep(0.58, 0.76, n) * (1.0 - along * 0.6));
    gl_FragColor = vec4(col, head * body * fade);
  }`;
const WARD = /* glsl */ `
  float hex(vec2 p){ p = abs(p); return max(dot(p, vec2(0.5, 0.866)), p.x); }
  void main(){
    vec2 p = vec2(vUv.x * 7.0, vUv.y * 7.6); vec2 s = vec2(1.0, 1.732);
    vec2 a = mod(p, s) - s * 0.5; vec2 b = mod(p - s * 0.5, s) - s * 0.5;
    vec2 g = dot(a, a) < dot(b, b) ? a : b;
    float line = smoothstep(0.4, 0.49, hex(g));
    float hit = length((vUv - vec2(0.5, 0.45)) * vec2(1.3, 1.0));
    float ripple = smoothstep(0.12, 0.0, abs(hit - uP * 0.9));
    float edge = smoothstep(0.0, 0.14, vUv.x) * smoothstep(1.0, 0.86, vUv.x) * smoothstep(0.0, 0.1, vUv.y) * smoothstep(1.0, 0.8, vUv.y);
    vec3 col = uCol * (0.5 + line * 1.4) + vec3(1.6) * ripple;
    gl_FragColor = vec4(col, (0.16 + line * 0.6 + ripple * 0.8) * edge * (1.0 - smoothstep(0.45, 1.0, uP)));
  }`;

export interface Emit {
  (p: { x: number; y: number; z: number; vx?: number; vy?: number; vz?: number; max?: number; size?: number; r?: number; g?: number; b?: number; drag?: number; grav?: number; swirl?: number }): void;
}

interface Live {
  t: number;
  dur: number;
  obj: THREE.Object3D;
  mats: THREE.Material[];
  step: (k: number, t: number, dt: number) => void;
}

const rnd = (a: number, b: number) => a + Math.random() * (b - a);
const outCubic = (k: number) => 1 - Math.pow(1 - k, 3);

/** Short-lived strike effects. Each frees its materials when it ends; geometry is shared. */
export class DuelFx {
  private live: Live[] = [];
  readonly light = new THREE.PointLight('#ffffff', 0, 6, 1.6);
  private lightPeak = 0;
  private lightT = 1;

  constructor(private readonly scene: THREE.Object3D, private readonly emit: Emit) {
    scene.add(this.light);
  }

  private add(obj: THREE.Object3D, dur: number, mats: THREE.Material[], step: Live['step']) {
    this.scene.add(obj);
    step(0, 0, 0);
    this.live.push({ t: 0, dur, obj, mats, step });
  }

  clear() {
    for (const l of this.live) this.drop(l);
    this.live = [];
    this.light.intensity = 0;
    this.lightT = 1;
  }

  private drop(l: Live) {
    this.scene.remove(l.obj);
    l.mats.forEach((m) => m.dispose());
    l.obj.traverse((o) => (o as THREE.InstancedMesh).isInstancedMesh && (o as THREE.InstancedMesh).dispose());
  }

  update(dt: number) {
    this.live = this.live.filter((l) => {
      l.t += dt;
      l.step(Math.min(1, l.t / l.dur), l.t, dt);
      if (l.t < l.dur) return true;
      this.drop(l);
      return false;
    });
    if (this.lightT < 1) {
      this.lightT = Math.min(1, this.lightT + dt / 0.5);
      this.light.intensity = this.lightPeak * Math.pow(1 - this.lightT, 2);
    }
  }

  pulse(at: THREE.Vector3, color: THREE.ColorRepresentation, peak: number) {
    this.light.color.set(color);
    this.light.position.copy(at);
    this.light.position.z += 0.6;
    this.lightPeak = peak;
    this.lightT = 0;
  }

  private shaderMesh(geo: THREE.BufferGeometry, frag: string, color: THREE.ColorRepresentation, extra?: Record<string, THREE.IUniform>, vert?: string) {
    const mat = material(frag, color, extra, vert);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.renderOrder = 6;
    mesh.frustumCulled = false;
    return { mesh, mat, u: mat.uniforms };
  }

  /** Energy gathering on the attacker before a ranged release. */
  gather(at: THREE.Vector3, color: string, dur: number) {
    const c = new THREE.Color(color);
    const { mesh, mat, u } = this.shaderMesh(GEO.ball, ORB, color, {}, ORB_VERT);
    mesh.position.copy(at);
    let acc = 0;
    this.add(mesh, dur, [mat], (k, t, dt) => {
      u.uT.value = t;
      // swell, then a brief dip right before release
      mesh.scale.setScalar(0.02 + 0.13 * outCubic(k) * (k > 0.85 ? 1 - (k - 0.85) * 4 : 1));
      acc += dt * 90;
      while (acc > 1) {
        acc--;
        const a = rnd(0, 6.28);
        const r = rnd(0.35, 0.6);
        const x = Math.cos(a) * r;
        const y = Math.sin(a) * r;
        this.emit({ x: at.x + x, y: at.y + y, z: at.z + rnd(-0.2, 0.2), vx: -x * 3.4, vy: -y * 3.4, max: 0.28, size: 0.05, r: c.r + 0.2, g: c.g + 0.2, b: c.b + 0.2, drag: 1 });
      }
    });
  }

  /** The travelling or swinging part; `flight` is the time from release to contact. */
  release(style: StrikeStyle, from: THREE.Vector3, to: THREE.Vector3, dir: number, color: string, flight: number) {
    const c = new THREE.Color(color);
    switch (style) {
      case 'slash':
      case 'heavy': {
        const { mesh, mat, u } = this.shaderMesh(GEO[style], SLASH, color, { uLen: { value: style === 'heavy' ? 0.75 : 0.6 } });
        const s = style === 'heavy' ? 1 : 0.95;
        mesh.position.set(to.x - dir * 0.62, to.y + 0.02, to.z + 0.32);
        mesh.scale.set(dir * s, s, s);
        mesh.rotation.set(-0.25, dir * 0.35, 0);
        this.add(mesh, flight * 4, [mat], (k) => (u.uP.value = 0.1 + 0.9 * (1 - Math.pow(1 - k, 1.7))));
        break;
      }
      case 'claw': {
        const g = new THREE.Group();
        const parts = [0, 1, 2].map((i) => {
          const p = this.shaderMesh(GEO.claw, SLASH, color, { uLen: { value: 0.8 } });
          p.mesh.position.set(-0.13 * i, 0.12 * (1 - i), 0.02 * i);
          g.add(p.mesh);
          return p;
        });
        g.position.set(to.x - dir * 0.5, to.y, to.z + 0.32);
        g.scale.set(dir, 1, 1);
        this.add(g, flight * 3.6, parts.map((p) => p.mat), (k) => parts.forEach((p, i) => (p.u.uP.value = outCubic(Math.max(0, Math.min(1, k * 1.25 - i * 0.1))))));
        break;
      }
      case 'arrow': {
        const g = new THREE.Group();
        const wood = new THREE.MeshStandardMaterial({ color: '#6b4a2c', roughness: 0.6 });
        const steel = new THREE.MeshStandardMaterial({ color: '#dfe6ee', roughness: 0.25, metalness: 0.7, emissive: c, emissiveIntensity: 0.8 });
        const vane = new THREE.MeshStandardMaterial({ color: c, side: THREE.DoubleSide, roughness: 0.8 });
        const v2 = new THREE.Mesh(GEO.vane, vane);
        v2.rotation.x = Math.PI / 2;
        const trail = this.shaderMesh(GEO.plane, TRAIL, color);
        trail.mesh.scale.set(1.5, 0.09, 1);
        trail.mesh.position.x = -0.95;
        g.add(new THREE.Mesh(GEO.shaft, wood), new THREE.Mesh(GEO.tip, steel), new THREE.Mesh(GEO.vane, vane), v2, trail.mesh);
        const a = from.clone();
        const b = to.clone().add(new THREE.Vector3(-dir * 0.12, 0, 0.1));
        g.rotation.y = dir > 0 ? 0 : Math.PI;
        // flies, then stays stuck and quivers
        this.add(g, flight + 0.75, [wood, steel, vane, trail.mat], (_k, t) => {
          const k = Math.min(1, t / flight);
          g.position.lerpVectors(a, b, k);
          g.position.y += Math.sin(k * Math.PI) * 0.05;
          const q = Math.max(0, t - flight);
          g.rotation.z = q > 0 ? Math.sin(q * 70) * 0.09 * Math.exp(-q * 9) : 0;
          trail.u.uP.value = Math.min(1, q * 6);
          g.scale.setScalar(1 - Math.max(0, (q - 0.55) / 0.2));
        });
        break;
      }
      case 'fire':
      case 'bolt': {
        const orb = this.shaderMesh(GEO.ball, ORB, color, {}, ORB_VERT);
        const tail = this.shaderMesh(GEO.plane, TRAIL, color);
        const g = new THREE.Group();
        const r = style === 'fire' ? 0.2 : 0.13;
        orb.mesh.scale.setScalar(r);
        tail.mesh.scale.set(r * 6, r * 1.9, 1);
        tail.mesh.position.x = -r * 2.6;
        g.add(tail.mesh, orb.mesh);
        g.rotation.y = dir > 0 ? 0 : Math.PI;
        let acc = 0;
        this.add(g, flight, [orb.mat, tail.mat], (k, t, dt) => {
          g.position.lerpVectors(from, to, k * k * 0.5 + k * 0.5);
          g.position.y += Math.sin(k * Math.PI) * (style === 'fire' ? 0.28 : 0.08);
          orb.u.uT.value = tail.u.uT.value = t;
          acc += dt * 150;
          while (acc > 1) {
            acc--;
            this.emit({ x: g.position.x, y: g.position.y + rnd(-0.1, 0.1), z: g.position.z + rnd(-0.1, 0.1), vx: -dir * rnd(0.2, 1.2), vy: rnd(-0.1, 0.8), max: rnd(0.25, 0.6), size: rnd(0.04, 0.1),
              r: c.r * 1.2, g: c.g * 0.9, b: c.b * 0.9, drag: 0.95 });
          }
        });
        break;
      }
      case 'star': {
        const beam = this.shaderMesh(GEO.beam, BEAM, color);
        const len = from.distanceTo(to) + 0.1;
        beam.mesh.position.copy(from);
        beam.mesh.rotation.y = dir > 0 ? 0 : Math.PI;
        const shards = new THREE.MeshStandardMaterial({ color: '#ffffff', emissive: c, emissiveIntensity: 2.4, roughness: 0.2 });
        const g = new THREE.Group();
        const bits = Array.from({ length: 5 }, () => new THREE.Mesh(GEO.shard, shards));
        g.add(beam.mesh, ...bits);
        this.add(g, flight + 0.5, [beam.mat, shards], (k, t) => {
          beam.u.uP.value = k;
          beam.u.uT.value = t;
          const w = 0.075 * (1 - k * 0.75);
          beam.mesh.scale.set(len * Math.min(1, t / flight), w, w);
          bits.forEach((b, i) => {
            const a = (i / 5) * 6.283 + t * 7;
            const kk = Math.min(1, (t / flight) * 0.9 + i * 0.03);
            b.position.lerpVectors(from, to, kk);
            b.position.y += Math.cos(a) * 0.2 * (1 - k);
            b.position.z += Math.sin(a) * 0.2 * (1 - k);
            b.rotation.z = -dir * 1.57;
            b.scale.setScalar(Math.max(0.001, 1 - k * 1.3));
          });
        });
        break;
      }
      case 'light': {
        const p = this.shaderMesh(GEO.pillar, PILLAR, color);
        p.mesh.position.set(to.x, 0, to.z);
        this.add(p.mesh, flight + 0.75, [p.mat], (k, t) => {
          p.u.uP.value = k;
          p.u.uT.value = t;
          const w = 1 - Math.max(0, k - 0.45) * 1.2;
          p.mesh.scale.set(w, 1, w);
          if (Math.random() < 0.7) this.emit({ x: to.x + rnd(-0.35, 0.35), y: rnd(0.8, 2.2), z: to.z + rnd(-0.3, 0.3), vy: -rnd(1.5, 3), max: 0.5, size: 0.05, r: 1, g: 0.92, b: 0.6, drag: 1 });
        });
        break;
      }
      case 'thorn': {
        const n = 13;
        const mat = new THREE.MeshStandardMaterial({ color: '#3f5a2a', emissive: c, emissiveIntensity: 0.07, roughness: 0.8, flatShading: true });
        const inst = new THREE.InstancedMesh(GEO.thorn, mat, n);
        inst.castShadow = true;
        inst.frustumCulled = false;
        const m = new THREE.Matrix4();
        const q = new THREE.Quaternion();
        const e = new THREE.Euler();
        const v = new THREE.Vector3();
        const s = new THREE.Vector3();
        const seeds = Array.from({ length: n }, (_, i) => ({ z: rnd(-0.22, 0.32), tilt: rnd(0.1, 0.5), roll: rnd(-0.4, 0.4), h: i > n - 5 ? rnd(0.75, 1.05) : rnd(0.25, 0.5) }));
        const x0 = from.x + dir * 0.35;
        const x1 = to.x + dir * 0.12;
        this.add(inst, flight + 0.8, [mat], (k, t) => {
          seeds.forEach((sd, i) => {
            const born = (i / n) * flight;
            const grow = Math.max(0, Math.min(1, (t - born) / 0.09));
            const sink = Math.max(0, (k - 0.72) / 0.28);
            v.set(x0 + (x1 - x0) * (i / (n - 1)), -0.02, to.z + sd.z * (0.5 + i / n));
            q.setFromEuler(e.set(sd.roll, i, -dir * sd.tilt));
            const h = sd.h * grow * (1 - sink);
            s.set(0.6 + h * 0.8, Math.max(0.001, h), 0.6 + h * 0.8);
            inst.setMatrixAt(i, m.compose(v, q, s));
          });
          inst.instanceMatrix.needsUpdate = true;
        });
        break;
      }
      case 'breath': {
        const cone = this.shaderMesh(GEO.cone, BREATH, color);
        const inner = this.shaderMesh(GEO.cone, BREATH, '#ffb03a');
        const g = new THREE.Group();
        g.add(cone.mesh, inner.mesh);
        g.position.copy(from);
        g.rotation.y = dir > 0 ? 0 : Math.PI;
        const len = from.distanceTo(to) + 0.7;
        cone.mesh.scale.set(len, 1, 1);
        inner.mesh.scale.set(len * 0.85, 0.6, 0.6);
        g.rotation.z = (dir > 0 ? 1 : 1) * Math.atan2(to.y - from.y, Math.abs(to.x - from.x));
        let acc = 0;
        this.add(g, flight + 0.55, [cone.mat, inner.mat], (k, t, dt) => {
          for (const p of [cone, inner]) {
            p.u.uP.value = k;
            p.u.uT.value = t + (p === inner ? 3 : 0);
          }
          acc += dt * (k < 0.65 ? 170 : 0);
          while (acc > 1) {
            acc--;
            this.emit({ x: from.x, y: from.y, z: from.z, vx: dir * rnd(3, 5.5), vy: rnd(-1.1, 0.9), vz: rnd(-0.9, 0.9), max: rnd(0.4, 0.8), size: rnd(0.05, 0.13), r: 1, g: rnd(0.3, 0.6), b: 0.1, drag: 0.97 });
          }
        });
        break;
      }
    }
  }

  /** Contact: glint, sparks thrown along the blow, ground shock and light. */
  impact(style: StrikeStyle, at: THREE.Vector3, dir: number, color: string, power: number) {
    const c = new THREE.Color(color);
    const glint = this.shaderMesh(GEO.plane, GLINT, color);
    glint.mesh.position.set(at.x - dir * 0.1, at.y, at.z + 0.45);
    glint.mesh.rotation.z = rnd(-0.4, 0.4);
    glint.mesh.renderOrder = 8;
    this.add(glint.mesh, 0.2, [glint.mat], (k) => {
      glint.u.uP.value = k * k;
      glint.mesh.scale.setScalar((0.7 + 0.5 * power) * (0.5 + outCubic(k)));
    });
    const shock = this.shaderMesh(GEO.plane, SHOCK, color);
    shock.mesh.rotation.x = -Math.PI / 2;
    shock.mesh.position.set(at.x, 0.03, at.z);
    shock.mesh.scale.setScalar(1.6 + power * 0.9);
    this.add(shock.mesh, 0.55, [shock.mat], (k) => (shock.u.uP.value = outCubic(k)));
    const n = Math.round(26 + power * 22);
    for (let i = 0; i < n; i++) {
      const s = rnd(1.4, 5.2);
      this.emit({ x: at.x, y: at.y + rnd(-0.12, 0.12), z: at.z + 0.2, vx: dir * s * rnd(0.3, 1), vy: rnd(-0.6, 3.2), vz: rnd(-1.4, 1.6), max: rnd(0.25, 0.75), size: rnd(0.025, 0.07),
        r: 0.5 + c.r, g: 0.4 + c.g * 0.8, b: 0.2 + c.b * 0.7, drag: 0.94, grav: -7 });
    }
    if (style === 'heavy') {
      const crack = this.shaderMesh(GEO.crack, CRACK, color);
      crack.mesh.position.set(at.x, 0.015, at.z + 0.25);
      crack.mesh.scale.set(dir, 1, 1.4);
      this.add(crack.mesh, 1.4, [crack.mat], (k) => (crack.u.uP.value = k));
      this.dust(at.x, at.z, 18);
    }
    if (style === 'fire') {
      const boom = this.shaderMesh(GEO.ball, ORB, color, {}, ORB_VERT);
      boom.mesh.position.copy(at);
      this.add(boom.mesh, 0.55, [boom.mat], (k, t) => {
        boom.mesh.scale.setScalar(0.2 + 0.55 * outCubic(k));
        boom.u.uP.value = 0.15 + k * 0.85;
        boom.u.uT.value = t;
      });
    }
    this.pulse(at, color, 7 + power * 6);
  }

  /** Curved shield between the target and the blow. */
  ward(at: THREE.Vector3, dir: number, color: string) {
    const w = this.shaderMesh(GEO.ward, WARD, color);
    w.mesh.position.set(at.x, 0.72, at.z);
    w.mesh.rotation.y = dir > 0 ? Math.PI - 0.45 : 0.45;
    this.add(w.mesh, 0.75, [w.mat], (k) => (w.u.uP.value = k));
    this.pulse(at, color, 9);
  }

  /** Rising shards and a ground ring when a weapon or monster power triggers. */
  power(at: THREE.Vector3, color: string) {
    const c = new THREE.Color(color);
    const mat = new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 2.2, roughness: 0.3, transparent: true });
    const g = new THREE.Group();
    const bits = Array.from({ length: 7 }, (_, i) => {
      const b = new THREE.Mesh(GEO.shard, mat);
      b.userData.a = (i / 7) * 6.283;
      b.userData.d = (i % 3) * 0.12;
      g.add(b);
      return b;
    });
    g.position.set(at.x, 0, at.z);
    this.add(g, 0.95, [mat], (k) => {
      for (const b of bits) {
        const kk = Math.max(0, Math.min(1, (k - b.userData.d) / 0.7));
        const a = b.userData.a + kk * 1.4;
        b.position.set(Math.cos(a) * 0.52, 0.1 + kk * 1.35, Math.sin(a) * 0.52);
        b.scale.setScalar(Math.max(0.001, Math.sin(kk * Math.PI) * 1.2));
      }
    });
    for (let i = 0; i < 26; i++) {
      const a = rnd(0, 6.28);
      this.emit({ x: at.x + Math.cos(a) * 0.45, y: 0.05, z: at.z + Math.sin(a) * 0.45, vy: rnd(0.8, 2.2), max: rnd(0.5, 1), size: rnd(0.03, 0.07), r: c.r + 0.2, g: c.g + 0.2, b: c.b + 0.2, drag: 0.98, swirl: 2 });
    }
    this.pulse(new THREE.Vector3(at.x, 0.3, at.z), color, 10);
  }

  dust(x: number, z: number, n: number) {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * 6.283;
      this.emit({ x, y: 0.06, z, vx: Math.cos(a) * rnd(0.6, 1.8), vy: rnd(0.1, 0.5), vz: Math.sin(a) * rnd(0.4, 1.2), max: rnd(0.4, 0.8), size: rnd(0.08, 0.17), r: 0.3, g: 0.25, b: 0.19, drag: 0.88 });
    }
  }
}
