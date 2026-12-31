// The arena: floor, walls, crates, tall grass, water, berry baskets, the hollow stump and the forest around, all from the
// tiles of the simulation's map. Sim (x, y) -> world (x, 0, -y).
import * as THREE from 'three';
import { THEMES, toy, dress, shared, roundedBox, paint, merge, random, lerp, clamp } from './look.js';

const FLOOR = 0, WALL = 1, CRATE = 2, BUSH = 3, WATER = 4, BOX = 5;
const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), C = new THREE.Color();
const place = (mesh, i, x, y, z, turn = 0, sx = 1, sy = sx, sz = sx) => mesh.setMatrixAt(i, M.compose(P.set(x, y, z), Q.setFromAxisAngle(UP, turn), S.set(sx, sy, sz)));

export class ArenaMap {
  constructor(assets, def, theme = def.id.includes('snow') ? 'snow' : 'meadow') {
    this.assets = assets;
    this.def = def;
    this.w = def.width;
    this.h = def.height;
    this.theme = THEMES[theme];
    this.tiles = Uint8Array.from(def.tiles, (c) => +c);
    this.group = new THREE.Group();
    this.slots = new Map(); // cell -> [{mesh, index}] of things that can break
    this.random = random(this.w * 131 + this.h * 7 + (theme === 'snow' ? 5 : 0));
    this.floor();
    this.walls();
    this.grass();
    this.water();
    this.baskets();
    this.hollow();
    this.details();
    this.surroundings();
  }

  at(c, r) { return c < 0 || r < 0 || c >= this.w || r >= this.h ? -1 : this.tiles[r * this.w + c]; }
  *cells(type) { for (let i = 0; i < this.tiles.length; i++) if (this.tiles[i] === type) yield [i % this.w, Math.floor(i / this.w), i]; }

  add(mesh, cast = false, receive = true) {
    mesh.castShadow = cast;
    mesh.receiveShadow = receive;
    mesh.matrixAutoUpdate = false;
    mesh.updateMatrix();
    this.group.add(mesh);
    return mesh;
  }

  instanced(geometry, material, count, cast = true, receive = true) {
    const m = new THREE.InstancedMesh(geometry, material, Math.max(count, 1));
    m.count = count;
    m.frustumCulled = false;
    return this.add(m, cast, receive);
  }

  floor() {
    const t = this.theme;
    const ground = new THREE.PlaneGeometry(this.w + 90, this.h + 90).rotateX(-Math.PI / 2).translate(this.w / 2, -0.06, -this.h / 2);
    const uv = ground.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, ground.attributes.position.getX(i) / 9, ground.attributes.position.getZ(i) / 9);
    const far = new THREE.MeshLambertMaterial({ color: t.meadow, map: t.meadowTexture && this.assets.texture(t.meadowTexture, true) });
    this.add(new THREE.Mesh(ground, far));

    const cells = new THREE.PlaneGeometry(this.w + 0.5, this.h + 0.5, this.w * 2, this.h * 2).rotateX(-Math.PI / 2).translate(this.w / 2, 0, -this.h / 2);
    const p = cells.attributes.position, colors = new Float32Array(p.count * 3), u = cells.attributes.uv;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), z = p.getZ(i);
      u.setXY(i, x / 6, z / 6);
      // Soft contact shade next to walls and at the border, a light drift of tone elsewhere.
      let shade = 1;
      for (const [dx, dz] of [[-0.35, 0], [0.35, 0], [0, -0.35], [0, 0.35]]) {
        const k = this.at(Math.floor(x + dx), Math.floor(-(z + dz)));
        if (k === WALL || k === CRATE || k === BOX) shade -= 0.06;
        if (k === BUSH) shade -= 0.085;
      }
      const drift = Math.sin(x * 0.7 + z * 0.4) * Math.sin(z * 0.53 - x * 0.21) * 0.035;
      C.setRGB(1, 1, 1).multiplyScalar(shade + drift);
      if (t.snow) C.lerp(new THREE.Color(0.86, 0.92, 1.05), 0.35 + drift * 6);
      colors.set([C.r, C.g, C.b], i * 3);
    }
    cells.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    this.add(new THREE.Mesh(cells, new THREE.MeshLambertMaterial({ color: t.floor, vertexColors: true, map: t.floorTexture && this.assets.texture(t.floorTexture, true) })));
  }

  walls() {
    const t = this.theme, walls = [...this.cells(WALL)], crates = [...this.cells(CRATE)], r = this.random;
    const body = roundedBox(0.97, 0.72, 0.97, 0.07, (v) => C.set(t.snow ? 0xffffff : 0xffffff).multiplyScalar(lerp(0.62, 1.02, clamp((v.y + 0.36) / 0.72, 0, 1)))).translate(0, 0.36, 0);
    const lid = roundedBox(1.0, 0.42, 1.0, 0.15, (v, n) => C.set(t.stone).multiplyScalar(n.y > 0.7 ? 1.02 : 0.86)).translate(0, 0.88, 0);
    // A carved leaf on every block: two flat pieces, the game's own mark.
    const leaf = new THREE.Shape();
    leaf.moveTo(-0.2, -0.2); leaf.quadraticCurveTo(-0.22, 0.12, 0.2, 0.2); leaf.quadraticCurveTo(0.12, -0.22, -0.2, -0.2);
    const mark = paint(new THREE.ShapeGeometry(leaf, 6).rotateX(-Math.PI / 2).translate(0, 1.093, 0), C.set(t.stone).multiplyScalar(0.8).getHex());
    const planks = toy({ map: this.assets.texture('tex.planks'), rim: 0.2 }), stone = toy({ rim: 0.3 });
    const a = this.instanced(body, planks, walls.length), b = this.instanced(lid, stone, walls.length), c = this.instanced(mark, stone, walls.length, false);
    walls.forEach(([x, y], i) => {
      const turn = Math.floor(r() * 4) * Math.PI / 2, up = r() * 0.05;
      place(a, i, x + 0.5, 0, -y - 0.5, turn);
      place(b, i, x + 0.5, up, -y - 0.5, turn);
      place(c, i, x + 0.5, up, -y - 0.5, turn);
      const tone = 0.95 + r() * 0.08;
      b.setColorAt(i, C.setRGB(tone, tone, tone));
    });
    const crate = roundedBox(0.94, 0.92, 0.94, 0.06, (v) => C.set(0xffffff).multiplyScalar(lerp(0.66, 1.05, clamp(v.y + 0.5, 0, 1)))).translate(0, 0.46, 0);
    const d = this.instanced(crate, toy({ map: this.assets.texture('tex.crate'), rim: 0.25 }), crates.length);
    const cap = t.snow ? this.instanced(roundedBox(0.98, 0.2, 0.98, 0.09, 0xffffff).translate(0, 0.98, 0), stone, crates.length) : null;
    crates.forEach(([x, y, cell], i) => {
      const turn = (Math.floor(r() * 4) * Math.PI) / 2 + (r() - 0.5) * 0.12;
      place(d, i, x + 0.5, 0, -y - 0.5, turn);
      if (cap) place(cap, i, x + 0.5, 0, -y - 0.5, turn);
      this.slots.set(cell, [{ mesh: d, index: i }, ...(cap ? [{ mesh: cap, index: i }] : [])]);
    });
  }

  grass() {
    const t = this.theme, cells = [...this.cells(BUSH)], r = this.random, blades = [];
    const root = new THREE.Color(t.grassRoot), mid = new THREE.Color(t.grassMid), tip = new THREE.Color(t.grassTip);
    for (let k = 0; k < 7; k++) {
      const a = (k / 7) * Math.PI * 2, far = k ? 0.17 : 0, height = 0.95 + ((k * 37) % 10) * 0.035;
      const g = new THREE.ConeGeometry(0.115, height, 4, 3, true).translate(0, height / 2, 0);
      const p = g.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const y = p.getY(i), bend = (y / height) ** 2 * 0.24;
        p.setXYZ(i, p.getX(i) * (1 - 0.15 * (y < 0.05)) + Math.cos(a) * (far + bend), y, p.getZ(i) + Math.sin(a) * (far + bend));
      }
      g.computeVertexNormals();
      blades.push(paint(g, (v) => { const h = v.y / height; return h < 0.5 ? C.lerpColors(root, mid, h * 2) : C.lerpColors(mid, tip, (h - 0.5) * 2); }));
    }
    const clump = merge(blades);
    // Normals point up: a soft carpet of light instead of noise.
    const n = clump.attributes.normal;
    for (let i = 0; i < n.count; i++) { P.set(n.getX(i) * 0.5, 1, n.getZ(i) * 0.5).normalize(); n.setXYZ(i, P.x, P.y, P.z); }
    const material = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
    this.see = { value: new THREE.Vector4(0, 0, 0, 0) }; // x, z of the player, radius, 1 = the player is in the grass
    this.pushers = { value: Array.from({ length: 10 }, () => new THREE.Vector3(0, 0, -99)) };
    material.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, { uTime: shared.time, uSee: this.see, uPush: this.pushers });
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime; uniform vec4 uSee; uniform vec3 uPush[10]; varying float vSee;')
        .replace('#include <begin_vertex>', `
          vec3 transformed = position;
          vec2 root = (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xz;
          float h = position.y * position.y;
          transformed.x += sin(uTime * 1.7 + root.x * 0.9 + root.y * 0.6) * 0.07 * h;
          transformed.z += cos(uTime * 1.3 + root.x * 0.5 - root.y * 0.8) * 0.05 * h;
          for (int i = 0; i < 10; i++) {
            vec2 away = root - uPush[i].xy;
            float d = length(away);
            float k = clamp(1.0 - d / 0.95, 0.0, 1.0) * uPush[i].z;
            transformed.xz += (d > 0.01 ? away / d : vec2(0.0)) * k * 0.5 * h;
            transformed.y *= 1.0 - k * 0.35;
          }
          vSee = uSee.w * (1.0 - smoothstep(uSee.z * 0.6, uSee.z, distance(root, uSee.xy)));
          transformed.y *= 1.0 - vSee * 0.35;`);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vSee;')
        .replace('#include <clipping_planes_fragment>', `
          vec2 cell = floor(mod(gl_FragCoord.xy, 4.0));
          float order = mod(cell.x * 5.0 + cell.y * 7.0 + cell.x * cell.y * 3.0, 16.0) / 16.0;
          if (vSee * 0.62 > order) discard;`);
    };
    material.customProgramCacheKey = () => 'grass';
    const per = 5, mesh = this.instanced(clump, material, cells.length * per, false);
    let i = 0;
    for (const [x, y] of cells)
      for (let k = 0; k < per; k++) {
        const ox = k === 4 ? 0.5 : 0.24 + (k % 2) * 0.52, oy = k === 4 ? 0.5 : 0.24 + (k >> 1) * 0.52, tone = 0.86 + r() * 0.26;
        place(mesh, i, x + ox + (r() - 0.5) * 0.14, 0, -y - oy + (r() - 0.5) * 0.14, r() * 6.28, 1.05, 0.92 + r() * 0.3);
        mesh.setColorAt(i++, C.setRGB(tone * (0.94 + r() * 0.12), tone, tone * (0.94 + r() * 0.1)));
      }
  }

  water() {
    const t = this.theme, cells = [...this.cells(WATER)], r = this.random;
    if (!cells.length) return;
    const g = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
    const material = new THREE.ShaderMaterial({
      uniforms: { uTime: shared.time, uDeep: { value: new THREE.Color(t.waterDeep) }, uLight: { value: new THREE.Color(t.waterLight) } },
      vertexShader: 'varying vec2 vAt; void main() { vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0); vAt = w.xz; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: `uniform float uTime; uniform vec3 uDeep; uniform vec3 uLight; varying vec2 vAt;
        float cells(vec2 p) { vec2 i = floor(p), f = fract(p); float a = 1.0, b = 1.0;
          for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 g = vec2(float(x), float(y));
            vec2 o = fract(sin(vec2(dot(i + g, vec2(127.1, 311.7)), dot(i + g, vec2(269.5, 183.3)))) * 43758.5);
            o = 0.5 + 0.45 * sin(uTime * 0.9 + 6.28 * o); float d = length(g + o - f); if (d < a) { b = a; a = d; } else if (d < b) b = d; }
          return b - a; }
        void main() { float line = 1.0 - smoothstep(0.02, 0.13, cells(vAt * 1.25)); float wave = 0.5 + 0.5 * sin(vAt.x * 1.1 + vAt.y * 1.7 + uTime);
          gl_FragColor = vec4(mix(uDeep, uLight, 0.25 * wave + line * 0.6), 1.0);
          #include <colorspace_fragment>
        }`,
    });
    const mesh = this.instanced(g, material, cells.length, false, false);
    cells.forEach(([x, y], i) => place(mesh, i, x + 0.5, 0.025, -y - 0.5));
    const edges = [];
    for (const [x, y] of cells)
      for (const [dx, dy, turn] of [[1, 0, Math.PI / 2], [-1, 0, Math.PI / 2], [0, 1, 0], [0, -1, 0]])
        if (this.at(x + dx, y + dy) !== WATER) edges.push([x + 0.5 + dx * 0.5, y + 0.5 + dy * 0.5, turn]);
    const log = roundedBox(1.12, 0.24, 0.24, 0.1, (v) => C.set(t.snow ? 0xf3f8ff : t.rim).multiplyScalar(lerp(0.7, 1.15, clamp(v.y * 4 + 0.5, 0, 1)))).translate(0, 0.1, 0);
    const rim = this.instanced(log, toy({ rim: 0.25 }), edges.length);
    edges.forEach(([x, y, turn], i) => { place(rim, i, x, 0, -y, turn + (r() - 0.5) * 0.06, 1, 0.9 + r() * 0.3, 1); const k = 0.88 + r() * 0.24; rim.setColorAt(i, C.setRGB(k, k, k)); });
  }

  baskets() {
    const boxes = [...this.cells(BOX)], r = this.random;
    if (!boxes.length) return;
    if (this.theme.snow) return this.gifts(boxes);
    const body = roundedBox(0.86, 0.66, 0.86, 0.12, (v) => C.set(0xffffff).multiplyScalar(lerp(0.6, 1.1, clamp(v.y + 0.5, 0, 1)))).translate(0, 0.33, 0);
    const berries = [];
    for (let i = 0; i < 13; i++) {
      const a = i * 2.4, d = Math.sqrt(i / 13) * 0.33;
      berries.push(paint(new THREE.IcosahedronGeometry(0.13, 1).translate(Math.cos(a) * d, 0.72 - d * 0.25, Math.sin(a) * d), i % 4 === 3 ? 0x9a5cff : 0xff3f7f));
    }
    const a = this.instanced(body, toy({ map: this.assets.texture('tex.wicker'), rim: 0.3 }), boxes.length);
    const b = this.instanced(merge(berries), toy({ shine: 0.4, rim: 0.4 }), boxes.length);
    boxes.forEach(([x, y, cell], i) => {
      const turn = r() * 6.28;
      place(a, i, x + 0.5, 0, -y - 0.5, Math.floor(turn) * 1.5708);
      place(b, i, x + 0.5, 0, -y - 0.5, turn);
      this.slots.set(cell, [{ mesh: a, index: i }, { mesh: b, index: i }]);
    });
  }

  // Snow valley: presents with a ribbon in place of the baskets.
  gifts(boxes) {
    const r = this.random, tones = [0xff5a6e, 0x4aa8ff, 0x57c97a, 0xb072ff, 0xffa63d];
    const body = roundedBox(0.84, 0.74, 0.84, 0.07, 0xffffff).translate(0, 0.37, 0), lid = roundedBox(0.92, 0.2, 0.92, 0.06, 0xf2f2f2).translate(0, 0.8, 0);
    const bow = (side) => paint(new THREE.TorusGeometry(0.14, 0.05, 6, 12).rotateY(side * 0.6).translate(side * 0.14, 1.02, 0), 0xffe07a);
    const ribbon = merge([roundedBox(0.16, 0.94, 0.95, 0.03, 0xffd24a, 1).translate(0, 0.46, 0), roundedBox(0.95, 0.94, 0.16, 0.03, 0xffd24a, 1).translate(0, 0.46, 0), bow(1), bow(-1)]);
    const a = this.instanced(merge([body, lid]), toy({ rim: 0.4 }), boxes.length), b = this.instanced(ribbon, toy({ rim: 0.5, shine: 0.3 }), boxes.length);
    boxes.forEach(([x, y, cell], i) => {
      const turn = (r() - 0.5) * 0.3, k = 0.9 + r() * 0.14;
      place(a, i, x + 0.5, 0, -y - 0.5, turn, k);
      place(b, i, x + 0.5, 0, -y - 0.5, turn, k * 1.015);
      a.setColorAt(i, C.setHex(tones[Math.floor(r() * tones.length)]));
      this.slots.set(cell, [{ mesh: a, index: i }, { mesh: b, index: i }]);
    });
  }

  hollow() {
    if (this.def.hollowX < 0) return;
    const m = new THREE.Mesh(this.assets.mesh('env.stump_hollow').geometry, toy({ rim: 0.35 }));
    m.position.set(this.def.hollowX + 0.5, 0, -this.def.hollowY - 0.5);
    const size = m.geometry.boundingBox || (m.geometry.computeBoundingBox(), m.geometry.boundingBox);
    m.scale.setScalar(1.5 / (size.max.x - size.min.x));
    this.stump = this.add(m, true);
  }

  // Little things on free cells: flat stones, tufts, flowers.
  details() {
    const r = this.random, t = this.theme, free = [...this.cells(FLOOR)].filter(([x, y]) => !(x === this.def.hollowX && y === this.def.hollowY));
    const slab = roundedBox(0.52, 0.07, 0.4, 0.035, t.snow ? 0xdfe9f7 : 0xf4e2bd, 1);
    const stones = this.instanced(slab, new THREE.MeshLambertMaterial({ vertexColors: true }), 0);
    const make = (list, cast) => list.map((n) => this.scatter(n, cast));
    const items = [];
    for (const [x, y] of free) {
      const k = r();
      if (k < 0.1) items.push(['stone', x + r(), y + r(), 0.6 + r() * 0.7]);
      else if (k < 0.17) items.push([r() < 0.5 ? 'env.tuft_a' : 'env.tuft_b', x + r(), y + r(), 0.3 + r() * 0.12]);
      else if (k < 0.187 && !t.snow) items.push([['env.flower_blue', 'env.flower_pink', 'env.flower_yellow'][Math.floor(r() * 3)], x + r(), y + r(), 0.32 + r() * 0.1]);
    }
    this.spread(items.filter((i) => i[0] !== 'stone' && !t.snow), false);
    const list = items.filter((i) => i[0] === 'stone');
    this.group.remove(stones);
    const flat = this.instanced(slab, stones.material, list.length, false);
    list.forEach(([, x, y, s], i) => { place(flat, i, x, 0.0, -y, r() * 6.28, s, 0.6, s); const k = 0.92 + r() * 0.12; flat.setColorAt(i, C.setRGB(k, k, k)); });
  }

  scatter() {}

  // [asset, x, y, height, turn]: every asset is one instanced mesh.
  spread(items, cast = true) {
    const by = new Map(), r = this.random;
    for (const i of items) (by.get(i[0]) || by.set(i[0], []).get(i[0])).push(i);
    for (const [name, list] of by) {
      const g = name === 'pine' ? pine() : this.assets.mesh(name).geometry;
      g.computeBoundingBox();
      const height = g.boundingBox.max.y - g.boundingBox.min.y, low = g.boundingBox.min.y;
      const mesh = this.instanced(g, toy({ rim: 0.28 }), list.length, cast);
      list.forEach(([, x, y, s, turn], i) => {
        const k = s / height;
        place(mesh, i, x, -low * k - 0.03, -y, turn ?? r() * 6.28, k);
        const tone = 0.9 + r() * 0.16;
        mesh.setColorAt(i, C.setRGB(tone, tone, tone));
      });
    }
  }

  surroundings() {
    const r = this.random, t = this.theme, { w, h } = this, items = [], fence = [];
    // Fence right at the border, with gaps in the middle of the short sides.
    for (let x = 0; x < w; x += 1) for (const y of [-0.55, h + 0.55]) if (Math.abs(x + 0.5 - w / 2) > 1.6) fence.push([x + 0.5, y, 0]);
    for (let y = 0; y < h; y += 1) for (const x of [-0.55, w + 0.55]) fence.push([x, y + 0.5, Math.PI / 2]);
    const post = [roundedBox(0.16, 0.62, 0.16, 0.05, 0xb9783f, 1).translate(-0.5, 0.31, 0), roundedBox(1.0, 0.12, 0.09, 0.04, 0xd69a58, 1).translate(0, 0.42, 0), roundedBox(1.0, 0.12, 0.09, 0.04, 0xc98b4b, 1).translate(0, 0.2, 0)];
    if (t.snow) post.push(roundedBox(1.0, 0.07, 0.14, 0.03, 0xffffff, 1).translate(0, 0.5, 0), roundedBox(0.22, 0.1, 0.22, 0.05, 0xffffff, 1).translate(-0.5, 0.65, 0));
    const rail = this.instanced(merge(post), toy({ rim: 0.25 }), fence.length);
    fence.forEach(([x, y, turn], i) => place(rail, i, x, 0, -y, turn));

    const free = (x, y, d) => items.every((i) => (i[1] - x) ** 2 + (i[2] - y) ** 2 > d * d);
    const homes = t.snow ? [] : [['env.house_red', -3.1, h * 0.72, 3], ['env.house_blue', w + 3.1, h * 0.36, 3], ['env.house_red', w + 3.4, h - 3, 2.8], ['env.house_blue', -3.3, 5, 2.8], ['env.house_red', w * 0.22, h + 3, 3]];
    for (const [n, x, y, s] of homes) items.push([n, x, y, s, Math.atan2(w / 2 - x, y - h / 2)]);
    if (!t.snow) for (const [x, y] of [[-1.5, h * 0.62], [w + 1.5, h * 0.45], [-1.5, h * 0.2], [w + 1.5, h * 0.82], [w * 0.36, h + 1.5], [w * 0.64, h + 1.5]]) items.push(['env.lantern', x, y, 1.5, 0]);
    // Trees in two or three loose rows, everything smaller between them and the fence.
    for (let k = 0; k < 900; k++) {
      const x = -7.5 + r() * (w + 15), y = -5 + r() * (h + 13), out = Math.max(-x, x - w, -y, y - h);
      if (out < 2.3 || out > 7.5 || !free(x, y, 1.75)) continue;
      if (y < 0 && out < 3.2) continue; // the camera looks over the lower edge
      items.push([t.trees[Math.floor(r() * t.trees.length)], x, y, (y < 0 ? 1.9 : 2.7) + r() * 1.3]);
    }
    const small = t.snow ? ['env.rock_a', 'env.rock_b', 'env.rock_c'] : ['env.rock_a', 'env.rock_b', 'env.rock_c', 'env.rocks_moss', 'env.mushroom_red', 'env.mushroom_purple', 'env.flower_blue', 'env.flower_pink', 'env.flower_yellow', 'env.flower_pink', 'env.tuft_a', 'env.tuft_b', 'env.tuft_a'];
    const size = { 'env.rock_a': 0.55, 'env.rock_b': 0.6, 'env.rock_c': 0.5, 'env.rocks_moss': 0.9, 'env.mushroom_red': 0.6, 'env.mushroom_purple': 0.55, 'env.tuft_a': 0.45, 'env.tuft_b': 0.4 };
    for (let k = 0; k < 500; k++) {
      const x = -4 + r() * (w + 8), y = -3.5 + r() * (h + 8), out = Math.max(-x, x - w, -y, y - h);
      if (out < 1.05 || out > 3.2 || !free(x, y, 0.75)) continue;
      const n = small[Math.floor(r() * small.length)];
      items.push([n, x, y, (size[n] || 0.55) * (0.85 + r() * 0.5)]);
    }
    this.spread(items);
  }

  // A crate or a basket is gone: hide its instances, the cell becomes floor.
  breakTile(cell) {
    const list = this.slots.get(cell);
    this.tiles[cell] = FLOOR;
    if (!list) return;
    for (const { mesh, index } of list) {
      mesh.setMatrixAt(index, M.makeScale(0, 0, 0));
      mesh.instanceMatrix.needsUpdate = true;
    }
    this.slots.delete(cell);
  }

  dispose() {
    this.group.traverse((o) => { if (o.isMesh) { o.material.dispose(); if (!Object.values(this.assets.meshes).some((m) => m.geometry === o.geometry)) o.geometry.dispose(); o.dispose?.(); } });
  }
}

function pine() {
  const parts = [paint(new THREE.CylinderGeometry(0.1, 0.14, 0.5, 6).translate(0, 0.25, 0), 0x7a5236)];
  for (let i = 0; i < 3; i++) {
    const g = new THREE.ConeGeometry(0.78 - i * 0.19, 0.85, 9, 2).translate(0, 0.75 + i * 0.47, 0);
    const base = 0.75 + i * 0.47 - 0.425;
    parts.push(paint(g, (v) => (v.y - base > 0.35 ? 0xffffff : v.y - base > 0.1 ? 0xeaf4ff : 0x2f6b62)));
  }
  return merge(parts);
}
