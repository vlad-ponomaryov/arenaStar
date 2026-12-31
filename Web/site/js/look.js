// Shared look: palette of the two locations and the material patches (vertex colours, warm rim light, coloured shade).
import * as THREE from 'three';

// Everything that differs between the places. `stone` tints the wall blocks, `snow` covers whatever looks up.
export const THEMES = {
  glade: {
    sky: 0x86cdf0, sun: 0xfff0cc, sunPower: 2.75, hemiSky: 0xcfe4ff, hemiGround: 0x9fae5a, hemiPower: 1.5,
    grass: 0x86c440, grassDark: 0x68ad38, grassLight: 0xb4dc58, dirt: 0xe8c88c, dirtEdge: 0xc79a5c, far: 0x6fb23c,
    stone: [1.5, 1.45, 1.36], top: [1.75, 1.72, 1.62], snow: 0, bank: 0xc9b48e,
    bladeRoot: 0x0f5a38, bladeMid: 0x27954a, bladeTip: 0x9fe85c,
    waterDeep: 0x2b8fe0, waterLight: 0x8fe6ff,
    trees: ['pine_a', 'pine_b', 'pine_c'], fence: 'fence_stone_straight',
  },
  snow: {
    sky: 0xb7d9f3, sun: 0xffe9d2, sunPower: 2.3, hemiSky: 0xd6e8ff, hemiGround: 0x8fa6d6, hemiPower: 1.55,
    grass: 0xdfeaf8, grassDark: 0xc9dbf0, grassLight: 0xffffff, dirt: 0xd9c6ae, dirtEdge: 0xb79f88, far: 0xdfeaf8,
    stone: [1.1, 1.24, 1.5], top: [1.4, 1.5, 1.7], snow: 0.95, bank: 0xeaf3ff,
    bladeRoot: 0x1d5a6c, bladeMid: 0x3f9a9c, bladeTip: 0xe8fbff,
    waterDeep: 0x4aa3dd, waterLight: 0xdaf5ff,
    trees: ['frost_a', 'frost_b', 'frost_c'], fence: 'fence_wood_straight',
  },
  fall: {
    sky: 0x7a5f94, sun: 0xffcf94, sunPower: 2.9, hemiSky: 0xbdb8f6, hemiGround: 0x8a6a4a, hemiPower: 1.5,
    grass: 0xa0ac50, grassDark: 0x869848, grassLight: 0xc9bd5c, dirt: 0xe0b880, dirtEdge: 0xb48a5c, far: 0x8a9646,
    stone: [1.05, 0.98, 1.25], top: [1.35, 1.25, 1.55], snow: 0, bank: 0x8c7a88,
    bladeRoot: 0x7a3418, bladeMid: 0xc8601e, bladeTip: 0xffc24e,
    waterDeep: 0x2f6fae, waterLight: 0x8ed0f0,
    trees: ['fall_a', 'fall_b', 'fall_c', 'fall_d'], fence: 'fence',
  },
};
export const themeOf = (id) => (id.includes('snow') ? 'snow' : id.includes('thicket') ? 'fall' : 'glade');

export const TEAM = { ally: 0x35a7ff, enemy: 0xff4d4d, own: 0x6dff9a };

// Rim light from above and a slightly violet shade: the toy look of the concept art (Docs/Art-Spec.md), cheap enough for a phone.
export function dress(material, { rim = 0.35, rimColor = 0xfff2d8, lift = 0, snow = 0 } = {}) {
  const uniforms = { uTime: shared.time, uRim: { value: rim }, uLift: { value: lift }, uSnow: { value: snow }, uRimColor: { value: new THREE.Color(rimColor) }, uFlash: { value: 0 }, uFlashColor: { value: new THREE.Color(0xffffff) } };
  material.userData.uniforms = uniforms;
  material.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vUpN;').replace('#include <defaultnormal_vertex>', '#include <defaultnormal_vertex>\n  vUpN = inverseTransformDirection(transformedNormal, viewMatrix);');
    s.fragmentShader = s.fragmentShader
      .replace('#include <color_fragment>', '#include <color_fragment>\n  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.93, 0.97, 1.0), smoothstep(0.35, 0.75, normalize(vUpN).y) * uSnow);')
      .replace('#include <common>', '#include <common>\nuniform float uRim; uniform float uLift; uniform float uSnow; varying vec3 vUpN; uniform vec3 uRimColor; uniform float uFlash; uniform vec3 uFlashColor;')
      .replace('#include <opaque_fragment>', `
        float rimAmount = pow(1.0 - clamp(dot(normalize(vViewPosition), normal), 0.0, 1.0), 2.6) * uRim * (0.55 + 0.45 * clamp(normal.y, -1.0, 1.0));
        outgoingLight += rimAmount * uRimColor * (0.35 + diffuseColor.rgb);
        outgoingLight += diffuseColor.rgb * uLift;
        outgoingLight = mix(outgoingLight, uFlashColor, uFlash);
        #include <opaque_fragment>`);
    material.userData.shader = s;
  };
  material.customProgramCacheKey = () => 'dress';
  return material;
}

export const shared = { time: { value: 0 }, dot: { value: 5 } };

export function toy(options = {}) {
  const { rim, rimColor, lift, snow, shine = 0, ...rest } = options;
  const m = shine ? new THREE.MeshPhongMaterial({ vertexColors: true, shininess: 40, specular: new THREE.Color(shine, shine, shine), ...rest })
    : new THREE.MeshLambertMaterial({ vertexColors: true, ...rest });
  return dress(m, { rim, rimColor, lift, snow });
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
