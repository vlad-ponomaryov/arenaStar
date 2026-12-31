// Shared look: palette of the two locations and the material patches (vertex colours, warm rim light, coloured shade).
import * as THREE from 'three';

export const HERO_HEIGHT = 1.75;

export const THEMES = {
  meadow: {
    sky: 0x8fd0c8, sun: 0xfff0cf, sunPower: 2.5, hemiSky: 0xcfe6ff, hemiGround: 0xb98f5c, hemiPower: 1.55,
    floor: 0xffffff, floorTexture: 'tex.sand', meadow: 0xd4f0b0, meadowTexture: 'tex.grass',
    grassRoot: 0x0f5b45, grassMid: 0x1f9a62, grassTip: 0x8ff08a,
    waterDeep: 0x2a8fd6, waterLight: 0x7fe3f5, rim: 0xb87b43, stone: 0xfff3dc, stoneSide: 0xe7a765, snow: 0,
    trees: ['env.tree_round', 'env.tree_wide', 'env.tree_tall'],
  },
  snow: {
    sky: 0xbfd8ee, sun: 0xffeedd, sunPower: 2.1, hemiSky: 0xdcebff, hemiGround: 0x9fb2d8, hemiPower: 1.75,
    floor: 0xf1f6ff, floorTexture: null, meadow: 0xeaf2ff, meadowTexture: null,
    grassRoot: 0x1c4c58, grassMid: 0x3b8b86, grassTip: 0xf4fbff,
    waterDeep: 0x58a9d8, waterLight: 0xd5f3ff, rim: 0x8a6a55, stone: 0xf7fbff, stoneSide: 0xb7a08e, snow: 1,
    trees: ['pine'],
  },
};

export const TEAM = { ally: 0x35a7ff, enemy: 0xff4d4d, own: 0x6dff9a };

// Rim light from above and a slightly violet shade: the toy look of the concept art (Docs/Art-Spec.md), cheap enough for a phone.
export function dress(material, { rim = 0.35, rimColor = 0xfff2d8, sway = 0, squash = false } = {}) {
  const uniforms = { uTime: shared.time, uRim: { value: rim }, uRimColor: { value: new THREE.Color(rimColor) }, uFlash: { value: 0 }, uFlashColor: { value: new THREE.Color(0xffffff) } };
  material.userData.uniforms = uniforms;
  material.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uRim; uniform vec3 uRimColor; uniform float uFlash; uniform vec3 uFlashColor;')
      .replace('#include <opaque_fragment>', `
        float rimAmount = pow(1.0 - clamp(dot(normalize(vViewPosition), normal), 0.0, 1.0), 2.6) * uRim * (0.55 + 0.45 * clamp(normal.y, -1.0, 1.0));
        outgoingLight += rimAmount * uRimColor * (0.35 + diffuseColor.rgb);
        outgoingLight = mix(outgoingLight, uFlashColor, uFlash);
        #include <opaque_fragment>`);
    material.userData.shader = s;
  };
  material.customProgramCacheKey = () => 'dress';
  return material;
}

export const shared = { time: { value: 0 } };

export function toy(options = {}) {
  const { rim, rimColor, shine = 0, ...rest } = options;
  const m = shine ? new THREE.MeshPhongMaterial({ vertexColors: true, shininess: 40, specular: new THREE.Color(shine, shine, shine), ...rest })
    : new THREE.MeshLambertMaterial({ vertexColors: true, ...rest });
  return dress(m, { rim, rimColor });
}

// Box with rounded edges and a vertex colour: half sizes, corner radius, colour from (x, y, z, normal).
export function roundedBox(w, h, d, r, color, segments = 2) {
  const g = new THREE.BoxGeometry(w, h, d, segments * 2 + 1, segments * 2 + 1, segments * 2 + 1);
  const p = g.attributes.position, n = g.attributes.normal, c = new Float32Array(p.count * 3);
  const half = [w / 2, h / 2, d / 2], k = segments * 2 + 1, v = new THREE.Vector3(), inner = new THREE.Vector3(), t = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    const at = [p.getX(i), p.getY(i), p.getZ(i)];
    for (let a = 0; a < 3; a++) {
      // Even grid -> all inner lines gathered in the rounded edge.
      const step = Math.round((at[a] / (2 * half[a]) + 0.5) * k);
      const edge = step <= segments ? step / segments : (k - step) / segments;
      const inside = (1 - Math.cos((edge * Math.PI) / 2)) * r;
      at[a] = step <= segments ? -half[a] + inside : half[a] - inside;
    }
    v.fromArray(at);
    inner.set(clamp(v.x, -half[0] + r, half[0] - r), clamp(v.y, -half[1] + r, half[1] - r), clamp(v.z, -half[2] + r, half[2] - r));
    const dir = v.clone().sub(inner);
    if (dir.lengthSq() > 1e-9) {
      dir.normalize();
      v.copy(inner).addScaledVector(dir, r);
      n.setXYZ(i, dir.x, dir.y, dir.z);
    }
    p.setXYZ(i, v.x, v.y, v.z);
    t.set(typeof color === 'function' ? color(v, dir) : color);
    c.set([t.r, t.g, t.b], i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  return g;
}

export function paint(geometry, color) {
  const p = geometry.attributes.position, c = new Float32Array(p.count * 3), t = new THREE.Color(), v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    t.set(typeof color === 'function' ? color(v) : color);
    c.set([t.r, t.g, t.b], i * 3);
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(c, 3));
  return geometry;
}

// Joins geometries that have the same attributes (position, normal, colour; uv when all have it).
export function merge(list) {
  const uv = list.every((g) => g.attributes.uv);
  const names = uv ? ['position', 'normal', 'color', 'uv'] : ['position', 'normal', 'color'];
  const out = new THREE.BufferGeometry(), index = [];
  let base = 0;
  for (const g of list) {
    const i = g.index ? g.index.array : Array.from({ length: g.attributes.position.count }, (_, k) => k);
    for (const k of i) index.push(k + base);
    base += g.attributes.position.count;
  }
  for (const n of names) {
    const size = n === 'uv' ? 2 : 3, a = new Float32Array(base * size);
    let at = 0;
    for (const g of list) {
      const s = g.attributes[n];
      for (let i = 0; i < s.count; i++) for (let k = 0; k < size; k++) a[at++] = s.getComponent(i, k);
    }
    out.setAttribute(n, new THREE.BufferAttribute(a, size));
  }
  out.setIndex(index);
  return out;
}

export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, k) => a + (b - a) * k;
export const smooth = (k) => k * k * (3 - 2 * k);

// Small repeatable random numbers for the scenery.
export function random(seed) {
  let s = seed >>> 0 || 1;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
