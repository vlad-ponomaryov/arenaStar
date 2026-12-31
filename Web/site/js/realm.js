// The arena of the grown-up styles: flagstone lanes in deep grass, brick ruins, real trees and a town around. Same tiles, same sizes
// as the toy map. Models and pictures: Quaternius (CC0), one shared picture, see Web/tools/legends.py.
import * as THREE from 'three';
import { ArenaMap } from './map.js';
import { painted, ink } from './paint.js';
import { shared, clamp, lerp, random } from './look.js';

const FLOOR = 0, WALL = 1, CRATE = 2, BUSH = 3, WATER = 4, BOX = 5;
const V = new THREE.Vector3(), N = new THREE.Vector3(), C = new THREE.Color(), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);

// Tiles of the shared picture (legends.py: WORLD, SUB).
const SPOT = {};
['brick', 'flag', 'trim', 'wood', 'plaster', 'tiles', 'bark', 'dark', 'rock', 'leaf', 'pine', 'twist', 'herbs', 'metal', 'extra', 'props'].forEach((k, i) => (SPOT[k] = [(i % 4) * 0.25 + 16 / 2048, Math.floor(i / 4) * 0.25 + 16 / 2048, 480 / 2048]));
SPOT.plain = [(3 * 512 + 256 + 128) / 2048, (3 * 512 + 256 + 128) / 2048, 0];

const rgb = (hex, k = 1) => { C.set(hex); return [C.r * k, C.g * k, C.b * k]; };

export const REALMS = {
  legends: {
    glade: { sky: 0x16242c, sun: 0xffc98c, sunPower: 3.8, hemiSky: 0x7a9cff, hemiGround: 0x3c4030, hemiPower: 1.35, snow: 0, turf: [0x2c5528, 0x7fa644], path: [1.05, 0.98, 0.9], far: 0x2c4a26, stone: [0.98, 1.0, 1.08], cap: [1.08, 1.1, 1.16], moss: 0.3,
      bladeRoot: 0x08302c, bladeMid: 0x14633e, bladeTip: 0x6fb83e, waterDeep: 0x0e5a86, waterLight: 0x6fd8f0, bank: 0xffffff, leaf: [0x7fa53a, 0x5b9440, 0x9fb23e], trees: ['oak_a', 'oak_b', 'oak_c', 'pine_a'], homes: ['home_a', 'home_b', 'home_c'], key: 0xffb870, cool: 0x5c86ff },
    snow: { sky: 0x1b2b44, sun: 0xffe2c4, sunPower: 3.3, hemiSky: 0x9cc0ff, hemiGround: 0x5c6a90, hemiPower: 1.5, snow: 0.9, turf: [0x8fa9cc, 0xe6f0ff], path: [1.0, 1.06, 1.22], far: 0x9db4d4, stone: [0.9, 1.0, 1.2], cap: [1.0, 1.1, 1.3], moss: 0,
      bladeRoot: 0x123a52, bladeMid: 0x3a8296, bladeTip: 0xd8f4ff, waterDeep: 0x1b5c92, waterLight: 0xbfeaff, bank: 0xffffff, leaf: [0x3c6a50, 0x477a62, 0x35604c], trees: ['pine_a', 'pine_b', 'pine_c', 'dead_a'], homes: ['home_c', 'home_a', 'home_b'], key: 0xffd0a0, cool: 0x74a6ff },
    fall: { sky: 0x1d1530, sun: 0xffc896, sunPower: 3.7, hemiSky: 0x9a86ff, hemiGround: 0x54382c, hemiPower: 1.5, snow: 0, turf: [0x3a4a2c, 0x9aa24a], path: [1.0, 0.98, 1.0], far: 0x323a26, stone: [0.9, 0.98, 1.12], cap: [1.0, 1.08, 1.22], moss: 0.15,
      bladeRoot: 0x3a1614, bladeMid: 0x8a3818, bladeTip: 0xe0902e, waterDeep: 0x23406e, waterLight: 0x7fb8e8, bank: 0xffffff, leaf: [0xd0561e, 0xe08a24, 0xb53a22], trees: ['oak_a', 'oak_b', 'oak_c', 'dead_b'], homes: ['home_b', 'home_a', 'home_c'], key: 0xff9a5a, cool: 0x8a6cff },
  },
};
const PAPER = { stone: [1.35, 1.25, 1.15], cap: [2.1, 1.95, 1.7], path: [1.35, 1.2, 1.0] };
const COMIC = {
  glade: { sky: 0x7fd0e8, sun: 0xfff6dc, sunPower: 3.0, hemiPower: 1.4, turf: [0x5fa83a, 0xb6d84c], far: 0x6fb33e, leaf: [0x86c03a, 0x5fb04a, 0xb9cc3c], waterDeep: 0x1f8fd0, waterLight: 0xa8ecff, bladeRoot: 0x0f6a48, bladeMid: 0x2aa858, bladeTip: 0xcaf060 },
  snow: { stone: [1.1, 1.25, 1.5], cap: [1.7, 1.9, 2.2], path: [1.2, 1.3, 1.5], sky: 0xbfe0f6, sun: 0xffffff, sunPower: 2.8, hemiPower: 1.5, turf: [0xb8cfee, 0xffffff], far: 0xd2e2f6, leaf: [0x2f8a70, 0x3c9c86, 0x2b7a6a], waterDeep: 0x3a9ae0, waterLight: 0xe0f8ff, bladeRoot: 0x1d5a86, bladeMid: 0x48a8c8, bladeTip: 0xf0fdff },
  fall: { stone: [1.35, 1.1, 1.3], cap: [2.0, 1.7, 1.9], sky: 0xf0a860, sun: 0xffe8c0, sunPower: 2.9, hemiPower: 1.4, turf: [0x9a9a34, 0xe0d060], far: 0xa8a03c, leaf: [0xf0682a, 0xffa22e, 0xe04a34], waterDeep: 0x3a78c8, waterLight: 0xb8e0ff, bladeRoot: 0x8a3018, bladeMid: 0xe0702a, bladeTip: 0xffd060 },
};
REALMS.comic = Object.fromEntries(Object.entries(COMIC).map(([k, v]) => [k, { ...REALMS.legends[k], ...PAPER, ...v }]));

// Collects still scenery and turns it into one mesh for each part of the map.
export class Batch {
  constructor(assets, size = 13) { this.assets = assets; this.size = size; this.cells = new Map(); }

  cell(x, y) { const key = Math.floor(x / this.size) * 1000 + Math.floor(y / this.size); return this.cells.get(key) || (this.cells.set(key, { p: [], n: [], u: [], c: [], i: [] }), this.cells.get(key)); }

  // A model at (x, y) of the map: scale, turn, height, colour (one for all or a function of the model's own height 0..1).
  add(name, x, y, s, turn = 0, up = 0, tint = [1, 1, 1], tall = 1, tip = 0) {
    const g = this.assets.mesh('lk.' + name).geometry, at = g.attributes, o = this.cell(x, y), base = o.p.length / 3, cos = Math.cos(turn), sin = Math.sin(turn), ct = Math.cos(tip), st = Math.sin(tip);
    for (let k = 0; k < at.position.count; k++) {
      let px = at.position.getX(k) * s, py = at.position.getY(k) * s * tall, pz = at.position.getZ(k) * s, nx = at.normal.getX(k), ny = at.normal.getY(k), nz = at.normal.getZ(k);
      if (tip) { [py, pz] = [py * ct - pz * st, py * st + pz * ct]; [ny, nz] = [ny * ct - nz * st, ny * st + nz * ct]; }
      o.p.push(x + px * cos + pz * sin, up + py, -y - px * sin + pz * cos);
      o.n.push(nx * cos + nz * sin, ny, -nx * sin + nz * cos);
      o.u.push(at.uv.getX(k), at.uv.getY(k));
      o.c.push(at.color.getX(k) * tint[0], at.color.getY(k) * tint[1], at.color.getZ(k) * tint[2]);
    }
    for (const k of g.index.array) o.i.push(k + base);
  }

  // Four corners in order round the face, uv inside a tile, a colour for each corner.
  quad(o, corners, uvs, tile, colors) {
    const base = o.p.length / 3, [x, y, s] = SPOT[tile], [a, b, c] = corners;
    N.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]).cross(V.set(c[0] - a[0], c[1] - a[1], c[2] - a[2])).normalize();
    corners.forEach((p, k) => { o.p.push(p[0], p[1], p[2]); o.n.push(N.x, N.y, N.z); o.u.push(x + uvs[k][0] * s, y + uvs[k][1] * s); const q = colors[k] || colors[0]; o.c.push(q[0], q[1], q[2]); });
    o.i.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }

  // Block with a sloped edge on top, from (x0, z0) to (x1, z1): used for cap stones and plinths.
  slab(o, x0, z0, x1, z1, y0, y1, bevel, tile, uv, color, lean = 0) {
    const [u, v, w, h] = uv, dark = color.map((k) => k * 0.62), lit = color.map((k) => k * 1.12), t = (x) => y1 + lean * (x - (x0 + x1) / 2);
    const X0 = x0 + bevel, X1 = x1 - bevel, Z0 = z0 + bevel, Z1 = z1 - bevel, low = y1 - bevel;
    this.quad(o, [[X0, t(X0), Z1], [X1, t(X1), Z1], [X1, t(X1), Z0], [X0, t(X0), Z0]], [[u, v + h], [u + w, v + h], [u + w, v], [u, v]], tile, [color]);
    for (const [a, b, A, B] of [[[x0, z1], [x1, z1], [X0, Z1], [X1, Z1]], [[x1, z1], [x1, z0], [X1, Z1], [X1, Z0]], [[x0, z0], [x0, z1], [X0, Z0], [X0, Z1]], [[x1, z0], [x0, z0], [X1, Z0], [X0, Z0]]]) {
      const la = low + lean * (a[0] - (x0 + x1) / 2), lb = low + lean * (b[0] - (x0 + x1) / 2);
      this.quad(o, [[a[0], la, a[1]], [b[0], lb, b[1]], [B[0], t(B[0]), B[1]], [A[0], t(A[0]), A[1]]], [[u, v + 0.05], [u + w, v + 0.05], [u + w, v], [u, v]], tile, [lit]);
      this.quad(o, [[a[0], y0, a[1]], [b[0], y0, b[1]], [b[0], lb, b[1]], [a[0], la, a[1]]], [[u, v + h * 0.6], [u + w, v + h * 0.6], [u + w, v + 0.05], [u, v + 0.05]], tile, [dark, dark, color, color]);
    }
  }

  build(group, material, edge = null, own = []) {
    for (const o of this.cells.values()) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(o.p, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(o.n, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(o.u, 2));
      g.setAttribute('color', new THREE.Float32BufferAttribute(o.c, 3));
      g.setIndex(o.p.length / 3 > 65535 ? new THREE.Uint32BufferAttribute(o.i, 1) : new THREE.Uint16BufferAttribute(o.i, 1));
      g.computeBoundingSphere();
      own.push(g);
      const m = new THREE.Mesh(g, material);
      m.castShadow = m.receiveShadow = true;
      group.add(m);
      if (edge) group.add(new THREE.Mesh(g, edge));
    }
    this.cells.clear();
  }
}

export class Realm extends ArenaMap {
  constructor(assets, def, style) { super(assets, def, style); }

  kit(name) { return this.assets.mesh('lk.' + name).geometry; }
  material(options = {}) { return this.stuff(options); }
  stuff({ cut = 0.26, ...rest } = {}) { return painted({ map: this.assets.texture('lt.world.tex'), look: this.shade, cut, snow: this.theme.snow, soft: true, side: THREE.DoubleSide, shadowSide: THREE.DoubleSide, ...rest }); }

  floor() {
    this.still = new Batch(this.assets); // walls and everything solid
    this.green = new Batch(this.assets); // leaves
    this.town = new Batch(this.assets, 17); // what stands outside
    this.flames = [];
    const t = this.theme, turf = this.assets.texture('lt.turf.tex', true), flag = this.assets.texture('lt.flag.tex', true), size = this.maskPicture();
    const ground = new THREE.PlaneGeometry(this.w + 70, this.h + 70).rotateX(-Math.PI / 2).translate(this.w / 2, 0, -this.h / 2);
    this.own.push(ground);
    this.add(new THREE.Mesh(ground, groundMaterial({ turf, flag, mask: this.mask, area: size, size: [this.w, this.h], theme: t, comic: this.shade === 'comic' })));
  }

  // --- brick walls: faces only where nothing stands behind, cap stones of uneven size, a plinth, ivy and fire bowls on some ends.
  walls() {
    const t = this.theme, r = this.random, b = this.still, solid = (x, y) => this.at(x, y) === WALL;
    for (const [x, y] of this.cells(WALL)) {
      const near = [[1, 0], [0, 1], [-1, 0], [0, -1]].map(([a, c]) => solid(x + a, y + c)), count = near.filter(Boolean).length;
      const post = count <= 1 && r() < 0.8, top = post ? 1.42 : 1.06 + (r() < 0.18 ? -0.16 : 0) + r() * 0.05;
      this.block(b, x, y, near, top, t.stone, t.cap, r, post ? 1 : 0);
      if (post && r() < 0.6) this.bowl(x + 0.5, y + 0.5, top + 0.1);
      if (!solid(x, y - 1) && r() < 0.34) this.ivy(x + 0.5, y - 0.03, top, 0);
    }
    const crates = [];
    for (const [x, y, cell] of this.cells(CRATE)) {
      const turn = (Math.floor(r() * 4) * Math.PI) / 2 + (r() - 0.5) * 0.24, tone = 0.95 + r() * 0.35;
      const c = ['crate', x + 0.5, y + 0.5, 0.84, turn, 0, [tone * 1.1, tone, tone * 0.9]];
      c.cell = cell;
      crates.push(c);
      if (r() < 0.3) { const q = ['crate', x + 0.44 + r() * 0.12, y + 0.44 + r() * 0.12, 0.5, turn + 0.5, 0.88, [tone, tone * 0.94, tone * 0.85]]; q.cell = cell; crates.push(q); }
    }
    this.breakable(crates);
  }

  block(b, x, y, near, top, stone, cap, r, post = 0, foot = 0) {
    const o = b.cell(x, y), z = -y, k = 0.92 + r() * 0.16, light = stone.map((v) => v * k), low = stone.map((v) => v * k * 0.5), out = post ? 0.05 : 0;
    const x0 = x - out, x1 = x + 1 + out, zf = z + out, zb = z - 1 - out, tile = 'brick', v1 = (top - foot) / 2.2;
    const side = (hidden, a, c, u) => {
      if (hidden && !post) return;
      const from = u % 2 ? 0.5 : 0;
      b.quad(o, [[a[0], foot, a[1]], [c[0], foot, c[1]], [c[0], top, c[1]], [a[0], top, a[1]]], [[from, v1], [from + 0.5, v1], [from + 0.5, 0], [from, 0]], tile, [low, low, light, light]);
    };
    side(near[3], [x0, zf], [x1, zf], x);
    side(near[0], [x1, zf], [x1, zb], y);
    side(near[1], [x1, zb], [x0, zb], x + 1);
    side(near[2], [x0, zb], [x0, zf], y + 1);
    // Plinth.
    const p = 0.06, band = [0, 0.36, 0.98, 0.2];
    b.slab(o, x0 - (near[2] ? 0 : p), zb - (near[1] ? 0 : p), x1 + (near[0] ? 0 : p), zf + (near[3] ? 0 : p), foot, foot + 0.2, 0.05, 'trim', band, stone.map((v) => v * 0.8));
    // Cap stones: one, two or four pieces, some mossy, some chipped.
    const e = post ? 0.08 : 0.055, gap = 0.012, cut = post ? 1 : [1, 2, 2, 3][Math.floor(r() * 4)], halves = cut === 1 ? [[0, 0, 1, 1]] : cut === 2 ? (r() < 0.5 ? [[0, 0, 0.5, 1], [0.5, 0, 1, 1]] : [[0, 0, 1, 0.5], [0, 0.5, 1, 1]]) : [[0, 0, 0.55, 0.5], [0.55, 0, 1, 0.5], [0, 0.5, 0.45, 1], [0.45, 0.5, 1, 1]];
    for (const [a, c, d, f] of halves) {
      const X0 = x0 + a * (x1 - x0) - (a === 0 && !near[2] ? e : -gap), X1 = x0 + d * (x1 - x0) + (d === 1 && !near[0] ? e : -gap), Z0 = zb + c * (zf - zb) - (c === 0 && !near[1] ? e : -gap), Z1 = zb + f * (zf - zb) + (f === 1 && !near[3] ? e : -gap);
      const tone = (0.86 + r() * 0.24) * (post ? 1.05 : 1), moss = r() < this.theme.moss, color = moss ? [cap[0] * tone * 0.62, cap[1] * tone * 0.86, cap[2] * tone * 0.4] : cap.map((v) => v * tone);
      const u = r() * 0.4;
      b.slab(o, X0, Z0, X1, Z1, top - 0.02, top + 0.13 + r() * 0.05, 0.045, 'trim', [u, 0.355, 0.48 * (d - a) + 0.08, 0.2], color, (r() - 0.5) * 0.05);
    }
  }

  // Iron bowl with a fire.
  bowl(x, y, h) {
    const o = this.still.cell(x, y), iron = [0.16, 0.14, 0.17], hot = [1.0, 0.24, 0.04], n = 8, ring = (r0, h0, r1, h1, c0, c1) => {
      for (let k = 0; k < n; k++) { const a = (k / n) * 6.2832, c = ((k + 1) / n) * 6.2832; this.still.quad(o, [[x + Math.cos(c) * r0, h + h0, -y + Math.sin(c) * r0], [x + Math.cos(a) * r0, h + h0, -y + Math.sin(a) * r0], [x + Math.cos(a) * r1, h + h1, -y + Math.sin(a) * r1], [x + Math.cos(c) * r1, h + h1, -y + Math.sin(c) * r1]], [[0, 0], [0, 0], [0, 0], [0, 0]], 'plain', [c0, c0, c1, c1]); }
    };
    ring(0.12, 0.04, 0.1, 0.12, iron, iron);
    ring(0.1, 0.12, 0.27, 0.3, iron, iron.map((v) => v * 2.4));
    ring(0.27, 0.3, 0.21, 0.29, iron.map((v) => v * 3), iron);
    ring(0.21, 0.27, 0.001, 0.3, hot, hot);
    this.flames.push([x, h + 0.34, y]);
    this.glows.push([x, h + 0.4, y, 1.7, 0xff7a24]);
  }

  ivy(x, y, top, turn) {
    const r = this.random, c = rgb(this.theme.leaf[1], 1.15 + r() * 0.4);
    this.green.add(['vine_a', 'vine_b', 'vine_c'][Math.floor(r() * 3)], x, y, 0.5 + r() * 0.12, turn, top + 0.02, c);
  }

  breakable(items) { for (const { mesh, index, item } of this.spread(items, true)) (this.slots.get(item.cell) || this.slots.set(item.cell, []).get(item.cell)).push({ mesh, index }); }

  // Things that can vanish stay instances; all else goes into the still scenery.
  spread(items, cast = true) {
    const out = [], by = new Map();
    for (const i of items) {
      if (i.cell === undefined) { const [name, x, y, s, turn = 0, up = 0, tone = 1, tall = 1] = i; this.still.add(name, x, y, s, turn, up, Array.isArray(tone) ? tone : [tone, tone, tone], tall); } else (by.get(i[0]) || by.set(i[0], []).get(i[0])).push(i);
    }
    this.solid ??= this.stuff({ side: THREE.FrontSide, cut: 0 });
    for (const [name, list] of by) {
      const mesh = this.instanced(this.kit(name), this.solid, list.length, cast), edge = this.outline ? this.instanced(this.kit(name), (this.edge ??= ink(0.02)), list.length, false, false) : null;
      list.forEach(([, x, y, s, turn = 0, up = 0, tone = 1], i) => {
        M.compose(P.set(x, up, -y), Q.setFromAxisAngle(UP, turn), S.set(s, s, s));
        mesh.setMatrixAt(i, M);
        mesh.setColorAt(i, Array.isArray(tone) ? C.setRGB(...tone) : C.setRGB(tone, tone, tone));
        out.push({ mesh, index: i, item: list[i] });
        if (edge) { edge.setMatrixAt(i, M); out.push({ mesh: edge, index: i, item: list[i] }); }
      });
    }
    return out;
  }

  chests() {
    const items = [], r = this.random;
    for (const [x, y, cell] of this.cells(BOX)) { const i = ['chest', x + 0.5, y + 0.5, 0.78, (r() - 0.5) * 0.6, 0, [1.7, 1.45, 1.2]]; i.cell = cell; items.push(i); this.glows.push([x + 0.5, 0.45, y + 0.5, 0.95, 0xffc04a, cell]); }
    this.breakable(items);
    this.gold = items.map((i) => [i[1], i[2], i.cell]);
  }

  // The well of acorns: a round stone altar with a light in it.
  hollow() {
    if (this.def.hollowX < 0) return;
    const x = this.def.hollowX + 0.5, y = this.def.hollowY + 0.5, b = this.still, o = b.cell(x, y), n = 16, stone = this.theme.cap.map((v) => v * 0.95);
    const ring = (r0, h0, r1, h1, tile, c0, c1, v0 = 0.36, v1 = 0.52) => { for (let k = 0; k < n; k++) { const a = (k / n) * 6.2832, c = ((k + 1) / n) * 6.2832, u = (k % 4) / 4; b.quad(o, [[x + Math.cos(c) * r0, h0, -y + Math.sin(c) * r0], [x + Math.cos(a) * r0, h0, -y + Math.sin(a) * r0], [x + Math.cos(a) * r1, h1, -y + Math.sin(a) * r1], [x + Math.cos(c) * r1, h1, -y + Math.sin(c) * r1]], [[u, v1], [u + 0.25, v1], [u + 0.25, v0], [u, v0]], tile, [c0, c0, c1, c1]); } };
    const dim = stone.map((v) => v * 0.6), glow = [0.4, 1.5, 2.2];
    ring(1.05, 0, 1.02, 0.12, 'trim', dim, stone); ring(1.02, 0.12, 0.8, 0.14, 'trim', stone, stone);
    ring(0.74, 0.1, 0.7, 0.36, 'trim', dim, stone); ring(0.7, 0.36, 0.5, 0.38, 'trim', stone, stone); ring(0.5, 0.38, 0.46, 0.2, 'plain', dim, glow); ring(0.46, 0.2, 0.001, 0.2, 'plain', glow, glow);
    this.glows.push([x, 0.55, y, 1.5, 0x58d8ff]);
  }

  details() {
    const r = this.random, t = this.theme, g = this.green, snow = t.snow > 0;
    for (const [x, y] of this.cells(FLOOR)) {
      if (Math.abs(x - this.def.hollowX) < 2 && Math.abs(y - this.def.hollowY) < 2) continue;
      const k = r(), px = x + r(), py = y + r(), wall = this.at(x + 1, y) === WALL || this.at(x - 1, y) === WALL || this.at(x, y + 1) === WALL;
      if (k < 0.05) this.still.add(r() < 0.5 ? 'pebble_a' : 'pebble_b', px, py, 0.6 + r() * 0.5, r() * 6.28, 0, [1.2, 1.15, 1.1]);
      else if (k < (wall ? 0.2 : 0.09) && !snow) g.add('fern', px, py, 0.2 + r() * 0.1, r() * 6.28, 0, [0.8, 1.0, 0.7]);
      else if (k < 0.13 && !snow) g.add(r() < 0.5 ? 'flower_a' : 'flower_b', px, py, 0.16 + r() * 0.07, r() * 6.28, 0, [1.2, 1.2, 1.2]);
      else if (k < 0.145) this.still.add('rock_b', px, py, 0.1 + r() * 0.06, r() * 6.28, 0, [1.2, 1.2, 1.2]);
    }
    for (const [x, y] of this.cells(BUSH)) if (r() < 0.22) g.add(snow ? 'plant_b' : r() < 0.6 ? 'fern' : 'plant_a', x + 0.2 + r() * 0.6, y + 0.2 + r() * 0.6, r() * 0.1 + 0.34, r() * 6.28, 0.35, rgb(t.bladeTip, 0.9));
    if (this.shade === 'legends') this.motes = true;
  }

  water() {
    super.water();
    const r = this.random;
    for (const [x, y] of this.cells(WATER)) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (this.at(x + dx, y + dy) !== WATER && r() < 0.5) this.green.add('plant_b', x + 0.5 + dx * 0.42 + (r() - 0.5) * 0.6 * Math.abs(dy), y + 0.5 + dy * 0.42 + (r() - 0.5) * 0.6 * Math.abs(dx), 0.4 + r() * 0.25, r() * 6.28, 0, rgb(this.theme.leaf[1], 1.6));
  }
  bank(x, y, r) { return [['rock_a', 'rock_b', 'rock_c'][Math.floor(r() * 3)], x, y, 0.13 + r() * 0.07, r() * 6.28, -0.03, 1.15 + r() * 0.3]; }

  surroundings() {
    const r = this.random, t = this.theme, { w, h } = this, b = this.town, taken = [], big = w > 30;
    const free = (x, y, d) => taken.every((i) => (i[0] - x) ** 2 + (i[1] - y) ** 2 > (d + i[2]) ** 2);
    const tree = (x, y, s) => { const n = t.trees[Math.floor(r() * t.trees.length)], c = rgb(t.leaf[Math.floor(r() * t.leaf.length)], 1.5 + r() * 0.5), dead = n.startsWith('dead'); this.green.add(n, x, y, s * (n.startsWith('pine') ? 1.1 : 1), r() * 6.28, -0.05, dead ? [1.1, 1, 1] : c); taken.push([x, y, 1.0]); };
    // Border: the same masonry, waist-high, with posts.
    const none = (x, y) => [0, 1, 2, 3].map((k) => { const [a, c] = [[1, 0], [0, 1], [-1, 0], [0, -1]][k], X = x + a, Y = y + c; return (X === -1 || X === w || Y === -1 || Y === h) && X >= -1 && X <= w && Y >= -1 && Y <= h; });
    const border = (x, y, k) => { const post = k % 6 === 0; this.block(this.still, x, y, none(x, y), post ? 1.0 : 0.56, t.stone.map((v) => v * 0.9), t.cap.map((v) => v * 0.9), r, post ? 1 : 0); if (post && k % 12 === 0) this.bowl(x + 0.5, y + 0.5, 1.12); };
    for (let x = -1; x <= w; x++) { border(x, h, x + 1); border(x, -1, x + 1); }
    for (let y = 0; y < h; y++) { border(-1, y, y + 4); border(w, y, y + 4); }
    const put = (n, x, y, s, turn, room, tint = [1.25, 1.2, 1.15]) => { if (!free(x, y, room * 0.8)) return; b.add(n, x, y, s, turn, 0, tint); taken.push([x, y, room]); };
    // A town along both sides, a gate between two towers behind the enemy's home.
    const ys = big ? [5, 12, 19, 26, 33, 40] : [5, 12, 19, 26];
    put('tower', w / 2 - 5.4, h + 4.6, 0.62, 0, 2.2); put('tower', w / 2 + 5.4, h + 4.6, 0.62, 0, 2.2);
    ys.forEach((y, i) => { for (const s of [0, 1]) { const x = s ? w + 4.1 : -4.1, k = (i * 2 + s) % 5; put(k === 3 ? 'tower' : t.homes[k % 3], x, y + r(), k === 3 ? 0.58 : 0.62, s ? -Math.PI / 2 : Math.PI / 2, 2.5); } });
    for (const x of [w / 2 - 11, w / 2 + 11, w / 2]) put(t.homes[Math.abs(Math.round(x)) % 3], x, h + 4.9, 0.62, 0, 2.5);
    put('wagon', -2.6, h * 0.34, 0.6, 0.5, 1.1); put('wagon', w + 2.5, h * 0.68, 0.6, 2.4, 1.1);
    for (const [x, y] of [[-2.1, h * 0.55], [w + 2.0, h * 0.2], [w / 2 - 2.4, h + 1.9], [w / 2 + 2.8, h + 1.8], [w + 2.1, h * 0.9]]) if (free(x, y, 0.6)) { b.add('crate', x, y, 0.8, r(), 0, [1.1, 1, 0.9]); b.add('crate', x + 0.7, y + 0.3, 0.6, r() + 1, 0, [1, 0.9, 0.8]); taken.push([x, y, 1]); }
    for (let k = 0; k < 900; k++) {
      const x = -9 + r() * (w + 18), y = -6 + r() * (h + 16), out = Math.max(-x, x - w, -y, y - h);
      if (out < 2 || out > 9 || !free(x, y, 1.15)) continue;
      if (y < 0 && out < 3) continue;
      tree(x, y, y < 0 ? 2.6 + r() : 3.4 + r() * 1.6);
    }
    for (let k = 0; k < 260; k++) {
      const x = -3.6 + r() * (w + 7.2), y = -3.6 + r() * (h + 7.2), out = Math.max(-x, x - w, -y, y - h);
      if (out < 1.45 || out > 3.4 || !free(x, y, 0.4)) continue;
      const q = r();
      if (q < 0.45) b.add(['rock_a', 'rock_b', 'rock_c'][Math.floor(r() * 3)], x, y, 0.24 + r() * 0.22, r() * 6.28, -0.03, [1.25, 1.25, 1.25]);
      else if (q < 0.8) this.green.add('bush', x, y, 0.5 + r() * 0.3, r() * 6.28, 0.1, rgb(t.leaf[Math.floor(r() * 3)], 1.5));
      else if (!t.snow) this.green.add('fern', x, y, 0.4 + r() * 0.2, r() * 6.28, 0, [0.9, 1.05, 0.8]);
      taken.push([x, y, 0.4]);
    }
    const stone = this.stuff({ side: THREE.FrontSide, cut: 0 });
    this.still.build(this.group, stone, this.outline ? (this.edge ??= ink(0.024)) : null, this.own);
    b.build(this.group, stone, null, this.own);
    if (this.outline) this.glows.length = 0; // no soft light on printed paper
    this.green.build(this.group, this.stuff({ sway: 0.012, rim: 0.12 }), null, this.own);
  }

  breakTile(cell) { super.breakTile(cell); this.glows = this.glows.filter((g) => g[5] !== cell); }
}

export function groundMaterial({ turf, flag, mask, area, size, theme: t, comic, disc = 0 }) {
  const m = new THREE.MeshLambertMaterial({ color: 0xffffff }), color = (hex) => ({ value: new THREE.Color(hex) });
  const uniforms = { uTime: shared.time, uTurf: { value: turf }, uFlag: { value: flag }, uMask: { value: mask }, uArea: { value: new THREE.Vector4(...area) }, uSize: { value: new THREE.Vector2(...size) }, uDark: color(t.turf[0]), uLight: color(t.turf[1]), uFar: color(t.far), uPath: { value: new THREE.Vector3(...t.path) }, uSnow: { value: t.snow } };
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vAt;').replace('#include <begin_vertex>', '#include <begin_vertex>\n  vAt = vec2(position.x, -position.z);');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec2 vAt; uniform float uTime, uSnow; uniform sampler2D uTurf, uFlag, uMask; uniform vec4 uArea; uniform vec2 uSize; uniform vec3 uDark, uLight, uFar, uPath;
      float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
      float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y); }`)
      .replace('#include <map_fragment>', `
        vec4 mk = texture2D(uMask, clamp((vAt - uArea.xy) / uArea.zw, 0.0, 1.0));
        float n1 = noise(vAt * 0.42), n2 = noise(vAt * 1.9 + 7.0);
        vec2 turn = mat2(0.94, -0.34, 0.34, 0.94) * vAt;
        float blades = texture2D(uTurf, vAt * 0.31${comic ? ', 1.0' : ''}).g; blades = blades * 0.65 + texture2D(uTurf, turn * 0.17 + 0.37).g * 0.35;
        ${comic ? 'blades = floor(blades * 5.0) / 5.0 + 0.1;' : ''}
        float g = clamp(blades * 1.5 - 0.12 + (n1 - 0.5) * 0.55, 0.0, 1.0);
        vec3 grass = mix(uDark, uLight, g * g * (3.0 - 2.0 * g));
        vec3 paving = texture2D(uFlag, vAt * 0.4${comic ? ', 1.2' : ''}).rgb; float high = dot(paving, vec3(0.333)); // dirt low, stones high
        ${comic ? 'float ink1 = smoothstep(0.17, 0.19, high), ink2 = smoothstep(0.27, 0.29, high); paving = mix(vec3(0.16, 0.12, 0.09), mix(vec3(0.34, 0.27, 0.21), vec3(0.5, 0.41, 0.32), ink2), ink1);' : ''}
        float e = mk.r + (n2 - 0.5) * 0.3 + (high - 0.22) * 0.55;
        float bare = smoothstep(0.42, 0.52, e), lip = smoothstep(0.3, 0.44, e) * (1.0 - smoothstep(0.44, 0.6, e));
        vec3 earth = paving * uPath * (0.95 + n1 * 0.3);
        earth = mix(earth, grass * 0.8, uSnow * 0.5 * (1.0 - smoothstep(0.1, 0.3, high)));
        vec3 c = mix(grass, earth, bare) * (1.0 - lip * 0.35);
        c = mix(c, uPath * vec3(0.16, 0.12, 0.08), smoothstep(0.25, 0.7, mk.b + (n2 - 0.5) * 0.3) * 0.75);
        c = mix(uFar * (0.5 + g * 0.8), c, smoothstep(0.0, 0.8, mk.a));
        c *= 1.0 - mk.g * 0.5;
        c *= 1.0 - 0.22 * smoothstep(0.45, 0.75, noise(vAt * 0.1 + vec2(uTime * 0.03, uTime * 0.018)));
        diffuseColor.rgb = c;`);
  };
  m.customProgramCacheKey = () => 'realm-ground' + comic;
  return m;
}
