// Effects without textures: all sparks, puffs and glows are one instanced draw call, all marks on the ground another one.
import * as THREE from 'three';
import { clamp } from './look.js';

export const DOT = 0, BALL = 1, STAR = 2, RING = 3, PUFF = 4, CHIP = 5, CROSS = 6;
export const DISC = 0, TELEGRAPH = 1, CONE = 2, LANE = 3, SHADOW = 4, TEAM = 5, MARK = 6;
const MAX = 700, MAX_MARKS = 220, C = new THREE.Color();

const quads = (count, extra) => {
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  const at = {};
  for (const [name, size] of Object.entries(extra)) {
    at[name] = new THREE.InstancedBufferAttribute(new Float32Array(count * size), size).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute(name, at[name]);
  }
  return [g, at];
};
const blend = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor };

export class Effects {
  constructor(scene) {
    this.live = [];
    this.now = [];
    this.real = { value: 0 }; // 1 = sparks and smoke instead of stars and puffs, 2 = printed comic shapes
    const [g, at] = quads(MAX, { iAt: 4, iColor: 4, iForm: 4 });
    this.at = at;
    this.sprites = new THREE.Mesh(g, new THREE.ShaderMaterial({
      ...blend, uniforms: { uReal: this.real },
      vertexShader: `attribute vec4 iAt; attribute vec4 iColor; attribute vec4 iForm; varying vec2 vUv; varying vec4 vColor; varying vec4 vForm;
        void main() { vUv = position.xy; vColor = iColor; vForm = iForm; float s = sin(iForm.y), c = cos(iForm.y);
          vec4 v = viewMatrix * vec4(iAt.xyz, 1.0); v.xy += mat2(c, s, -s, c) * position.xy * iAt.w * vec2(1.0, iForm.w); gl_Position = projectionMatrix * v; }`,
      fragmentShader: `varying vec2 vUv; varying vec4 vColor; varying vec4 vForm; uniform float uReal;
        void main() { float d = length(vUv), a = 0.0; vec3 c = vColor.rgb; float k = vForm.x, more = vForm.z;
          bool real = uReal > 0.5 && uReal < 1.5;
          if (real && k > 1.5 && k < 2.5) { vec2 q = abs(vUv) + 0.02; float f = pow(clamp(1.0 - d, 0.0, 1.0), 2.0); a = f * clamp(0.028 / (q.x * q.y + 0.012), 0.0, 1.0); c = mix(c, vec3(1.0), 0.6 * f); more = 0.9; }
          else if (real && k > 3.5 && k < 4.5) { a = pow(clamp(1.0 - d, 0.0, 1.0), 1.3) * 0.5; c *= vec3(0.62, 0.58, 0.6); }
          else if (real && k > 0.5 && k < 1.5) { a = pow(clamp(1.0 - d, 0.0, 1.0), 1.2); c = mix(c, vec3(1.0), 0.7 * pow(clamp(1.0 - d, 0.0, 1.0), 3.0)); more = 0.8; }
          else
          if (k < 0.5) a = pow(clamp(1.0 - d, 0.0, 1.0), 1.7);
          else if (k < 1.5) { a = 1.0 - smoothstep(0.86, 0.98, d); c = mix(c, vec3(1.0), 0.75 * (1.0 - smoothstep(0.1, 0.42, length(vUv - vec2(-0.28, 0.32))))); c *= 1.0 - 0.3 * smoothstep(0.55, 0.95, d); }
          else if (k < 2.5) { float t = atan(vUv.x, vUv.y); float r = 0.42 + 0.5 * pow(abs(cos(t * 2.5)), 2.2); a = 1.0 - smoothstep(r - 0.1, r, d); c = mix(c, vec3(1.0), 0.5 * (1.0 - smoothstep(0.0, 0.5, d))); }
          else if (k < 3.5) a = smoothstep(0.62, 0.8, d) * (1.0 - smoothstep(0.88, 1.0, d));
          else if (k < 4.5) { a = 1.0 - smoothstep(0.8, 0.95, d); c *= 0.82 + 0.25 * clamp(vUv.y + 0.4, 0.0, 1.0); }
          else if (k < 5.5) { vec2 q = abs(vUv); a = 1.0 - smoothstep(0.62, 0.74, max(q.x, q.y)); c *= 0.85 + 0.25 * step(0.0, vUv.y); }
          else { float r = 0.09 / (abs(vUv.x) + 0.06) * 0.09 / (abs(vUv.y) + 0.06); a = clamp(r * 1.4, 0.0, 1.0) * (1.0 - smoothstep(0.6, 1.0, d)); }
          a *= vColor.a; if (a < 0.004) discard;
          gl_FragColor = vec4(c, 1.0);
          #include <colorspace_fragment>
          gl_FragColor = vec4(gl_FragColor.rgb * a, a * (1.0 - more)); }`,
    }));
    const [m, mat] = quads(MAX_MARKS, { iAt: 4, iColor: 4, iForm: 4 });
    this.mat = mat;
    this.marks = new THREE.Mesh(m, new THREE.ShaderMaterial({
      ...blend,
      vertexShader: `attribute vec4 iAt; attribute vec4 iColor; attribute vec4 iForm; varying vec2 vUv; varying vec4 vColor; varying vec4 vForm; varying vec2 vSize;
        void main() { vUv = position.xy; vColor = iColor; vForm = iForm; vSize = iAt.zw; float s = sin(iForm.y), c = cos(iForm.y); vec2 p = position.xy * iAt.zw; p = mat2(c, s, -s, c) * p;
          gl_Position = projectionMatrix * viewMatrix * vec4(iAt.x + p.x, 0.045, iAt.y - p.y, 1.0); }`,
      fragmentShader: `varying vec2 vUv; varying vec4 vColor; varying vec4 vForm; varying vec2 vSize;
        void main() { float d = length(vUv), a = 0.0; vec3 c = vColor.rgb; float k = vForm.x; float w = 0.07 / max(vSize.x, 0.2);
          float edge = 1.0 - smoothstep(0.985, 1.0, d);
          if (k < 0.5) a = edge * mix(0.3, 1.0, smoothstep(1.0 - w * 1.6, 1.0 - w, d));
          else if (k < 1.5) { float fill = 1.0 - smoothstep(vForm.z - 0.02, vForm.z, d); a = edge * max(0.2 + 0.35 * fill, smoothstep(1.0 - w * 1.6, 1.0 - w, d)); }
          else if (k < 2.5) { float t = abs(atan(vUv.x, vUv.y)); float side = (vForm.z - t) * d * vSize.x; a = edge * step(t, vForm.z) * max(0.3, max(smoothstep(1.0 - w * 1.6, 1.0 - w, d), 1.0 - smoothstep(0.03, 0.07, side))); }
          else if (k < 3.5) { float along = vUv.y * 0.5 + 0.5; float side = (1.0 - abs(vUv.x)) * vSize.x; a = max(0.32, 1.0 - smoothstep(0.03, 0.06, side)) * smoothstep(0.0, 0.18, along); float tip = (1.0 - along) * vSize.y * 2.0; a = max(a, 0.9 * (1.0 - smoothstep(0.04, 0.09, tip))); }
          else if (k < 4.5) a = pow(clamp(1.0 - d, 0.0, 1.0), 0.8);
          else if (k < 5.5) { float r = smoothstep(0.7, 0.76, d) * edge; a = max(r, 0.2 * edge); c = mix(c, vec3(1.0), 0.35 * smoothstep(0.9, 0.97, d)); }
          else { float t = atan(vUv.x, vUv.y) + vForm.z; float gap = smoothstep(0.25, 0.35, abs(sin(t * 2.0))); a = smoothstep(0.72, 0.78, d) * edge * gap; }
          a *= vColor.a; if (a < 0.004) discard;
          gl_FragColor = vec4(c, 1.0);
          #include <colorspace_fragment>
          gl_FragColor = vec4(gl_FragColor.rgb * a, a); }`,
    }));
    this.sprites.frustumCulled = this.marks.frustumCulled = false;
    this.sprites.renderOrder = 5;
    this.marks.renderOrder = 1;
    scene.add(this.sprites, this.marks);
    this.markCount = 0;
    this.quality = 1;
  }

  // One particle: position in world units, colour as hex; size grows or shrinks to `end`.
  emit(p) {
    if (this.live.length >= MAX - 120) this.live.shift();
    this.live.push({ x: 0, y: 0.6, z: 0, vx: 0, vy: 0, vz: 0, life: 0.5, size: 0.2, end: 0, color: 0xffffff, alpha: 1, kind: DOT, gravity: 0, drag: 0, turn: Math.random() * 6.28, spin: 0, add: 0, stretch: 1, age: 0, ...p });
  }

  // A round spray: count, speed and the look shared by all.
  burst(x, y, z, count, speed, p = {}) {
    for (let i = 0, n = Math.ceil(count * this.quality); i < n; i++) {
      const a = Math.random() * 6.283, up = Math.random(), s = speed * (0.45 + Math.random() * 0.75);
      this.emit({ x, y, z, vx: Math.cos(a) * s, vz: Math.sin(a) * s, vy: s * up * (p.up ?? 0.8), drag: 3, spin: (Math.random() - 0.5) * 12, ...p, life: (p.life ?? 0.45) * (0.7 + Math.random() * 0.6), size: (p.size ?? 0.16) * (0.7 + Math.random() * 0.6), color: Array.isArray(p.color) ? p.color[i % p.color.length] : p.color });
    }
  }

  // Drawn for this frame only.
  glow(x, y, z, size, color, alpha = 1, kind = DOT, add = 1, turn = 0, stretch = 1) { this.now.push([x, y, z, size, color, alpha, kind, turn, add, stretch]); }

  mark(kind, x, y, half, color, alpha = 1, turn = 0, value = 0, halfY = half) {
    if (this.markCount >= MAX_MARKS) return;
    const i = this.markCount++;
    C.set(color);
    this.mat.iAt.setXYZW(i, x, -y, half, halfY);
    this.mat.iColor.setXYZW(i, C.r, C.g, C.b, alpha);
    this.mat.iForm.setXYZW(i, kind, turn, value, 0);
  }

  begin() { this.markCount = 0; this.now.length = 0; }

  end(dt) {
    let n = 0;
    const put = (x, y, z, size, color, alpha, kind, turn, add, stretch) => {
      if (n >= MAX) return;
      C.set(color);
      this.at.iAt.setXYZW(n, x, y, z, size);
      this.at.iColor.setXYZW(n, C.r, C.g, C.b, alpha);
      this.at.iForm.setXYZW(n++, kind, turn, add, stretch);
    };
    for (let i = this.live.length - 1; i >= 0; i--) {
      const p = this.live[i];
      p.age += dt;
      if (p.age >= p.life) { this.live.splice(i, 1); continue; }
      const k = p.age / p.life, slow = Math.exp(-p.drag * dt);
      p.vx *= slow; p.vz *= slow; p.vy = p.vy * slow - p.gravity * dt;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.turn += p.spin * dt;
      if (p.y < 0.06) { p.y = 0.06; p.vy = Math.abs(p.vy) * 0.35; }
      put(p.x, p.y, p.z, p.size + (p.end - p.size) * k, p.color, p.alpha * clamp((1 - k) * 2.2, 0, 1), p.kind, p.turn, p.add, p.stretch);
    }
    for (const g of this.now) put(...g);
    this.sprites.geometry.instanceCount = n;
    this.marks.geometry.instanceCount = this.markCount;
    for (const set of [this.at, this.mat]) for (const a of Object.values(set)) a.needsUpdate = true;
  }

  clear() { this.live.length = 0; }
}
