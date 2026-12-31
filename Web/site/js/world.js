// The picture of a match: camera, light, map, fighters, projectiles, areas, pickups and the reaction to every event.
import * as THREE from 'three';
import { ArenaMap } from './map.js';
import { Realm } from './realm.js';
import { mood } from './paint.js';
import { STYLES } from './styles.js';
import { makeShrine } from './shrine.js';
import { Hero, HEROES } from './heroes.js';
import { Effects, DOT, BALL, STAR, RING, PUFF, CHIP, CROSS, DISC, TELEGRAPH, CONE, LANE, SHADOW, TEAM as RING_MARK, MARK } from './fx.js';
import { TEAM, THEMES, themeOf, shared, toy, dress, roundedBox, merge, paint, clamp, lerp, random } from './look.js';
import { EVENT, MODE, TICK } from './sim.js';

const V = new THREE.Vector3(), W = new THREE.Vector3(), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), C = new THREE.Color();
const PITCH = (55 * Math.PI) / 180;
const heading = (x, y) => Math.atan2(x, -y);
const DELIVERY = { projectile: 1, cone: 2, dash: 3, self: 4, buff: 5, lob: 6, place: 7, hook: 8 };

export class World {
  constructor(renderer, assets, style = 'toy') {
    this.renderer = renderer;
    this.assets = assets;
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(35, 1, 1, 90);
    this.hemi = new THREE.HemisphereLight(0xffffff, 0xffffff, 1);
    this.sun = new THREE.DirectionalLight(0xffffff, 1);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(1536, 1536);
    this.sun.shadow.bias = -0.0006;
    this.sun.shadow.normalBias = 0.03;
    this.sun.shadow.radius = 3;
    this.scene.add(this.hemi, this.sun, this.sun.target);
    this.fx = new Effects(this.scene);
    this.heroes = [];
    this.focus = new THREE.Vector3();
    this.shake = 0;
    this.texts = [];
    this.shots = this.pool(new THREE.SphereGeometry(1, 12, 8), new THREE.MeshBasicMaterial({ color: 0xffffff }), 160);
    this.acorns = this.pool(assets.mesh('env.acorn').geometry, toy({ rim: 0.5, shine: 0.3 }), 40);
    const gem = (tones) => { // cut crystal, 1 high, stands on its point
      const g = new THREE.CylinderGeometry(0.3, 0.24, 0.42, 6, 1, true).translate(0, 0.52, 0), top = new THREE.ConeGeometry(0.3, 0.27, 6, 1, true).translate(0, 0.865, 0), low = new THREE.ConeGeometry(0.24, 0.31, 6, 1, true).rotateX(Math.PI).translate(0, 0.155, 0);
      const m = merge([g, top, low].map((x) => { const f = x.toNonIndexed(); f.computeVertexNormals(); f.deleteAttribute('uv'); let k = 0; return paint(f, () => tones[Math.floor(k++ / 3) % tones.length]); }));
      return m;
    };
    this.gems = this.pool(gem([0x37c4ff, 0x7fe4ff, 0x2a9cf0, 0xb4f4ff]), toy({ rim: 0.9, lift: 0.55, shine: 0.9 }), 40);
    this.suns = this.pool(gem([0xffb42e, 0xffd868, 0xff9a1c, 0xfff0b0]), toy({ rim: 0.9, lift: 0.55, shine: 0.9 }), 12);
    this.golden = this.pool(assets.mesh('env.acorn_gold').geometry, toy({ rim: 0.7, shine: 0.6 }), 12);
    this.berries = this.pool(paint(new THREE.IcosahedronGeometry(0.2, 2), 0xff3f86), toy({ rim: 0.6, shine: 0.5 }), 64);
    this.flasks = this.pool(assets.mesh('kit.flask').geometry, toy({ rim: 0.6, lift: 0.35 }), 24);
    const bang = merge([paint(new THREE.IcosahedronGeometry(0.24, 2), (v) => (Math.abs(v.y) < 0.07 ? 0xffe06b : 0xff5fae)), paint(new THREE.CylinderGeometry(0.03, 0.03, 0.16, 5).translate(0, 0.3, 0), 0x5a3a2a), paint(new THREE.IcosahedronGeometry(0.06, 0).translate(0, 0.4, 0), 0xfff3a8)]);
    this.bangs = this.pool(bang, toy({ rim: 0.6, lift: 0.3 }), 24);
    const roller = merge([paint(new THREE.IcosahedronGeometry(0.62, 1), (v) => (Math.sin(v.x * 9) + Math.sin(v.y * 9) > 0 ? 0xff7ac0 : 0xffe06b)), paint(new THREE.TorusGeometry(0.66, 0.08, 6, 20), 0xffffff)]);
    this.rollers = this.pool(roller, toy({ rim: 0.7, shine: 0.9 }), 6);
    const mine = merge([paint(new THREE.CylinderGeometry(0.3, 0.36, 0.2, 12).translate(0, 0.1, 0), 0xff5fae), paint(new THREE.SphereGeometry(0.2, 12, 8).translate(0, 0.24, 0), 0xffe06b)]);
    this.mines = this.pool(mine, toy({ rim: 0.5 }), 12);
    this.dome = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: { uTime: shared.time, uColor: { value: new THREE.Color(0xffc24a) } },
      vertexShader: 'varying vec3 vN; varying vec3 vV; varying vec3 vP; void main() { vec4 w = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-w.xyz); vP = position; gl_Position = projectionMatrix * w; }',
      fragmentShader: `uniform float uTime; uniform vec3 uColor; varying vec3 vN; varying vec3 vV; varying vec3 vP;
        void main() { float edge = pow(1.0 - abs(dot(vN, vV)), 2.0); float flow = 0.5 + 0.5 * sin(vP.y * 14.0 - uTime * 3.0 + sin(vP.x * 6.0) * 1.5);
          gl_FragColor = vec4(mix(uColor, vec3(1.0), edge * 0.6), 0.12 + edge * 0.6 + flow * 0.07);
          #include <colorspace_fragment>
        }`,
    });
    this.domes = Array.from({ length: 3 }, () => {
      const m = new THREE.Mesh(new THREE.SphereGeometry(1, 28, 14, 0, Math.PI * 2, 0, Math.PI / 2), this.dome);
      m.visible = false;
      m.renderOrder = 4;
      this.scene.add(m);
      return m;
    });
    this.mist = new THREE.Mesh(new THREE.PlaneGeometry(1, 1, 48, 48).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: { uTime: shared.time, uSafe: { value: new THREE.Vector4() }, uSize: { value: new THREE.Vector2(1, 1) } },
      // Knee-high inside, over the tree tops outside the fence.
      vertexShader: 'uniform vec2 uSize; varying vec2 vAt; void main() { vec4 w = modelMatrix * vec4(position, 1.0); vAt = w.xz; vec2 o = max(-w.xz * vec2(1.0, -1.0), (w.xz - vec2(uSize.x, 0.0)) * vec2(1.0, -1.0) - vec2(0.0, uSize.y)); w.y += 5.5 * smoothstep(0.6, 2.2, max(o.x, o.y)); gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: `uniform float uTime; uniform vec4 uSafe; varying vec2 vAt;
        float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5); }
        float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
        void main() { vec2 lo = uSafe.xy - vAt, hi = vAt - uSafe.zw; float out1 = max(max(lo.x, hi.x), max(lo.y, hi.y));
          float n = noise(vAt * 0.7 + uTime * 0.25) * 0.6 + noise(vAt * 1.6 - uTime * 0.35) * 0.4;
          float a = smoothstep(0.0, 1.4, out1 + n * 0.9 - 0.45); if (a < 0.01) discard;
          vec3 c = mix(vec3(0.27, 0.12, 0.5), vec3(0.75, 0.42, 1.0), n);
          float rim = smoothstep(0.5, 0.0, abs(out1 - 0.1)) * 0.5;
          gl_FragColor = vec4(c + rim, a * 0.8);
          #include <colorspace_fragment>
        }` }));
    this.mist.position.y = 0.95;
    this.mist.renderOrder = 3;
    this.mist.visible = false;
    this.scene.add(this.mist);
    this.setStyle(style);
  }

  // Another look for everything that is built from now on; call showcase() or begin() after it.
  setStyle(style) {
    this.clear();
    if (this.stage) { this.scene.remove(this.stage); this.stage.traverse((o) => { if (o.isMesh) { o.material.dispose(); o.geometry.dispose(); } }); this.stage = null; }
    this.style = style;
    this.lookNow = STYLES[style];
    this.renderer.toneMapping = this.lookNow.tone ? THREE.ACESFilmicToneMapping : THREE.NoToneMapping;
    this.renderer.toneMappingExposure = this.lookNow.tone || 1;
    this.fx.real.value = style === 'legends' ? 1 : style === 'comic' ? 2 : 0;
  }

  // Many copies of one shape, filled anew every frame.
  pool(geometry, material, count) {
    const m = new THREE.InstancedMesh(geometry, material, count);
    m.setColorAt(0, C.setHex(0xffffff));
    m.frustumCulled = false;
    m.castShadow = !(material instanceof THREE.MeshBasicMaterial);
    m.count = 0;
    this.scene.add(m);
    return m;
  }

  put(pool, x, y, z, turn, sx, sy = sx, sz = sx, color = 0xffffff, axis = UP) {
    if (pool.count >= pool.instanceMatrix.count) return;
    pool.setMatrixAt(pool.count, M.compose(V.set(x, y, z), Q.setFromAxisAngle(axis, turn), S.set(sx, sy, sz)));
    pool.setColorAt(pool.count++, C.set(color));
  }

  light(theme) {
    const t = (this.lookNow.places || THEMES)[theme];
    if (t.key) { mood.uKey.value.setHex(t.key); mood.uCool.value.setHex(t.cool); }
    this.scene.background = new THREE.Color(t.sky);
    this.hemi.color.setHex(t.hemiSky);
    this.hemi.groundColor.setHex(t.hemiGround);
    this.hemi.intensity = t.hemiPower;
    this.sun.color.setHex(t.sun);
    this.sun.intensity = t.sunPower;
  }

  clear() {
    if (this.map) { this.scene.remove(this.map.group); this.map.dispose(); this.map = null; }
    for (const h of this.heroes) { this.scene.remove(h.group); h.dispose(); }
    this.heroes = [];
    this.fx.clear();
    this.texts.length = 0;
    this.mist.visible = false;
    for (const d of this.domes) d.visible = false;
    for (const p of [this.shots, this.acorns, this.golden, this.gems, this.suns, this.berries, this.flasks, this.bangs, this.rollers, this.mines]) p.count = 0;
  }

  begin(sim) {
    this.clear();
    this.sim = sim;
    this.map = this.lookNow.places ? new Realm(this.assets, sim.map, this.lookNow) : new ArenaMap(this.assets, sim.map);
    this.scene.add(this.map.group);
    this.light(themeOf(sim.map.id));
    for (let i = 0; i < sim.count; i++) {
      const f = sim.fighter(i), h = new Hero(this.assets, sim.content.fighters[f.def].id, this.style);
      h.yaw = heading(f.fx, f.fy);
      h.shown = 1;
      h.x = f.x;
      h.y = f.y;
      this.heroes.push(h);
      this.scene.add(h.group);
    }
    const me = sim.fighter(0);
    this.mist.material.uniforms.uSize.value.set(sim.map.width, sim.map.height);
    this.mist.scale.set(sim.map.width + 40, 1, sim.map.height + 40);
    this.mist.position.set(sim.map.width / 2, 0.95, -sim.map.height / 2);
    this.look(me.x, me.y, 0, true);
    this.shake = 0;
  }

  resize(width, height) {
    this.camera.aspect = width / height;
    // Landscape: the game's 35 degrees. Portrait: wide enough to see about eleven cells across.
    const across = (2 * Math.atan(Math.tan((14 * Math.PI) / 180) / this.camera.aspect) * 180) / Math.PI;
    this.distance = this.camera.aspect > 1.15 ? 20 : 23;
    this.camera.fov = this.camera.aspect > 1.15 ? 35 : clamp(across, 35, 52);
    this.camera.updateProjectionMatrix();
    this.width = width;
    this.height = height;
  }

  // Follows the player, never shows more of the forest than needed.
  look(x, y, dt, jump = false) {
    const { width: w, height: h } = this.sim.map;
    const halfH = Math.tan((this.camera.fov * Math.PI) / 360) * this.distance, halfW = halfH * this.camera.aspect;
    const insetX = Math.min(w / 2, Math.max(halfW - 2.2, 0)), insetY = Math.min(h / 2, Math.max(halfH / Math.sin(PITCH) - 2.4, 0));
    const tx = clamp(x, insetX, w - insetX), tall = this.camera.aspect < 1, down = tall ? halfH * 0.42 : 0, ty = clamp(y + 0.6 - down, insetY - down * 1.35, h - insetY + 0.5);
    const k = jump ? 1 : 1 - Math.exp(-dt * 8);
    this.focus.x += (tx - this.focus.x) * k;
    this.focus.z += (-ty - this.focus.z) * k;
    this.aimCamera(dt);
  }

  aimCamera(dt) {
    this.shake = Math.max(0, this.shake - dt * 2.6);
    const s = this.shake * this.shake * 0.5, t = shared.time.value * 38;
    const c = this.camera;
    c.position.set(this.focus.x + Math.sin(t) * s, Math.sin(PITCH) * this.distance, this.focus.z + Math.cos(PITCH) * this.distance + Math.cos(t * 1.3) * s);
    c.lookAt(this.focus.x + Math.sin(t) * s, 0, this.focus.z + Math.cos(t * 1.3) * s);
    this.sun.position.set(this.focus.x - 9, 17, this.focus.z + 5);
    this.sun.target.position.copy(this.focus);
    this.sun.target.updateMatrixWorld();
    const half = Math.min(17, Math.tan((c.fov * Math.PI) / 360) * this.distance * Math.max(1.15, c.aspect) + 1.5), cam = this.sun.shadow.camera;
    if (Math.abs(cam.right - half) > 0.01) {
      cam.left = -half; cam.right = half; cam.top = 13; cam.bottom = -13; cam.near = 2; cam.far = 42;
      cam.updateProjectionMatrix();
    }
  }

  // World point -> CSS pixels.
  project(x, h, y, out) {
    V.set(x, h, -y).project(this.camera);
    out.x = (V.x * 0.5 + 0.5) * this.width;
    out.y = (0.5 - V.y * 0.5) * this.height;
    return out;
  }

  // CSS pixels -> sim point on the ground.
  ground(px, py, out) {
    V.set((px / this.width) * 2 - 1, 1 - (py / this.height) * 2, 0.5).unproject(this.camera).sub(this.camera.position);
    const k = -this.camera.position.y / V.y;
    out.x = this.camera.position.x + V.x * k;
    out.y = -(this.camera.position.z + V.z * k);
    return out;
  }

  shotColor(ref) { return ref < 0 ? 0xffffff : HEROES[this.sim.content.fighters[Math.floor(ref / 3)].id].shot; }

  // Called after every tick with its events.
  react(events, sound) {
    const { sim, fx } = this, me = sim.fighter(0);
    for (const e of events) {
      const hero = this.heroes[e.source], target = this.heroes[e.target];
      const seen = (i) => i >= 0 && i < this.heroes.length && (i === 0 || sim.fighter(i).visible);
      const far = Math.hypot(e.x - me.x, e.y - me.y), loud = clamp(1.15 - far / 15, 0, 1);
      switch (e.type) {
        case EVENT.fired: {
          if (!seen(e.source)) break;
          const slot = e.ability % 3, a = sim.ability(e.ability);
          hero.attack(slot);
          sound?.hero(hero.id, slot === 0 ? 'attack' : slot === 1 ? 'ult' : 'vo_effort', loud * (e.source === 0 ? 1 : 0.7));
          const f = sim.fighter(e.source), dx = e.dx || f.fx, dy = e.dy || f.fy, color = this.shotColor(e.ability);
          if (a.delivery === DELIVERY.cone) this.swipe(f, dx, dy, a, color, hero.id);
          else if (a.delivery === DELIVERY.projectile || a.delivery === DELIVERY.lob || a.delivery === DELIVERY.hook) {
            hero.muzzleAt(W);
            fx.emit({ x: W.x, y: W.y, z: W.z, size: 0.75, end: 0.15, life: 0.09, color, kind: STAR, add: 0.6 });
            for (let i = 0; i < 3; i++) fx.emit({ x: W.x, y: W.y, z: W.z, vx: dx * 4 + (Math.random() - 0.5) * 3, vz: -dy * 4 + (Math.random() - 0.5) * 3, vy: Math.random() * 2, life: 0.22, size: 0.11, color, kind: BALL });
          } else if (a.delivery === DELIVERY.self) {
            const heal = a.effects.some((x) => x[0] === 2);
            fx.emit({ x: f.x, y: 0.5, z: -f.y, size: 0.4, end: a.range * 1.1, life: 0.4, color: heal ? 0x8dff7a : color, kind: RING, add: 0.5 });
            fx.burst(f.x, 0.5, -f.y, 16, 7, { color: heal ? [0x8dff7a, 0xffd86b] : [color, 0xffffff], kind: heal ? STAR : PUFF, size: 0.22, life: 0.5 });
          } else if (a.delivery === DELIVERY.buff) {
            fx.burst(f.x, 0.8, -f.y, 14, 4, { color: hero.id === 'vex' ? [0xd9d3e8, 0xb6a8d8, 0xff8fa8] : [color, 0xffffff], kind: hero.id === 'vex' ? PUFF : STAR, size: hero.id === 'vex' ? 0.5 : 0.24, life: 0.6 });
          } else if (a.delivery === DELIVERY.dash) fx.burst(f.x, 0.15, -f.y, 10, 4, { color: 0xf0dcb4, kind: PUFF, size: 0.32, life: 0.4, up: 0.3 });
          if (slot === 1 && e.source === 0) this.shake = Math.max(this.shake, 0.45);
          break;
        }
        case EVENT.damaged: {
          if (!seen(e.target)) break;
          target.ouch();
          const mine = e.source === 0, own = e.target === 0, color = this.shotColor(e.ability);
          this.text(e.x, e.y, String(e.value), own ? '#ff6a5e' : mine ? '#ffffff' : '#ffd9a8', own || mine ? 1 : 0.72);
          fx.burst(e.x, 0.9, -e.y, 5, 5, { color: [color, 0xffffff], kind: STAR, size: 0.2, life: 0.3 });
          if (own) { this.shake = Math.max(this.shake, clamp(e.value / 1800, 0.25, 0.75)); sound?.hero(target.id, 'hurt', 0.8); sound?.buzz(18); }
          else if (mine && hero) sound?.hero(hero.id, 'hit', 0.75);
          if (own) this.hurtFlash = 1;
          break;
        }
        case EVENT.healed:
          if (!seen(e.target)) break;
          if (e.value > 60) this.text(e.x, e.y, '+' + e.value, '#8dff7a', 0.8);
          for (let i = 0; i < 4; i++) fx.emit({ x: e.x + (Math.random() - 0.5) * 0.7, y: 0.5, z: -e.y + (Math.random() - 0.5) * 0.4, vy: 1.8 + Math.random(), life: 0.6, size: 0.16, end: 0.05, color: 0x8dff7a, kind: STAR });
          break;
        case EVENT.defeated: {
          if (!target) break;
          target.die();
          const f = sim.fighter(e.target);
          if (seen(e.target) || far < 9) {
            fx.burst(e.x, 0.8, -e.y, 22, 7.5, { color: [0xffffff, HEROES[target.id].color, 0xffe28a], kind: STAR, size: 0.3, life: 0.65, gravity: 4 });
            fx.burst(e.x, 0.4, -e.y, 9, 3, { color: 0xf5ecdc, kind: PUFF, size: 0.6, life: 0.55 });
            fx.emit({ x: e.x, y: 0.5, z: -e.y, size: 0.4, end: 2.4, life: 0.35, color: 0xffffff, kind: RING });
          }
          if (e.target === 0) { this.shake = 0.9; sound?.hero(target.id, 'vo_hurt', 1); sound?.buzz(90); }
          if (e.source === 0 && e.target !== 0) { sound?.play('kill'); this.killed = { name: HEROES[target.id].name, at: shared.time.value }; }
          this.feed?.(e.source, e.target, f);
          break;
        }
        case EVENT.spawned:
          if (!target && !this.heroes[e.source]) break;
          { const i = target ? e.target : e.source, h = this.heroes[i]; h.reset(); h.yaw = heading(sim.fighter(i).fx, sim.fighter(i).fy); if (seen(i)) fx.emit({ x: e.x, y: 0.2, z: -e.y, size: 1.6, end: 0.4, life: 0.45, color: i === 0 ? TEAM.own : 0xffffff, kind: RING }); }
          break;
        case EVENT.projectileHit:
        case EVENT.projectileEnded:
          if (loud <= 0) break;
          fx.burst(e.x, 0.65, -e.y, 6, 4.5, { color: [this.shotColor(e.ability), 0xffffff], kind: BALL, size: 0.13, life: 0.28 });
          fx.emit({ x: e.x, y: 0.65, z: -e.y, size: 0.25, end: 0.65, life: 0.16, color: this.shotColor(e.ability), kind: RING, add: 0.4 });
          break;
        case EVENT.areaTriggered: {
          const a = sim.ability(e.ability), r = a?.areaRadius || 1.2, color = this.shotColor(e.ability);
          if (loud <= 0) break;
          fx.emit({ x: e.x, y: 0.4, z: -e.y, size: r * 0.35, end: r * 1.15, life: 0.3, color, kind: RING, add: 0.3 });
          fx.emit({ x: e.x, y: 0.5, z: -e.y, size: r * 0.9, end: r * 0.2, life: 0.16, color: 0xffffff, kind: DOT, add: 1 });
          fx.burst(e.x, 0.4, -e.y, 20, 6.5, { color: [color, 0xffe06b, 0x7ae7ff, 0xffffff], kind: CHIP, size: 0.15, life: 0.7, gravity: 9, up: 1.4 });
          fx.burst(e.x, 0.3, -e.y, 7, 3, { color: 0xffffff, kind: PUFF, size: 0.5, life: 0.4 });
          sound?.play('boom', loud * 0.8);
          if (far < 6) this.shake = Math.max(this.shake, 0.35);
          break;
        }
        case EVENT.tileBroken: {
          const cell = e.value, basket = this.map.tiles[cell] === 5, x = (cell % this.map.w) + 0.5, y = Math.floor(cell / this.map.w) + 0.5;
          this.map.breakTile(cell);
          fx.burst(x, 0.5, -y, 16, 5.5, { color: basket ? [0xe0a95a, 0xff4d8a, 0xb97b3b] : [0xe19a4c, 0xb87033, 0xf6c27c], kind: CHIP, size: 0.2, life: 0.75, gravity: 12, up: 1.6 });
          fx.burst(x, 0.3, -y, 6, 2.6, { color: 0xf3e3c6, kind: PUFF, size: 0.5, life: 0.45 });
          sound?.play('crack', loud);
          break;
        }
        case EVENT.boxDamaged:
          fx.burst(e.x, 0.6, -e.y, 5, 4, { color: [0xe0a95a, 0xff4d8a], kind: CHIP, size: 0.13, life: 0.45, gravity: 9 });
          if (e.source === 0) this.text(e.x, e.y, String(e.value), '#ffffff', 0.75);
          sound?.play('tap', loud * 0.6);
          break;
        case EVENT.pickupCollected:
          if (!seen(e.source)) break;
          fx.burst(e.x, 0.7, -e.y, 7, 3.4, { color: sim.mode === MODE.beast ? [0xff5c9d, 0xffffff] : [0xffd257, 0xffffff], kind: STAR, size: 0.2, life: 0.4 });
          if (e.source === 0) sound?.play('pick');
          break;
        case EVENT.ultReady:
          if (e.source !== 0) break;
          fx.emit({ x: me.x, y: 0.6, z: -me.y, size: 0.4, end: 1.9, life: 0.5, color: 0xffd94a, kind: RING, add: 0.4 });
          sound?.play('ready');
          break;
        case EVENT.countdown: sound?.play(e.value === me.team ? 'good' : 'alarm'); break;
        case EVENT.fog: sound?.play('alarm', 0.6); break;
        case EVENT.ended: {
          const won = sim.mode === MODE.beast ? me.place === 1 : sim.winner === me.team;
          this.heroes.forEach((h, i) => { const f = sim.fighter(i); if (f.alive && (sim.mode === MODE.beast || f.team === sim.winner)) h.cheer = 1; });
          sound?.hero(this.heroes[0].id, won ? 'vo_win' : 'vo_lose', 1);
          break;
        }
      }
    }
  }

  swipe(f, dx, dy, a, color, id) {
    const r = a.range, half = ((a.cone / 2) * Math.PI) / 180, base = Math.atan2(dx, dy), n = id === 'bruno' ? 16 : 7;
    for (let i = 0; i < n; i++) {
      const t = base + lerp(-half, half, (i + 0.5) / n), k = r * (0.7 + Math.random() * 0.25);
      this.fx.emit({ x: f.x + Math.sin(t) * k, y: 0.4 + Math.random() * 0.4, z: -(f.y + Math.cos(t) * k), vx: Math.sin(t) * 3, vz: -Math.cos(t) * 3, vy: 1 + Math.random() * 2, gravity: 7, life: 0.35, size: id === 'bruno' ? 0.2 : 0.17, color: i % 3 ? color : 0xffffff, kind: id === 'bruno' ? CHIP : STAR, add: 0.3 });
    }
    this.swipes ??= [];
    this.swipes.push({ x: f.x, y: f.y, turn: base, half, r, color, age: 0 });
    if (id === 'bruno') this.fx.burst(f.x + dx * r * 0.6, 0.15, -(f.y + dy * r * 0.6), 6, 3, { color: 0xf0dcb4, kind: PUFF, size: 0.4, life: 0.4, up: 0.3 });
  }

  text(x, y, value, color, size) {
    // Hits that land together become one bigger number.
    const last = this.texts.find((t) => t.color === color && t.age < 0.22 && Math.hypot(t.px - x, t.y - y) < 0.7);
    if (last && value[0] !== '+') { last.value = String(+last.value + +value); last.age = 0.03; last.size = Math.min(last.size * 1.06, 1.3); return; }
    this.texts.push({ px: x, x: x + (Math.random() - 0.5) * 0.5, y, value, color, size, age: 0 });
    if (this.texts.length > 40) this.texts.shift();
  }

  // One frame. aim = {x, y, ult, length, auto} of the player's stick, or null.
  render(dt, aim) {
    shared.time.value += dt;
    const { sim, fx } = this, tick = sim.tick + sim.alpha - 1;
    fx.begin();
    for (const p of [this.shots, this.acorns, this.golden, this.gems, this.suns, this.berries, this.flasks, this.bangs, this.rollers, this.mines]) p.count = 0;
    const me = sim.fighter(0), at = {};
    this.heroes.forEach((h, i) => {
      const f = sim.fighter(i);
      sim.at(i, at);
      const o = sim.layout.fighters + i * sim.layout.fighterStride, mx = f.x - sim.before[o + 3], my = f.y - sim.before[o + 4], speed = Math.hypot(mx, my) / TICK;
      h.x = at.x;
      h.y = at.y;
      const seen = f.alive ? i === 0 || f.visible : h.dead && h.fall < 1;
      h.shown = clamp(h.shown + (seen ? dt : -dt) * 9, 0, 1);
      h.group.visible = seen && (h.shown > 0.02);
      h.seen = f.alive && seen;
      this.map.pushers.value[i].set(at.x, -at.y, h.seen ? 1 : 0);
      if (!h.group.visible) return;
      h.group.position.set(at.x, 0, -at.y);
      h.update(dt, { speed: speed > 14 && !f.dashing ? 0 : speed, heading: f.alive ? heading(f.fx, f.fy) : null, moving: speed > 0.2 ? heading(mx, my) : null, dashing: f.dashing, stunned: f.stunned });
      if (!f.alive) return;
      h.setGhost((f.inBush || f.invisible) && f.team === me.team && !f.revealed);
      const color = i === 0 ? TEAM.own : f.team === me.team ? TEAM.ally : TEAM.enemy;
      fx.mark(SHADOW, at.x, at.y, 0.62 * h.info.size, 0x2a1b3a, 0.5);
      fx.mark(RING_MARK, at.x, at.y, 0.6 * h.info.size, color, 0.95);
      if (i === 0) { const d = Math.atan2(f.fx, f.fy); fx.mark(DISC, at.x + Math.sin(d) * 0.78, at.y + Math.cos(d) * 0.78, 0.09, 0xffffff, 0.9); }
      if (f.taken < 0.99) fx.glow(at.x, 0.8, -at.y, 1.25, 0xffb347, 0.5 + Math.sin(tick * 0.5) * 0.12, RING, 0.6);
      if (f.boosted > 0) fx.glow(at.x, 0.9, -at.y, 1.1, 0x5ef0e2, 0.35, DOT);
      if (f.dashing && Math.random() < 0.8) fx.emit({ x: at.x, y: 0.4, z: -at.y, size: 0.5, end: 0.1, life: 0.3, color: h.info.shot, alpha: 0.7, kind: h.id === 'bruno' ? STAR : PUFF, add: h.id === 'bruno' ? 0.6 : 0 });
      if (speed > 1.5 && Math.random() < dt * 7) fx.emit({ x: at.x, y: 0.08, z: -at.y + 0.1, vy: 0.5, size: 0.14, end: 0.34, life: 0.4, color: 0xf0dfbd, alpha: 0.55, kind: PUFF });
      if (f.stunned) for (let k = 0; k < 3; k++) { const a = shared.time.value * 5 + k * 2.09; fx.glow(at.x + Math.cos(a) * 0.45, h.height + 0.1, -at.y + Math.sin(a) * 0.3, 0.17, 0xffe25a, 1, STAR, 0); }
      const ability = sim.content.fighters[f.def];
      if (f.ult >= ability.ultCharge && i !== 0 && f.team !== me.team) fx.glow(at.x, 0.3, -at.y, 0.9, 0xffd94a, 0.3, DOT);
    });
    for (const [x, h, y, size, color] of this.map.glows) if (Math.abs(x - this.focus.x) < 14 && Math.abs(y + this.focus.z) < 18) fx.glow(x, h, -y, size * (1 + Math.sin(shared.time.value * 7 + x + y) * 0.04), color, 0.42, DOT);
    if (this.map.flames) for (const [x, h, y] of this.map.flames) if (Math.abs(x - this.focus.x) < 14 && Math.abs(y + this.focus.z) < 18) this.flame(x, h, -y, 1);
    const mine = this.heroes[0];
    this.map.see.value.set(mine.x, -mine.y, 2.4, lerp(this.map.see.value.w, me.alive && me.inBush ? 1 : 0, 1 - Math.exp(-dt * 10)));

    if (this.swipes) {
      for (const s of this.swipes) { s.age += dt; const k = clamp(1 - s.age / 0.22, 0, 1); fx.mark(CONE, s.x, s.y, s.r * (1.02 - k * 0.12), s.color, k * 0.9, s.turn, s.half); }
      this.swipes = this.swipes.filter((s) => s.age < 0.22);
    }
    this.drawShots(sim, fx, tick);
    this.drawAreas(sim, fx, tick, me);
    this.drawPickups(sim, tick);
    if (sim.mode === MODE.beast) {
      const a = sim.now;
      this.mist.visible = true;
      this.mist.material.uniforms.uSafe.value.set(a[9], -a[12], a[11], -a[10]);
    }
    if (aim && me.alive) this.drawAim(sim, fx, me, aim, mine);
    fx.end(dt);
    for (const p of [this.shots, this.acorns, this.golden, this.gems, this.suns, this.berries, this.flasks, this.bangs, this.rollers, this.mines]) {
      p.instanceMatrix.needsUpdate = true;
      if (p.instanceColor) p.instanceColor.needsUpdate = true;
    }
    this.hurtFlash = Math.max(0, (this.hurtFlash || 0) - dt * 3);
    this.look(mine.x, mine.y, dt);
    this.renderer.render(this.scene, this.camera);
  }

  // A small fire: three tongues that never repeat.
  flame(x, y, z, size) {
    const t = shared.time.value;
    for (let k = 0; k < 4; k++) {
      const p = (t * 1.5 + k * 0.25 + x * 0.37 + z * 0.21) % 1, w = Math.sin(t * 7 + k * 2 + x) * 0.05 * p;
      this.fx.glow(x + w, y + p * 0.42 * size, z, (0.2 - p * 0.13) * size, p < 0.4 ? 0xffc860 : 0xff6a1c, 0.95 * (1 - p), DOT, 1, 0, 1.5);
    }
  }

  drawAim(sim, fx, me, aim, mine) {
    const def = sim.content.fighters[me.def], a = aim.ult && def.ult ? def.ult : def.attack, range = a.range || a.dash || def.attack.range;
    const color = aim.ult ? 0xffd94a : 0xffffff;
    if (aim.auto) {
      const o = aim.ult ? 21 : 18;
      if (sim.now[o]) fx.mark(MARK, sim.now[o + 1], sim.now[o + 2], 0.85, aim.ult ? 0xffd94a : 0xff6b5e, 1, 0, shared.time.value * 2);
      else fx.mark(DISC, mine.x, mine.y, range, color, 0.16);
      return;
    }
    const turn = Math.atan2(aim.x, aim.y);
    if (a.delivery === DELIVERY.cone) fx.mark(CONE, mine.x, mine.y, range, color, 0.75, turn, ((a.cone / 2) * Math.PI) / 180);
    else if (a.delivery === DELIVERY.lob) {
      const d = Math.min(1, aim.length) * range;
      fx.mark(DISC, mine.x, mine.y, range, color, 0.13);
      fx.mark(TELEGRAPH, mine.x + aim.x * d, mine.y + aim.y * d, a.areaRadius, color, 0.9, 0, 0.0);
    } else if (a.delivery === DELIVERY.place || a.delivery === DELIVERY.self) fx.mark(DISC, mine.x, mine.y, a.areaRadius || range, color, 0.6);
    else if (a.spread > 5) fx.mark(CONE, mine.x, mine.y, range, color, 0.7, turn, ((a.spread / 2) * Math.PI) / 180);
    else {
      const half = Math.max(0.28, a.projectileRadius || 0.4);
      fx.mark(LANE, mine.x + aim.x * range * 0.5, mine.y + aim.y * range * 0.5, half, color, 0.8, turn, 0, range / 2);
    }
  }

  drawShots(sim, fx, tick) {
    for (const p of sim.projectiles()) {
      const a = sim.ability(p.ability), slot = p.ability % 3, id = sim.content.fighters[Math.floor(p.ability / 3)].id, color = HEROES[id].shot, side = p.ally ? 0x59b8ff : 0xff5148;
      const turn = heading(p.dx, p.dy), r = Math.max(0.14, p.radius), x = p.x, z = -p.y, h = 0.75;
      fx.mark(SHADOW, x, p.y, r * 1.6, 0x241630, 0.45);
      fx.mark(DISC, x, p.y, r * 1.5, side, 0.5);
      if (a.delivery === DELIVERY.hook) {
        const from = this.heroes[p.owner];
        for (let k = 0, n = 9; k < n; k++) this.put(this.shots, lerp(from.x, x, k / n), lerp(0.9, h, k / n), lerp(-from.y, z, k / n), turn, 0.055, 0.055, 0.2, 0xffd23f);
        this.put(this.shots, x, h, z, turn, r * 0.9, r * 0.9, r * 1.3, 0xd8dde6);
        fx.glow(x, h, z, r * 3, side, 0.5);
      } else if (id === 'chomp' && slot === 1) {
        this.put(this.rollers, x, 0.72, z, tick * 0.35, 1.05, 1.05, 1.05, 0xffffff, W.set(-p.dy, 0, -p.dx).normalize());
        if (Math.random() < 0.7) fx.emit({ x, y: 0.4, z, vy: 1.5, vx: (Math.random() - 0.5) * 3, vz: (Math.random() - 0.5) * 3, size: 0.2, life: 0.4, color: Math.random() < 0.5 ? 0xffe06b : 0xff7ac0, kind: STAR });
      } else if (id === 'kora') {
        this.put(this.flasks, x, h, z, tick * 0.5, 1.5, 1.5, 1.5, 0xffffff, W.set(0.6, 0.1, 0.79));
        fx.glow(x, h, z, 0.75, p.ally ? 0xffc65a : 0xff7a4a, 0.75);
        if (Math.random() < 0.5) fx.emit({ x, y: h, z, vy: 0.7, size: 0.12, life: 0.35, color: 0xffc65a, kind: BALL });
      } else if (id === 'nova') {
        this.put(this.shots, x, h, z, turn, 0.09, 0.09, 0.62, 0xffffff);
        this.put(this.shots, x + p.dx * 0.5, h, z - p.dy * 0.5, turn, 0.15, 0.15, 0.13, 0xff6b4a);
        fx.glow(x, h, z, 0.6, p.boost > 100 ? 0xffe06b : color, 0.8);
        fx.emit({ x: x - p.dx * 0.4, y: h, z: z + p.dy * 0.4, size: 0.2, end: 0.02, life: 0.22, color, alpha: 0.7, kind: DOT, add: 0.8 });
      } else {
        const big = slot === 1 ? 1.35 : 1;
        this.put(this.shots, x, h, z, turn, r * 0.8 * big, r * 0.8 * big, r * 1.7 * big, C.set(color).lerp(W2.setHex(0xffffff), 0.45).getHex());
        fx.glow(x, h, z, r * 3.6 * big, color, 0.85);
        fx.emit({ x: x - p.dx * 0.2, y: h, z: z + p.dy * 0.2, size: 0.13 * big, end: 0.02, life: 0.2, color, alpha: 0.8, kind: BALL });
      }
    }
  }

  drawAreas(sim, fx, tick, me) {
    let domes = 0;
    for (const a of sim.areas()) {
      const id = sim.content.fighters[Math.floor(a.ability / 3)].id, color = a.ally ? 0x4db4ff : 0xff4b42;
      if (a.kind === 0) {
        const k = clamp((tick - a.spawn) / Math.max(1, a.activate - a.spawn), 0, 1);
        fx.mark(TELEGRAPH, a.x, a.y, a.radius, color, 0.85, 0, k);
        const x = lerp(a.ox, a.x, k), y = lerp(a.oy, a.y, k), h = 0.8 * (1 - k) + Math.sin(k * Math.PI) * 3;
        if (Math.hypot(a.ox - a.x, a.oy - a.y) > 0.2) {
          this.put(this.bangs, x, h, -y, tick * 0.45, 1.15, 1.15, 1.15, 0xffffff, W.set(0.5, 0.2, 0.84));
          fx.glow(x, h, -y, 0.7, HEROES[id].shot, 0.6);
          fx.emit({ x, y: h, z: -y, size: 0.16, end: 0.02, life: 0.3, color: Math.random() < 0.5 ? 0xffe06b : 0x7ae7ff, kind: CHIP });
        }
      } else if (a.kind === 1) {
        this.put(this.mines, a.x, 0, -a.y, tick * 0.02, 1);
        fx.mark(DISC, a.x, a.y, 0.55, color, 0.6);
        fx.glow(a.x, 0.45, -a.y, 0.4 + Math.sin(tick * 0.25) * 0.1, a.ally ? 0x8fd2ff : 0xff6b5e, 0.8);
      } else if (domes < this.domes.length) {
        const d = this.domes[domes++], grow = clamp((tick - a.spawn) / 7, 0, 1), shrink = clamp((a.expire - tick) / 6, 0, 1), k = Math.sin((grow * Math.PI) / 2) * shrink;
        d.visible = true;
        d.position.set(a.x, 0.02, -a.y);
        d.scale.set(a.radius * k, a.radius * 0.72 * k, a.radius * k);
        fx.mark(DISC, a.x, a.y, a.radius * k, a.ally ? 0xffd06a : 0xff7a5a, 0.5);
      }
    }
    for (; domes < this.domes.length; domes++) this.domes[domes].visible = false;
  }

  drawPickups(sim, tick) {
    for (const p of sim.pickups()) {
      const t = shared.time.value * 2.2 + p.key, drop = clamp((tick - p.spawn) / 9, 0, 1), y = 0.2 + Math.abs(Math.sin(t)) * 0.12 + Math.sin(drop * Math.PI) * 0.9;
      this.fx.mark(SHADOW, p.x, p.y, 0.34, 0x2a1b3a, 0.45);
      if (p.kind === 1) { this.put(this.berries, p.x, y + 0.15, -p.y, t, 1); this.fx.glow(p.x, y + 0.15, -p.y, 0.55, 0xff6aa8, 0.4); }
      else if (this.lookNow.places) {
        const big = p.value > 1;
        this.put(big ? this.suns : this.gems, p.x, y + 0.02, -p.y, t * 0.6, big ? 0.95 : 0.7);
        this.fx.glow(p.x, y + 0.35, -p.y, big ? 1.2 : 0.8, big ? 0xffc040 : 0x3fc8ff, 0.5);
        this.fx.glow(p.x + Math.sin(t * 2) * 0.16, y + 0.55, -p.y, 0.16, 0xffffff, 0.5 + 0.5 * Math.sin(t * 3), STAR);
      } else if (p.value > 1) { this.put(this.golden, p.x, y, -p.y, t * 0.6, this.unit('env.acorn_gold', 0.8)); this.fx.glow(p.x, y + 0.35, -p.y, 0.95, 0xffd34d, 0.55); }
      else { this.put(this.acorns, p.x, y, -p.y, t * 0.6, this.unit('env.acorn', 0.56)); this.fx.glow(p.x, y + 0.25, -p.y, 0.55, 0xffd98a, 0.3); }
    }
  }

  // Scale that makes a model `size` high.
  unit(name, size) {
    const g = this.assets.mesh(name).geometry;
    if (!g.boundingBox) g.computeBoundingBox();
    return size / (g.boundingBox.max.y - g.boundingBox.min.y);
  }

  // Menu: one fighter on a small clearing.
  showcase(id) {
    this.clear();
    this.sim = null;
    this.scene.fog = null;
    this.light('glade');
    this.stage ??= this.lookNow.places ? makeShrine(this.assets, this.lookNow) : this.makeStage();
    this.scene.add(this.stage);
    const h = new Hero(this.assets, id, this.style);
    this.heroes = [h];
    h.group.position.set(0, 0.2, 0);
    if (!this.lookNow.places) { this.hemi.intensity = 2.3; this.sun.intensity = 2.9; } else if (this.stage.userData.light) this.stage.userData.light(this);
    this.scene.add(h.group);
    this.pick = 1;
  }

  makeStage() {
    // A corner of the glade: the map builder makes the land, the stage stands at the end of the path.
    const g = new THREE.Group(), a = this.assets, t = THEMES.glade;
    const add = (name, x, z, size, turn = 0, up = 0, tone = 1.15) => {
      const m = new THREE.Mesh(a.mesh('kit.' + name).geometry, toy({ rim: 0.3, color: new THREE.Color(tone, tone, tone) }));
      m.scale.setScalar(size);
      m.position.set(x, up, z);
      m.rotation.y = turn;
      m.castShadow = m.receiveShadow = true;
      g.add(m);
      return m;
    };
    const ground = new THREE.CircleGeometry(40, 48).rotateX(-Math.PI / 2), c = [];
    const p = ground.attributes.position;
    for (let i = 0; i < p.count; i++) c.push(...new THREE.Color(t.grass).toArray());
    ground.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
    const m = new THREE.Mesh(ground, new THREE.MeshLambertMaterial({ vertexColors: true }));
    m.receiveShadow = true;
    g.add(m);
    const path = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 40).rotateX(-Math.PI / 2).translate(0, 0.01, -14), new THREE.MeshLambertMaterial({ color: t.dirt }));
    path.receiveShadow = true;
    g.add(path);
    const stone = paint(new THREE.CylinderGeometry(1.32, 1.46, 0.2, 24).translate(0, 0.1, 0), (v) => (v.y > 0.15 ? 0xd9cdb8 : 0xa2937f)), ring = paint(new THREE.CylinderGeometry(1.66, 1.8, 0.12, 24).translate(0, 0.06, 0), 0xb7a992);
    const disc = new THREE.Mesh(merge([stone, ring]), toy({ rim: 0.2, flatShading: false }));
    disc.receiveShadow = disc.castShadow = true;
    g.add(disc);
    add('castle_blue', 0.4, -33, 5.2, 0.1);
    add('home_b_red', -4.9, -8, 2.9, 0.75); add('home_a_yellow', 5.0, -9.6, 2.9, -0.75); add('windmill_blue', -8.6, -14, 3.8, 0.5); add('home_b_green', 9.2, -14.5, 3.2, -0.6); add('tower_a_red', 5.4, -20, 2.7); add('tower_a_blue', -5.0, -20, 2.7);
    add('market_red', 4.0, -4.4, 1.9, -0.9); add('chest', 2.35, -0.9, 0.62, -0.5); add('barrel', -2.35, -1.5, 0.8); add('barrel', -3.05, -1.0, 0.72); add('crate', -2.8, -2.35, 0.8, 0.3); add('lantern_standing', 1.95, 0.35, 0.6, 0.2); add('lantern_standing', -1.95, 0.25, 0.6, -0.2);
    const r = random(5);
    for (let i = 0; i < 60; i++) { const s = r() < 0.5 ? -1 : 1, z = -3 - r() * 26, x = s * (4.6 + r() * 9 + -z * 0.18); if (Math.abs(x) < 7 && z > -16 && z < -6) continue; add(t.trees[i % 3], x, z, 0.42 + r() * 0.25, r() * 6, 0, 1.0 + r() * 0.25); }
    for (let i = 0; i < 16; i++) { const s = i % 2 ? -1 : 1; add(['rock_a', 'rock_b', 'rock_c', 'rock_e'][i % 4], s * (1.9 + r() * 0.35), 1.2 - i * 0.55, 0.9 + r() * 0.8, r() * 6); }
    add('hills_a', -13, -20, 5, 1); add('hills_b', 13, -21, 5, 2); add('cloud_big', -7, -30, 3.4, 0, 11, 1.3); add('cloud_big', 8, -32, 4.2, 1, 13, 1.3);
    return g;
  }

  renderShowcase(dt, view) {
    shared.time.value += dt;
    const h = this.heroes[0], c = this.camera, { fx } = this;
    fx.begin();
    if (h) {
      h.update(dt, { heading: 0.32 + Math.sin(shared.time.value * 0.5) * 0.28 + (view.turn || 0) });
      this.pick = Math.max(0, this.pick - dt * 2.6);
      h.group.scale.setScalar(1 + Math.sin(this.pick * Math.PI) * 0.1);
    }
    if (this.stage?.userData.frame) this.stage.userData.frame(this, fx);
    else for (let i = 0; i < 9; i++) { const t = shared.time.value * 0.35 + i * 1.7; fx.glow(Math.sin(t * 1.1 + i) * 3.4, 0.9 + ((i * 0.37 + t * 0.4) % 1) * 2.4, -1.5 + Math.cos(t * 0.8 + i * 2) * 2, 0.07 + (i % 3) * 0.025, 0xfff3a8, 0.75); }
    fx.end(dt);
    const wide = c.aspect > 1.15;
    c.fov = wide ? 27 : 36;
    if (this.lookNow.places) { c.position.set(0, wide ? 1.35 : 1.6, wide ? 7.6 : 10.2); c.lookAt(0, wide ? 1.3 : 1.2, 0); } else { c.position.set(0, wide ? 2.1 : 2.5, wide ? 7 : 9.4); c.lookAt(0, wide ? 1.1 : 1.02, 0); }
    if (view.shiftX || view.shiftY) c.setViewOffset(this.width, this.height, view.shiftX * this.width, view.shiftY * this.height, this.width, this.height); else c.clearViewOffset();
    c.updateProjectionMatrix();
    this.sun.position.set(-4.5, 8, 6.5);
    this.sun.target.position.set(0, 0, -1);
    this.sun.target.updateMatrixWorld();
    const cam = this.sun.shadow.camera;
    if (cam.right !== 7) { cam.left = -7; cam.right = 7; cam.top = 7; cam.bottom = -7; cam.near = 1; cam.far = 30; cam.updateProjectionMatrix(); }
    this.renderer.render(this.scene, c);
  }

  leaveShowcase() {
    this.scene.fog = null;
    if (this.stage) this.scene.remove(this.stage);
    this.camera.clearViewOffset();
    this.resize(this.width, this.height);
  }
}
const W2 = new THREE.Color();
