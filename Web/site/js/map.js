// The arena: ground, walls, crates, tall grass, water, chests, the hollow stump and the land around, all from the tiles of the
// simulation's map. Sim (x, y) -> world (x, 0, -y). Models: KayKit (CC0), see Web/tools/kaykit.py.
import * as THREE from 'three';
import { THEMES, toy, shared, roundedBox, paint, merge, random, lerp, clamp, themeOf } from './look.js';

const FLOOR = 0, WALL = 1, CRATE = 2, BUSH = 3, WATER = 4, BOX = 5;
const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), C = new THREE.Color();
const place = (mesh, i, x, y, z, turn = 0, sx = 1, sy = sx, sz = sx) => mesh.setMatrixAt(i, M.compose(P.set(x, y, z), Q.setFromAxisAngle(UP, turn), S.set(sx, sy, sz)));
const NOISE = `
  float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y); }`;

export class ArenaMap {
  // style = entry of STYLES together with its table of places (`places`), or nothing for the toy look.
  constructor(assets, def, style = null) {
    const theme = themeOf(def.id);
    this.assets = assets;
    this.shade = style?.shade || 'toy';
    this.outline = !!style?.outline;
    this.def = def;
    this.w = def.width;
    this.h = def.height;
    this.name = theme;
    this.theme = (style?.places || THEMES)[theme];
    this.tiles = Uint8Array.from(def.tiles, (c) => +c);
    this.group = new THREE.Group();
    this.slots = new Map(); // cell -> [{mesh, index}] of things that can break
    this.glows = []; // [x, height, y, size, colour] of lanterns
    this.random = random(this.w * 131 + this.h * 7 + theme.length);
    this.own = []; // geometries made here
    this.floor();
    this.walls();
    this.grass();
    this.water();
    this.chests();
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

  kit(name) { return this.assets.mesh('kit.' + name).geometry; }
  material(options = {}) { return toy({ rim: 0.22, snow: this.theme.snow, ...options }); }

  // One plane. What lies where comes from a small picture of the map (4 dots a cell): bare earth, shade beside walls, wet edge.
  maskPicture() {
    const k = 4, pad = 4, W = (this.w + pad * 2) * k, H = (this.h + pad * 2) * k, data = new Uint8Array(W * H * 4), r = random(77);
    const wave = Array.from({ length: 5 }, () => [0.12 + r() * 0.25, 0.12 + r() * 0.25, r() * 6.28, r() * 6.28]);
    const earth = (x, y) => {
      // The two halves of a map mirror each other, so does the earth.
      const mx = Math.abs(x - this.w / 2), my = Math.abs(y - this.h / 2);
      let v = 0;
      for (const [a, b, p, q] of wave) v += Math.sin(mx * a * 2 + p) * Math.sin(my * b * 2 + q);
      const lane = Math.exp(-((mx - 1.5 - Math.sin(my * 0.45) * 1.6) ** 2) / 3.2) * 1.1, hub = Math.exp(-(mx * mx + my * my) / 16) * 1.6;
      return clamp(v * 0.42 + lane + hub - 0.25, 0, 1);
    };
    for (let j = 0; j < H; j++)
      for (let i = 0; i < W; i++) {
        const x = (i + 0.5) / k - pad, y = (j + 0.5) / k - pad, o = (j * W + i) * 4, inside = x > 0 && y > 0 && x < this.w && y < this.h;
        let shade = 0, wet = 0, bush = 0;
        for (let a = 0; a < 8; a++) {
          const n = this.at(Math.floor(x + Math.cos(a * 0.785) * 0.45), Math.floor(y + Math.sin(a * 0.785) * 0.45));
          if (n === WALL || n === CRATE || n === BOX) shade += 0.125;
          if (n === WATER) wet += 0.125;
          if (n === BUSH) bush += 0.125;
        }
        data[o] = 255 * (inside ? earth(x, y) * (1 - bush) : 0);
        data[o + 1] = 255 * clamp(shade + bush * 0.55, 0, 1);
        data[o + 2] = 255 * wet;
        data[o + 3] = inside ? 255 : 0;
      }
    this.mask = new THREE.DataTexture(data, W, H);
    this.mask.magFilter = this.mask.minFilter = THREE.LinearFilter;
    this.mask.needsUpdate = true;
    return [-pad, -pad, W / k, H / k];
  }

  floor() {
    const t = this.theme, area = this.maskPicture();
    const ground = new THREE.PlaneGeometry(this.w + 90, this.h + 90).rotateX(-Math.PI / 2).translate(this.w / 2, 0, -this.h / 2);
    this.own.push(ground);
    const material = new THREE.MeshLambertMaterial({ color: 0xffffff });
    const color = (hex) => ({ value: new THREE.Color(hex) });
    const uniforms = { uTime: shared.time, uMask: { value: this.mask }, uArea: { value: new THREE.Vector4(...area) }, uSize: { value: new THREE.Vector2(this.w, this.h) },
      uGrass: color(t.grass), uDark: color(t.grassDark), uLight: color(t.grassLight), uDirt: color(t.dirt), uEdge: color(t.dirtEdge), uFar: color(t.far) };
    material.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, uniforms);
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vAt;').replace('#include <begin_vertex>', '#include <begin_vertex>\n  vAt = vec2(position.x, -position.z);');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
        varying vec2 vAt; uniform float uTime; uniform sampler2D uMask; uniform vec4 uArea; uniform vec2 uSize;
        uniform vec3 uGrass; uniform vec3 uDark; uniform vec3 uLight; uniform vec3 uDirt; uniform vec3 uEdge; uniform vec3 uFar; ${NOISE}`)
        .replace('#include <map_fragment>', `
          vec4 m = texture2D(uMask, clamp((vAt - uArea.xy) / uArea.zw, 0.0, 1.0));
          float n1 = noise(vAt * 0.55), n2 = noise(vAt * 2.3 + 7.0), n3 = noise(vAt * 7.0 + 3.0);
          float checker = mod(floor(vAt.x) + floor(vAt.y), 2.0);
          vec3 grass = mix(uGrass, uDark, smoothstep(0.35, 0.75, n1 * 0.7 + n2 * 0.3) * 0.75);
          grass = mix(grass, uLight, smoothstep(0.72, 0.8, n2 * 0.55 + n3 * 0.45) * 0.55);
          grass *= 1.0 - checker * 0.07 * m.a;
          float e = m.r + (n2 - 0.5) * 0.42 + (n3 - 0.5) * 0.2;
          float bare = smoothstep(0.5, 0.54, e), lip = smoothstep(0.42, 0.5, e) * (1.0 - smoothstep(0.52, 0.66, e));
          vec3 earth = mix(uDirt, uEdge, smoothstep(0.55, 0.9, noise(vAt * 1.4 + 20.0)) * 0.35 + step(0.8, n3) * 0.16);
          earth *= 1.0 - checker * 0.03;
          vec3 c = mix(grass, earth, bare);
          c = mix(c, uEdge * 0.86, lip * 0.55);
          c = mix(c, uEdge, smoothstep(0.25, 0.6, m.b + (n2 - 0.5) * 0.3) * 0.7);
          c = mix(uFar * (0.86 + n1 * 0.24), c, smoothstep(0.0, 0.7, m.a));
          c *= 1.0 - m.g * 0.42;
          c *= 1.0 - 0.13 * smoothstep(0.5, 0.72, noise(vAt * 0.11 + vec2(uTime * 0.035, uTime * 0.02))); // cloud shade drifting by
          diffuseColor.rgb = c;`);
    };
    material.customProgramCacheKey = () => 'ground';
    this.add(new THREE.Mesh(ground, material));
  }

  // [name, x, y, scale, turn, height, tone]: one instanced mesh for each model.
  spread(items, cast = true, options = {}) {
    // Split by place, so that what the camera does not see costs nothing.
    const by = new Map(), out = [], stuff = this.material(options);
    items.forEach((i) => { const key = `${i[0]}|${Math.floor(i[1] / 17)}|${Math.floor(i[2] / 15)}`; (by.get(key) || by.set(key, []).get(key)).push(i); });
    for (const [key, list] of by) {
      const mesh = this.instanced(this.kit(key.split('|')[0]), stuff, list.length, cast);
      mesh.frustumCulled = true;
      list.forEach(([, x, y, s, turn = 0, up = 0, tone = 1, tall = 1], i) => {
        place(mesh, i, x, up, -y, turn, s, s * tall, s);
        mesh.setColorAt(i, Array.isArray(tone) ? C.setRGB(...tone) : C.setRGB(tone, tone, tone));
        out.push({ mesh, index: i, item: list[i] });
      });
    }
    return out;
  }

  walls() {
    const t = this.theme, r = this.random, items = [], tops = [], tint = (list, k) => list.map((v) => v * k);
    for (const [x, y] of this.cells(WALL)) {
      const k = 0.93 + r() * 0.12, q = r(), moss = this.name === 'glade' ? 0.35 : 0.12, turn = (Math.floor(r() * 4) * Math.PI) / 2;
      items.push(['block', x + 0.5, y + 0.5, 0.462, turn, -0.1, tint(t.stone, k), 1.2]);
      tops.push([q < moss ? (q < moss / 2 ? 'top_weeds_a' : 'top_weeds_b') : q < 0.55 ? (q < 0.45 ? 'top_broken_a' : 'top_broken_b') : 'top', x + 0.5, y + 0.5, 0.505, turn, 1.03, tint(t.top, k), 1.3]);
    }
    this.spread(items, true, { rim: 0.1 });
    this.spread(tops, true, { rim: 0.1 });
    const crates = [];
    for (const [x, y, cell] of this.cells(CRATE)) {
      const barrel = r() < 0.32, turn = (Math.floor(r() * 4) * Math.PI) / 2 + (r() - 0.5) * 0.2;
      crates.push([barrel ? 'barrel' : 'crate', x + 0.5, y + 0.5, barrel ? 0.98 : 0.94, turn, 0, 1.12 + r() * 0.2]);
      crates[crates.length - 1].cell = cell;
    }
    this.breakable(crates, 0.55);
  }

  breakable(items, snow = 0) { for (const { mesh, index, item } of this.spread(items, true, { lift: 0.08, snow: this.theme.snow * snow })) (this.slots.get(item.cell) || this.slots.set(item.cell, []).get(item.cell)).push({ mesh, index }); }

  chests() {
    const items = [], r = this.random;
    for (const [x, y, cell] of this.cells(BOX)) { const i = ['chest', x + 0.5, y + 0.5, 0.56, (r() - 0.5) * 0.7, 0, 1.3]; i.cell = cell; items.push(i); }
    this.breakable(items);
    this.gold = items.map((i) => [i[1], i[2], i.cell]);
  }

  grass() {
    const t = this.theme, cells = [...this.cells(BUSH)], r = this.random, blades = [];
    const root = new THREE.Color(t.bladeRoot), mid = new THREE.Color(t.bladeMid), tip = new THREE.Color(t.bladeTip);
    // Broad folded leaves in two rings: reads as one plump bush from above.
    for (let k = 0; k < 9; k++) {
      const ring = k < 3 ? 0 : 1, a = (k / (ring ? 6 : 3)) * Math.PI * 2 + ring * 0.4, far = ring ? 0.15 : 0.05, lean = ring ? 0.34 : 0.12, height = (ring ? 0.88 : 1.12) + ((k * 37) % 10) * 0.018, wide = 0.15;
      const p = [], c = [], index = [], cos = Math.cos(a), sin = Math.sin(a), rows = 4;
      for (let j = 0; j <= rows; j++) {
        const h = j / rows, w = wide * (j === rows ? 0 : Math.sin((0.28 + h * 0.62) * Math.PI)), out = far + lean * h * h, y = height * (h - 0.14 * h * h * h * (ring ? 1 : 0.3));
        C.lerpColors(h < 0.45 ? root : mid, h < 0.45 ? mid : tip, h < 0.45 ? h / 0.45 : (h - 0.45) / 0.55);
        for (const side of [-1, 0, 1]) {
          const o = out + (side ? 0.045 : 0);
          p.push(cos * o - sin * w * side, y, sin * o + cos * w * side);
          const tone = side < 0 ? 0.82 : side > 0 ? 1.0 : 1.12;
          c.push(C.r * tone, C.g * tone, C.b * tone);
        }
        if (j < rows) { const b = j * 3; for (const [q, s] of [[0, 1], [1, 2]]) index.push(b + q, b + 3 + q, b + s, b + s, b + 3 + q, b + 3 + s); }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
      g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
      g.setIndex(index);
      g.computeVertexNormals();
      blades.push(g);
    }
    const clump = merge(blades);
    this.own.push(clump);
    // Normals point up: a soft carpet of light instead of noise.
    const n = clump.attributes.normal, p = clump.attributes.position;
    for (let i = 0; i < n.count; i++) { P.set(p.getX(i) * 1.2, 0.9, p.getZ(i) * 1.2).normalize(); n.setXYZ(i, P.x, P.y, P.z); }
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
          transformed.y *= 1.0 - vSee * 0.45;`);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vSee;')
        .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n  normal = normalize(vNormal);')
        .replace('#include <clipping_planes_fragment>', `
          vec2 cell = floor(mod(gl_FragCoord.xy, 4.0));
          float order = mod(cell.x * 5.0 + cell.y * 7.0 + cell.x * cell.y * 3.0, 16.0) / 16.0;
          if (vSee * 0.5 > order) discard;`);
    };
    material.customProgramCacheKey = () => 'grass';
    const per = 5, by = new Map();
    for (const c of cells) { const key = Math.floor(c[0] / 12) * 100 + Math.floor(c[1] / 12); (by.get(key) || by.set(key, []).get(key)).push(c); }
    for (const list of by.values()) this.meadow(clump, material, list, per);
  }

  meadow(clump, material, cells, per) {
    const r = this.random, mesh = this.instanced(clump, material, cells.length * per, false);
    mesh.frustumCulled = true;
    let i = 0;
    for (const [x, y] of cells)
      for (let k = 0; k < per; k++) {
        const ox = k === 4 ? 0.5 : 0.22 + (k % 2) * 0.56, oy = k === 4 ? 0.5 : 0.22 + (k >> 1) * 0.56, tone = 0.84 + r() * 0.26;
        place(mesh, i, x + ox + (r() - 0.5) * 0.14, 0, -y - oy + (r() - 0.5) * 0.14, r() * 6.28, 1.0 + r() * 0.14, 0.82 + r() * 0.26);
        mesh.setColorAt(i++, C.setRGB(tone * (0.94 + r() * 0.12), tone, tone * (0.94 + r() * 0.1)));
      }
  }

  water() {
    const t = this.theme, cells = [...this.cells(WATER)], r = this.random;
    if (!cells.length) return;
    const g = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
    this.own.push(g);
    const material = new THREE.ShaderMaterial({
      uniforms: { uTime: shared.time, uDeep: { value: new THREE.Color(t.waterDeep) }, uLight: { value: new THREE.Color(t.waterLight) }, uMask: { value: this.mask }, uArea: { value: new THREE.Vector4(-4, -4, this.w + 8, this.h + 8) } },
      vertexShader: 'varying vec2 vAt; void main() { vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0); vAt = w.xz; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: `uniform float uTime; uniform vec3 uDeep; uniform vec3 uLight; uniform sampler2D uMask; uniform vec4 uArea; varying vec2 vAt;
        float cells(vec2 p) { vec2 i = floor(p), f = fract(p); float a = 1.0, b = 1.0;
          for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 g = vec2(float(x), float(y));
            vec2 o = fract(sin(vec2(dot(i + g, vec2(127.1, 311.7)), dot(i + g, vec2(269.5, 183.3)))) * 43758.5);
            o = 0.5 + 0.45 * sin(uTime * 0.9 + 6.28 * o); float d = length(g + o - f); if (d < a) { b = a; a = d; } else if (d < b) b = d; }
          return b - a; }
        void main() { vec2 q = vec2(vAt.x, -vAt.y);
          float deep = texture2D(uMask, (q - uArea.xy) / uArea.zw).b; // 1 in the middle, less near the bank
          float line = 1.0 - smoothstep(0.02, 0.12, cells(vAt * 1.1)); float wave = 0.5 + 0.5 * sin(vAt.x * 1.1 + vAt.y * 1.7 + uTime);
          float shore = 1.0 - smoothstep(0.45, 0.98, deep + sin(uTime * 1.6 + vAt.x * 3.0 + vAt.y * 2.0) * 0.05);
          vec3 c = mix(uDeep, uLight, 0.16 * wave + line * 0.4 + shore * 0.55);
          c = mix(c, vec3(1.0), smoothstep(0.62, 0.7, shore) * 0.55);
          gl_FragColor = vec4(c, 1.0);
          #include <colorspace_fragment>
        }`,
    });
    const mesh = this.instanced(g, material, cells.length, false, false);
    cells.forEach(([x, y], i) => place(mesh, i, x + 0.5, 0.02, -y - 0.5));
    const stones = [], plants = [], toy = this.shade === 'toy';
    for (const [x, y] of cells) {
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]])
        if (this.at(x + dx, y + dy) !== WATER) for (const k of [-0.36, 0, 0.36]) {
          stones.push(this.bank(x + 0.5 + dx * 0.52 + dy * k, y + 0.5 + dy * 0.52 + dx * k, r));
        }
      if (toy && this.name !== 'snow' && r() < 0.5) plants.push([r() < 0.5 ? 'waterlily_a' : 'waterlily_b', x + 0.25 + r() * 0.5, y + 0.25 + r() * 0.5, 2.6 + r(), r() * 6.28, 0.035, 1.5]);
      if (toy && r() < 0.25) plants.push([['waterplant_a', 'waterplant_b', 'waterplant_c'][Math.floor(r() * 3)], x + 0.2 + r() * 0.6, y + 0.2 + r() * 0.6, 3, r() * 6.28, 0.02, 1.3]);
    }
    this.spread(stones);
    this.spread(plants, false, { snow: 0 });
  }

  // One stone of the bank.
  bank(x, y, r) {
    const t = C.set(this.theme.bank), v = (0.9 + r() * 0.35) * 2.6;
    return [['rock_a', 'rock_b', 'rock_c', 'rock_d'][Math.floor(r() * 4)], x, y, 1.15 + r() * 0.5, r() * 6.28, -0.03, [t.r * v, t.g * v, t.b * v]];
  }

  hollow() {
    if (this.def.hollowX < 0) return;
    const g = this.assets.mesh('env.stump_hollow').geometry, m = new THREE.Mesh(g, this.material({ lift: 0.1 }));
    if (!g.boundingBox) g.computeBoundingBox();
    m.position.set(this.def.hollowX + 0.5, 0, -this.def.hollowY - 0.5);
    m.scale.setScalar(1.6 / (g.boundingBox.max.x - g.boundingBox.min.x));
    this.stump = this.add(m, true);
  }

  // Little things on free cells: tufts, flowers, pebbles; banners on the walls next to each side's home.
  details() {
    const r = this.random, t = this.theme, items = [], tufts = [], flowers = [], leaves = [];
    for (const [x, y] of this.cells(FLOOR)) {
      if (x === this.def.hollowX && y === this.def.hollowY) continue;
      const k = r(), px = x + r(), py = y + r();
      if (k < 0.05) items.push([['rock_a', 'rock_b', 'rock_d'][Math.floor(r() * 3)], px, py, 0.6 + r() * 0.5, r() * 6.28, -0.02, 1.4]);
      else if (k < 0.2) tufts.push([px, py]);
      else if (k < 0.26 && this.name === 'glade') flowers.push([px, py]);
      else if (k < 0.23 && this.name === 'fall') items.push([r() < 0.6 ? 'pumpkin_orange_small' : 'pumpkin_yellow_small', px, py, 0.6 + r() * 0.35, r() * 6.28, 0, 1.2]);
      else if (k < 0.33 && this.name === 'fall') leaves.push([px, py]);
    }
    this.spread(items, false);
    const blade = [];
    for (let i = 0; i < 5; i++) blade.push(paint(new THREE.ConeGeometry(0.035, 0.24, 3).translate(0, 0.1, 0).rotateZ((i - 2) * 0.32).rotateY(i * 1.9), (v) => (v.y > 0.12 ? t.grassLight : t.grassDark)));
    const tuft = merge(blade);
    this.own.push(tuft);
    const grass = this.instanced(tuft, new THREE.MeshLambertMaterial({ vertexColors: true }), tufts.length, false);
    tufts.forEach(([x, y], i) => place(grass, i, x, 0, -y, r() * 6.28, 0.9 + r() * 0.7));
    if (leaves.length) {
      const parts = [];
      for (let i = 0; i < 4; i++) parts.push(paint(new THREE.CircleGeometry(0.075, 5).scale(1, 0.62, 1).rotateX(-Math.PI / 2 + 0.2).rotateY(i * 1.7).translate(Math.cos(i * 2.4) * 0.24 * (i % 3), 0.03, Math.sin(i * 2.4) * 0.24 * (i % 3)), 0xffffff));
      const leaf = merge(parts), mesh = this.instanced(leaf, new THREE.MeshLambertMaterial({ vertexColors: true }), leaves.length, false);
      this.own.push(leaf);
      leaves.forEach(([x, y], i) => { place(mesh, i, x, 0, -y, r() * 6.28, 1 + r() * 0.8); mesh.setColorAt(i, C.setHex([0xff8a2a, 0xffc23a, 0xe0522a][Math.floor(r() * 3)])); });
    }
    if (flowers.length) {
      const petals = [paint(new THREE.CylinderGeometry(0.012, 0.012, 0.16, 3).translate(0, 0.08, 0), t.grassDark), paint(new THREE.IcosahedronGeometry(0.035, 0).translate(0, 0.19, 0), 0xffc93a)];
      for (let i = 0; i < 5; i++) petals.push(paint(new THREE.IcosahedronGeometry(0.045, 0).scale(1, 0.4, 1).translate(Math.cos(i * 1.257) * 0.06, 0.175, Math.sin(i * 1.257) * 0.06), 0xffffff));
      const flower = merge(petals), mesh = this.instanced(flower, new THREE.MeshLambertMaterial({ vertexColors: true }), flowers.length, false);
      this.own.push(flower);
      flowers.forEach(([x, y], i) => { place(mesh, i, x, 0, -y, r() * 6.28, 1 + r() * 0.6); mesh.setColorAt(i, C.setHex([0xffffff, 0xffb3d9, 0xffe27a, 0xb9c8ff][Math.floor(r() * 4)])); });
    }
  }

  surroundings() {
    const r = this.random, t = this.theme, { w, h } = this, items = [], low = [], side = [], name = this.name, big = w > 30;
    const taken = [], free = (x, y, d) => taken.every((i) => (i[0] - x) ** 2 + (i[1] - y) ** 2 > (d + i[2]) ** 2);
    const put = (n, x, y, s, turn = 0, room = 1, up = 0, tone = 1.15) => { items.push([n, x, y, s, turn, up, tone]); taken.push([x, y, room]); };
    // The border: a low wall, a palisade or an iron fence.
    if (t.fence === 'fence') {
      for (let x = 1; x < w; x += 2) for (const y of [-0.5, h + 0.5]) side.push([t.fence, x, y, 0.5, 0, 0, 1.25]);
      for (let y = 1; y < h; y += 2) for (const x of [-0.5, w + 0.5]) side.push([t.fence, x, y, 0.5, Math.PI / 2, 0, 1.25]);
    } else {
      // The models stand one unit to the left of their origin.
      const s = 1.75, step = 2, wide = t.fence === 'fence_stone_straight' ? 1.25 : 1.1;
      const rail = (x, y, turn) => { const c = Math.cos(turn), n = Math.sin(turn); side.push([t.fence, x + c * s, y + n * s, s, turn, 0, wide]); };
      for (let y = 1; y < h + 1; y += step) { rail(-0.55, y, 0); rail(w + 0.55, y, 0); }
      for (let x = 1; x < w + 1; x += step) { rail(x, -0.55, Math.PI / 2); rail(x, h + 0.55, Math.PI / 2); }
    }
    this.spread(side);
    const face = (x, y) => Math.atan2(w / 2 - x, y - h / 2);
    if (name === 'fall') {
      put('crypt', w / 2, h + 5.4, 0.75, 0, 4);
      for (const [n, x, y, s] of [['pumpkin_orange_jackolantern', -1.9, h * 0.3, 1.1], ['pumpkin_yellow_jackolantern', w + 1.9, h * 0.62, 1.1], ['pumpkin_orange_jackolantern', w * 0.3, h + 1.9, 1.1], ['pumpkin_yellow_jackolantern', w * 0.72, h + 1.9, 1.1]]) put(n, x, y, s, face(x, y), 0.8);
      for (let k = 0; k < 44; k++) { const s = k % 2, x = s ? -1.6 - r() * 1.4 : w + 1.6 + r() * 1.4, y = r() * h; if (free(x, y, 0.9)) put(['grave_a', 'grave_b', 'gravestone', 'pumpkin_orange', 'pumpkin_yellow', 'shrine_candles', 'bench_decorated', 'ribcage'][k % 8], x, y, 0.62, face(x, y) + (r() - 0.5) * 0.4, 0.7); }
    } else {
      // A village on the glade and a mountain hamlet in the snow: towers of both sides, houses, a mill.
      const snow = name === 'snow', mid = w / 2;
      put('castle_blue', mid, h + 6.4, 2.3, 0, 3.4);
      put('tower_a_red', mid - 5.6, h + 2.9, 1.9, 0, 1.3); put('tower_a_red', mid + 5.6, h + 2.9, 1.9, 0, 1.3);
      put('tower_a_blue', -2.6, 2.5, 1.9, 0, 1.3); put('tower_a_blue', w + 2.6, 2.5, 1.9, 0, 1.3);
      const homes = ['home_b_red', 'home_a_blue', 'home_b_blue', 'home_a_yellow', 'home_b_green', 'home_a_red'], ys = big ? [6, 11, 17, 22, 28, 34, 40] : [7.5, 13, 18.5, 24, 28.5];
      ys.forEach((y, i) => { for (const s of [0, 1]) { const x = s ? w + 3.1 : -3.1; if ((i * 2 + s) % 5 === 3) put(snow ? 'tent' : 'windmill_blue', x + (s ? 0.4 : -0.4), y, snow ? 4 : 2.9, face(x, y), 1.8); else if ((i * 2 + s) % 7 === 5) put('market_red', x + (s ? 0.3 : -0.3), y, 2.1, face(x, y), 1.8); else put(homes[(i * 2 + s) % 6], x, y, 2.5, face(x, y), 1.7); } });
      for (const [n, x, y, s] of [['well_blue', -1.75, h * 0.53, 1.6], ['wheelbarrow', w + 1.7, h * 0.36, 2.4], ['target', -1.7, h * 0.2, 3.2], ['boxes', w + 1.9, h * 0.7, 0.42], ['crates', -1.7, h * 0.78, 0.6], ['boxes', mid - 3, h + 1.9, 0.42], ['crates', mid + 3.1, h + 1.8, 0.6]]) if (free(x, y, 0.8)) put(n, x, y, s, face(x, y), 0.8);
      if (!snow) for (const [x, y] of [[-6.5, h * 0.4], [w + 6.6, h * 0.55], [-6.4, h * 0.85]]) put('hills_a', x, y, 2.6, r() * 6, 2.2);
      else for (const [x, y] of [[-7, h * 0.35], [w + 7, h * 0.5], [-7, h * 0.8], [w + 7, h * 0.95]]) put('mountain_b', x, y, 2.6, r() * 6, 2.4);
    }
    // Lanterns along the sides.
    const lamps = [];
    for (let y = 3; y < h; y += name === 'fall' ? 6 : 9) for (const s of [0, 1]) { const x = s ? w + 1.15 : -1.15; if (free(x, y, 0.3)) { lamps.push([name === 'fall' ? 'post_lantern' : 'lantern_standing', x, y, name === 'fall' ? 0.6 : 0.9, s ? -Math.PI / 2 : Math.PI / 2, 0, 1.3]); const reach = name === 'fall' ? 0.6 : 0; this.glows.push([x + (s ? -reach : reach), name === 'fall' ? 1.25 : 0.45, y, name === 'fall' ? 1.5 : 0.8, 0xffb648]); taken.push([x, y, 0.4]); } }
    this.spread(lamps);
    // Trees in loose rows, rocks and smaller things between them and the fence.
    for (let k = 0; k < 1500; k++) {
      const x = -8 + r() * (w + 16), y = -6 + r() * (h + 16), out = Math.max(-x, x - w, -y, y - h);
      if (out < 1.7 || out > 9 || !free(x, y, 0.95)) continue;
      if (y < 0 && out < 2.6) continue; // the camera looks over the lower edge
      const tree = t.trees[Math.floor(r() * t.trees.length)], s = (y < 0 ? 0.3 : 0.38) + r() * 0.17 + (out > 4 ? 0.08 : 0);
      if (name === 'fall' && r() < 0.1) put(r() < 0.5 ? 'tree_dead_large' : 'tree_dead_medium', x, y, 0.55, r() * 6.28, 0.8); else put(tree, x, y, s, r() * 6.28, 0.75, 0, 0.98 + r() * 0.3);
    }
    for (let k = 0; k < 420; k++) {
      const x = -3.4 + r() * (w + 6.8), y = -3.4 + r() * (h + 6.8), out = Math.max(-x, x - w, -y, y - h);
      if (out < 0.95 || out > 3.2 || !free(x, y, 0.35)) continue;
      low.push([['rock_a', 'rock_b', 'rock_c', 'rock_d', 'rock_e'][Math.floor(r() * 5)], x, y, 1.2 + r() * 1.3, r() * 6.28, -0.03, 1.25]);
      taken.push([x, y, 0.35]);
    }
    this.spread(items);
    this.spread(low);
  }

  // A crate or a chest is gone: hide its instances, the cell becomes floor.
  breakTile(cell) {
    const list = this.slots.get(cell);
    this.tiles[cell] = FLOOR;
    this.gold = this.gold.filter((g) => g[2] !== cell);
    if (!list) return;
    for (const { mesh, index } of list) {
      mesh.setMatrixAt(index, M.makeScale(0, 0, 0));
      mesh.instanceMatrix.needsUpdate = true;
    }
    this.slots.delete(cell);
  }

  dispose() {
    for (const g of this.own) g.dispose();
    this.mask.dispose();
    this.group.traverse((o) => { if (o.isMesh) { o.material.dispose(); o.dispose?.(); } });
  }
}
