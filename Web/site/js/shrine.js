// Menu scene of the grown-up styles: a fighter on a carved dais among ruins at dusk.
import * as THREE from 'three';
import { Batch, Realm, groundMaterial } from './realm.js';
import { painted, ink } from './paint.js';
import { shared, random } from './look.js';
import { DOT, PUFF } from './fx.js';

export function makeShrine(assets, style) {
  const g = new THREE.Group(), comic = style.shade === 'comic', t = style.places.glade, b = new Batch(assets, 200), leaf = new Batch(assets, 200), r = random(9);
  const sky = new THREE.Mesh(new THREE.PlaneGeometry(130, 60), new THREE.ShaderMaterial({
    depthWrite: false, uniforms: { uTime: shared.time },
    vertexShader: 'varying vec2 vAt; void main() { vAt = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `varying vec2 vAt; uniform float uTime;
      float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
      float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y); }
      float ridge(float x, float s, float k) { return noise(vec2(x * s, k)) * 0.6 + noise(vec2(x * s * 2.7, k + 3.0)) * 0.28 + noise(vec2(x * s * 7.0, k + 5.0)) * 0.12; }
      void main() { float h = vAt.y; vec2 p = vec2((vAt.x - 0.5) * 2.0, h);
        ${comic ? `vec3 c = mix(vec3(1.0, 0.82, 0.35), vec3(0.16, 0.62, 0.86), smoothstep(0.42, 0.75, h)); float ray = step(0.5, fract(atan(p.x, h - 0.4) * 5.0 + 0.25)); c = mix(c, vec3(1.0, 0.95, 0.7), ray * 0.28);
        float m1 = 0.45 + ridge(p.x, 5.0, 1.0) * 0.13, m2 = 0.42 + ridge(p.x, 8.0, 9.0) * 0.1; c = mix(c, vec3(0.2, 0.42, 0.62), step(h, m1)); c = mix(c, vec3(0.12, 0.26, 0.4), step(h, m2));`
        : `vec3 c = mix(vec3(0.62, 0.2, 0.06), vec3(0.13, 0.06, 0.16), smoothstep(0.43, 0.54, h)); c = mix(c, vec3(0.012, 0.022, 0.06), smoothstep(0.48, 0.7, h));
        float sun = length((p - vec2(0.05, 0.5)) * vec2(1.6, 1.3)); c += vec3(1.0, 0.55, 0.2) * exp(-sun * 8.0) * 0.8;
        float cl = noise(vec2(p.x * 5.0 + uTime * 0.012, h * 26.0)) * 0.6 + noise(vec2(p.x * 11.0 - uTime * 0.02, h * 50.0)) * 0.4; c += vec3(0.5, 0.16, 0.08) * smoothstep(0.52, 0.85, cl) * smoothstep(0.75, 0.48, h) * 0.5;
        float m1 = 0.45 + ridge(p.x, 5.0, 1.0) * 0.12, m2 = 0.43 + ridge(p.x, 9.0, 9.0) * 0.085; c = mix(c, vec3(0.07, 0.04, 0.1), smoothstep(m1 + 0.003, m1, h)); c = mix(c, vec3(0.03, 0.025, 0.06), smoothstep(m2 + 0.003, m2, h));`}
        gl_FragColor = vec4(c, 1.0);
        #include <colorspace_fragment>
      }` }));
  sky.position.set(0, 1, -52);
  g.add(sky);
  // Paved round the dais and along a road into the town, grass elsewhere.
  const n0 = 64, dots = new Uint8Array(n0 * n0 * 4);
  for (let j = 0; j < n0; j++) for (let i = 0; i < n0; i++) { const x = ((i + 0.5) / n0) * 40 - 20, y = ((j + 0.5) / n0) * 40 - 6, d = Math.hypot(x, y), k = Math.max(1 - (d - 2.6) / 2, 1 - (Math.abs(x + Math.sin(y * 0.3) * 0.7) - 1.1) / 1.3, 0); dots.set([255 * Math.min(1, k), d < 2.5 ? 90 : 0, 0, 255], (j * n0 + i) * 4); }
  const mask = new THREE.DataTexture(dots, n0, n0);
  mask.magFilter = mask.minFilter = THREE.LinearFilter;
  mask.needsUpdate = true;
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(90, 60).rotateX(-Math.PI / 2).translate(0, 0, -16), groundMaterial({ turf: assets.texture('lt.turf.tex', true), flag: assets.texture('lt.flag.tex', true), mask, area: [-20, -6, 40, 40], size: [1, 1], theme: t, comic }));
  ground.receiveShadow = true;
  g.add(ground);
  // Dais: three steps of cut stone with a glowing ring.
  const o = b.cell(0, 0), n = 36, cap = t.cap, dim = cap.map((v) => v * 0.55), glow = comic ? [0.2, 0.9, 1.2] : [0.5, 1.9, 2.8];
  const ring = (r0, h0, r1, h1, c0, c1, tile = 'trim') => { for (let k = 0; k < n; k++) { const a = (k / n) * 6.2832, c = ((k + 1) / n) * 6.2832, u = (k % 6) / 6, q = 1 / 6; b.quad(o, [[Math.cos(c) * r0, h0, Math.sin(c) * r0], [Math.cos(a) * r0, h0, Math.sin(a) * r0], [Math.cos(a) * r1, h1, Math.sin(a) * r1], [Math.cos(c) * r1, h1, Math.sin(c) * r1]], [[u + q, 0.54], [u, 0.54], [u, 0.36], [u + q, 0.36]], tile, [c0, c0, c1, c1]); } };
  ring(2.15, 0, 2.12, 0.1, dim, cap); ring(2.12, 0.1, 1.72, 0.1, cap, cap); ring(1.72, 0.1, 1.68, 0.2, dim, cap); ring(1.68, 0.2, 1.36, 0.2, cap, cap); ring(1.36, 0.2, 1.3, 0.2, glow, glow, 'plain'); ring(1.3, 0.2, 0.98, 0.2, cap.map((v) => v * 0.8), cap.map((v) => v * 0.9)); ring(0.98, 0.2, 0.94, 0.2, glow, glow, 'plain'); ring(0.94, 0.2, 0.001, 0.2, cap.map((v) => v * 0.9), cap);
  const tint = comic ? [1.4, 1.35, 1.25] : [1.15, 1.1, 1.05], flames = [];
  const M = (name, x, z, s, turn = 0, up = 0, c = tint) => b.add(name, x, -z, s, turn, up, c);
  M('tower', -8.2, -25, 0.85, 0.5); M('tower', 8.6, -27, 0.85, -0.5); M('home_b', -13, -30, 0.9, 0.7); M('home_c', 13.4, -31, 0.9, -0.7); M('home_a', -5.4, -36, 0.9, 0.3); M('home_b', 4.9, -38, 0.9, -0.2); M('tower', 0.2, -43, 1.25, 0);
  // Broken colonnade.
  const pillar = (x, z, h, fire) => { b.block(b, x - 0.5, -z - 0.5, [false, false, false, false], h, t.stone, t.cap, r, 1); if (fire) flames.push([x, h + 0.3, z]); };
  b.block = realmBlock;
  pillar(-2.75, -1.5, 1.15, true); pillar(2.75, -1.5, 1.15, true); pillar(-3.5, -4.6, 2.5); pillar(3.5, -4.6, 1.7); pillar(-4.1, -8, 3.0); pillar(4.2, -8, 2.9);
  for (const [x, z, s] of [[-2.3, 0.6, 0.22], [2.35, 0.4, 0.26], [-3.3, -0.2, 0.34], [3.7, -0.4, 0.36], [2.6, -3.4, 0.3], [-2.4, -3.6, 0.28]]) M(['rock_a', 'rock_b', 'rock_c'][Math.floor(r() * 3)], x, z, s, r() * 6, -0.03);
  M('crate', -2.4, -2.9, 0.62, 0.4); M('chest', 2.25, -2.7, 0.8, -0.5, 0, [1.7, 1.45, 1.2]);
  const L = (name, x, z, s, c, up = 0, turn = r() * 6) => leaf.add(name, x, -z, s, turn, up, c);
  const green = (k) => { const c = new THREE.Color(t.leaf[Math.floor(r() * 3)]); return [c.r * k, c.g * k, c.b * k]; };
  for (let i = 0; i < 26; i++) { const s = i % 2 ? 1 : -1, z = -6 - r() * 22; L(t.trees[i % 4], s * (6.3 + r() * 7 - z * 0.12), z, 5 + r() * 2.5, green(1.5)); }
  for (let i = 0; i < 16; i++) { const s = i % 2 ? 1 : -1, z = 1.2 - r() * 7; L(i % 3 ? 'fern' : 'bush', s * (2.75 + r() * 1.7), z, i % 3 ? 0.4 : 0.5, i % 3 ? [0.8, 1, 0.7] : green(1.4)); }
  for (const [x, z, h] of [[-3.5, -4.05, 2.45], [4.2, -7.45, 2.8]]) L('vine_a', x, z, 0.6, green(1.6), h, 0);
  const stuff = (o2) => painted({ map: assets.texture('lt.world.tex'), look: style.shade, soft: true, cut: 0.26, side: THREE.DoubleSide, shadowSide: THREE.DoubleSide, ...o2 });
  b.build(g, stuff({ side: THREE.FrontSide, cut: 0 }), comic ? ink(0.024) : null);
  leaf.build(g, stuff({ sway: 0.01, rim: 0.1 }));
  g.userData.light = (w) => { w.scene.fog = new THREE.Fog(comic ? 0x9fd8ea : 0x241a2c, 9, comic ? 90 : 66); w.sun.intensity = comic ? 3.1 : 4.2; w.hemi.intensity = comic ? 1.7 : 1.5; };
  g.userData.frame = (w, fx) => {
    const time = shared.time.value;
    for (const [x, y, z] of flames) { w.flame(x, y, z, 1.5); fx.glow(x, y + 0.2, z, 1.5 + Math.sin(time * 9 + x) * 0.06, 0xff7a24, 0.4, DOT); }
    if (!comic) for (let i = 0; i < 26; i++) { const p = (time * 0.09 + i * 0.137) % 1; fx.glow(Math.sin(i * 2.4 + time * 0.3) * 3.6, 0.1 + p * 3.8, -2 + Math.cos(i * 1.7 + time * 0.2) * 2.4, 0.035 + (i % 3) * 0.012, i % 4 ? 0xffa050 : 0x7fd8ff, Math.sin(p * Math.PI) * 0.9, DOT); }
    fx.glow(0, 0.25, 0, 1.7, comic ? 0xffffff : 0x4fc8ff, comic ? 0.0 : 0.16, DOT);
  };
  return g;
}

// The same masonry as on the maps.

function realmBlock(b, x, y, near, top, stone, cap, r, post) { return Realm.prototype.block.call({ theme: { moss: 0.25 } }, b, x, y, near, top, stone, cap, r, post); }
