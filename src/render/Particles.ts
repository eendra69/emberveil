import * as THREE from 'three';

export type BurstKind = 'level' | 'heal' | 'damage' | 'quest' | 'smoke' | 'teleport' | 'discovery' | 'step' | 'loot' | 'event';

const MAX = 1400;

interface P {
  x: number; y: number; z: number;
  vx: number; vy: number; vz: number;
  life: number; max: number;
  size: number;
  r: number; g: number; b: number;
  drag: number; grav: number; swirl: number;
  ambient: boolean;
}

/**
 * Soft additive point particles with per-particle colour/size/alpha.
 * One draw call for ambient embers + all event bursts.
 */
export class Particles {
  private pts: P[] = [];
  private geo = new THREE.BufferGeometry();
  private pos = new Float32Array(MAX * 3);
  private col = new Float32Array(MAX * 4);
  private siz = new Float32Array(MAX);
  private points: THREE.Points;
  private ambientDensity = 1;
  private ambientTimer = 0;

  constructor(scene: THREE.Scene) {
    this.geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    this.geo.setAttribute('aColor', new THREE.BufferAttribute(this.col, 4).setUsage(THREE.DynamicDrawUsage));
    this.geo.setAttribute('aSize', new THREE.BufferAttribute(this.siz, 1).setUsage(THREE.DynamicDrawUsage));
    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: { uScale: { value: 400 } },
      vertexShader: `
        attribute vec4 aColor; attribute float aSize; uniform float uScale; varying vec4 vColor;
        void main(){ vColor = aColor; vec4 mv = modelViewMatrix * vec4(position,1.0);
          gl_PointSize = aSize * uScale / max(0.1, -mv.z); gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `
        varying vec4 vColor;
        void main(){ vec2 d = gl_PointCoord - 0.5; float r = length(d);
          float a = smoothstep(0.5, 0.0, r); a *= a;
          float core = smoothstep(0.18, 0.0, r);
          gl_FragColor = vec4(vColor.rgb * (1.0 + core * 1.5), vColor.a * a); }`,
    });
    this.points = new THREE.Points(this.geo, mat);
    this.points.frustumCulled = false;
    this.points.renderOrder = 10;
    scene.add(this.points);
  }

  ambient(density: number) {
    this.ambientDensity = density;
  }

  private spawn(p: Partial<P> & { x: number; y: number; z: number }) {
    if (this.pts.length >= MAX) return;
    this.pts.push({
      vx: 0, vy: 0, vz: 0, life: 0, max: 1, size: 0.1, r: 1, g: 1, b: 1, drag: 0.9, grav: 0, swirl: 0, ambient: false, ...p,
    });
  }

  burst(kind: BurstKind, at: THREE.Vector3, scale = 1) {
    const rnd = (a: number, b: number) => a + Math.random() * (b - a);
    const n = (k: number) => Math.round(k * scale);
    switch (kind) {
      case 'level':
        for (let i = 0; i < n(160); i++) {
          const a = rnd(0, Math.PI * 2);
          const r = rnd(0.1, 0.6);
          this.spawn({ x: at.x + Math.cos(a) * r, y: at.y + rnd(0, 0.4), z: at.z + Math.sin(a) * r, vx: Math.cos(a) * 0.4, vy: rnd(1.5, 4.5), vz: Math.sin(a) * 0.4,
            max: rnd(1, 2.2), size: rnd(0.05, 0.14), r: 1, g: rnd(0.75, 0.95), b: 0.4, drag: 0.98, swirl: 3 });
        }
        for (let i = 0; i < n(60); i++) {
          const a = (i / n(60)) * Math.PI * 2;
          this.spawn({ x: at.x, y: at.y + 0.1, z: at.z, vx: Math.cos(a) * 4, vz: Math.sin(a) * 4, max: 0.7, size: 0.12, r: 1, g: 0.9, b: 0.6, drag: 0.9 });
        }
        break;
      case 'quest':
        for (let i = 0; i < n(120); i++) {
          const a = rnd(0, Math.PI * 2);
          const s = rnd(1, 3.5);
          this.spawn({ x: at.x, y: at.y + 0.6, z: at.z, vx: Math.cos(a) * s, vy: rnd(2, 5), vz: Math.sin(a) * s, max: rnd(1.2, 2), size: rnd(0.05, 0.12),
            r: 1, g: rnd(0.8, 1), b: rnd(0.3, 0.7), drag: 0.95, grav: -5 });
        }
        break;
      case 'heal':
        for (let i = 0; i < n(50); i++) {
          const a = rnd(0, Math.PI * 2);
          const r = rnd(0, 0.45);
          this.spawn({ x: at.x + Math.cos(a) * r, y: at.y + rnd(0, 0.3), z: at.z + Math.sin(a) * r, vy: rnd(0.6, 1.6), max: rnd(0.8, 1.5), size: rnd(0.05, 0.1),
            r: 0.45, g: 1, b: 0.55, drag: 0.98, swirl: 1.5 });
        }
        break;
      case 'damage':
        for (let i = 0; i < n(60); i++) {
          const a = rnd(0, Math.PI * 2);
          const s = rnd(1.5, 4);
          this.spawn({ x: at.x, y: at.y + 0.5, z: at.z, vx: Math.cos(a) * s, vy: rnd(0.5, 3), vz: Math.sin(a) * s, max: rnd(0.35, 0.8), size: rnd(0.04, 0.09),
            r: 1, g: rnd(0.2, 0.45), b: 0.1, drag: 0.9, grav: -6 });
        }
        break;
      case 'smoke':
        for (let i = 0; i < n(40); i++) {
          this.spawn({ x: at.x + rnd(-0.3, 0.3), y: at.y + rnd(0, 0.5), z: at.z + rnd(-0.3, 0.3), vx: rnd(-0.3, 0.3), vy: rnd(0.4, 1.2), vz: rnd(-0.3, 0.3),
            max: rnd(1, 1.8), size: rnd(0.25, 0.5), r: 0.35, g: 0.18, b: 0.3, drag: 0.97 });
        }
        break;
      case 'teleport':
        for (let i = 0; i < n(90); i++) {
          const a = rnd(0, Math.PI * 2);
          const r = rnd(0.2, 0.55);
          this.spawn({ x: at.x + Math.cos(a) * r, y: at.y + rnd(0, 1.2), z: at.z + Math.sin(a) * r, vy: rnd(0.5, 2), max: rnd(0.6, 1.2), size: rnd(0.05, 0.11),
            r: 0.45, g: 0.75, b: 1, drag: 0.97, swirl: 6 });
        }
        break;
      case 'discovery':
        for (let i = 0; i < n(50); i++) {
          const a = rnd(0, Math.PI * 2);
          this.spawn({ x: at.x, y: at.y + 0.3, z: at.z, vx: Math.cos(a) * rnd(0.5, 1.8), vy: rnd(1, 2.5), vz: Math.sin(a) * rnd(0.5, 1.8), max: rnd(0.7, 1.3),
            size: rnd(0.05, 0.1), r: 0.75, g: 0.5, b: 1, drag: 0.94, grav: -2 });
        }
        break;
      case 'loot':
        for (let i = 0; i < n(40); i++) {
          const a = rnd(0, Math.PI * 2);
          this.spawn({ x: at.x, y: at.y + 0.6, z: at.z, vx: Math.cos(a) * rnd(0.3, 1.2), vy: rnd(1.5, 3), vz: Math.sin(a) * rnd(0.3, 1.2), max: rnd(0.8, 1.4),
            size: rnd(0.05, 0.09), r: 1, g: 0.82, b: 0.35, drag: 0.95, grav: -4 });
        }
        break;
      case 'event':
        for (let i = 0; i < n(36); i++) {
          const a = rnd(0, Math.PI * 2);
          this.spawn({ x: at.x + Math.cos(a) * 0.6, y: at.y + 0.2, z: at.z + Math.sin(a) * 0.6, vy: rnd(0.4, 1.4), max: rnd(0.8, 1.4), size: rnd(0.06, 0.12),
            r: 1, g: 0.45, b: 0.2, drag: 0.97, swirl: 2 });
        }
        break;
      case 'step':
        for (let i = 0; i < n(12); i++) {
          const a = rnd(0, Math.PI * 2);
          this.spawn({ x: at.x, y: at.y + 0.02, z: at.z, vx: Math.cos(a) * 1.2, vy: rnd(0.1, 0.4), vz: Math.sin(a) * 1.2, max: rnd(0.3, 0.5), size: rnd(0.06, 0.1),
            r: 0.75, g: 0.65, b: 0.5, drag: 0.85 });
        }
        break;
    }
  }

  private spawnAmbient(dt: number) {
    this.ambientTimer += dt * 40 * this.ambientDensity;
    while (this.ambientTimer > 1) {
      this.ambientTimer -= 1;
      const r = Math.random();
      if (r < 0.55) {
        // embers rising from the volcanic south-east
        this.spawn({ x: 1.6 + Math.random() * 7, y: 0.05, z: 0.5 + Math.random() * 8, vx: (Math.random() - 0.5) * 0.2, vy: 0.3 + Math.random() * 0.6,
          vz: -0.1, max: 2 + Math.random() * 3, size: 0.03 + Math.random() * 0.05, r: 1, g: 0.35 + Math.random() * 0.3, b: 0.08, drag: 0.995, swirl: 0.4, ambient: true });
      } else if (r < 0.8) {
        // fireflies over the western forests
        this.spawn({ x: -8 + Math.random() * 7.5, y: 0.2 + Math.random() * 0.6, z: -8 + Math.random() * 8, vx: (Math.random() - 0.5) * 0.15, vy: (Math.random() - 0.5) * 0.05,
          vz: (Math.random() - 0.5) * 0.15, max: 2 + Math.random() * 2, size: 0.03 + Math.random() * 0.03, r: 0.7, g: 1, b: 0.45, drag: 0.999, swirl: 0.6, ambient: true });
      } else {
        // dust motes in the lamp light
        this.spawn({ x: (Math.random() - 0.5) * 18, y: 1 + Math.random() * 5, z: (Math.random() - 0.5) * 16, vx: (Math.random() - 0.5) * 0.05, vy: -0.02,
          vz: (Math.random() - 0.5) * 0.05, max: 4 + Math.random() * 3, size: 0.02 + Math.random() * 0.02, r: 1, g: 0.85, b: 0.6, drag: 1, ambient: true });
      }
    }
  }

  update(dt: number, camera: THREE.PerspectiveCamera) {
    this.spawnAmbient(dt);
    let w = 0;
    for (let i = 0; i < this.pts.length; i++) {
      const p = this.pts[i];
      p.life += dt;
      if (p.life >= p.max) continue;
      const d = Math.pow(p.drag, dt * 60);
      p.vx *= d;
      p.vz *= d;
      p.vy = p.vy * d + p.grav * dt;
      if (p.swirl) {
        const ang = p.swirl * dt;
        const c = Math.cos(ang);
        const s = Math.sin(ang);
        const vx = p.vx * c - p.vz * s;
        p.vz = p.vx * s + p.vz * c;
        p.vx = vx;
        if (p.ambient) {
          p.vx += Math.sin(p.life * 3 + i) * 0.002;
          p.vz += Math.cos(p.life * 2.6 + i) * 0.002;
        }
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      if (p.y < 0.02) {
        p.y = 0.02;
        p.vy *= -0.3;
      }
      this.pts[w++] = p;
    }
    this.pts.length = w;
    for (let i = 0; i < w; i++) {
      const p = this.pts[i];
      const k = p.life / p.max;
      const fade = p.ambient ? Math.sin(k * Math.PI) * (0.5 + 0.5 * Math.sin(p.life * 6 + i)) : 1 - k * k;
      this.pos[i * 3] = p.x;
      this.pos[i * 3 + 1] = p.y;
      this.pos[i * 3 + 2] = p.z;
      this.col[i * 4] = p.r;
      this.col[i * 4 + 1] = p.g;
      this.col[i * 4 + 2] = p.b;
      this.col[i * 4 + 3] = fade;
      this.siz[i] = p.size;
    }
    this.geo.setDrawRange(0, w);
    (this.geo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    (this.geo.attributes.aColor as THREE.BufferAttribute).needsUpdate = true;
    (this.geo.attributes.aSize as THREE.BufferAttribute).needsUpdate = true;
    const mat = this.points.material as THREE.ShaderMaterial;
    mat.uniforms.uScale.value = (window.innerHeight * 0.5) / Math.tan((camera.fov * Math.PI) / 360);
  }
}
