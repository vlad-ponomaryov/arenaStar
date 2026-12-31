// The six fighters: names, colours, and the procedural animation of the game's own rigged models.
import * as THREE from 'three';
import { HERO_HEIGHT, dress, toy, clamp, lerp, smooth } from './look.js';

// Order and ids as in the content pack. `shot` = the look of the attack.
export const HEROES = {
  pix: { name: 'Тео', role: 'Стрелок', line: 'Космический рейнджер с огромным бластером', color: 0xff8a2b, shot: 0x43dcff, size: 1, attack: 'Струя', ult: 'Большой плюх', trick: 'Пузо-слайд', ultText: 'Веер из десяти капель', trickText: 'Рывок в сторону движения' },
  bruno: { name: 'Ковач', role: 'Танк', line: 'Великан-кузнец, спокойный и очень крепкий', color: 0xe0a030, shot: 0xffa23a, size: 1.22, attack: 'Наковальня', ult: 'Раскалённый разбег', trick: 'Закалка', ultText: 'Бежит и проламывает стены', trickText: 'На две секунды меньше урона' },
  chomp: { name: 'Гала', role: 'Метатель', line: 'Звезда шоу талантов, бросает хлопушки через стены', color: 0xff5fae, shot: 0xff6fb8, size: 1, attack: 'Хлопушка', ult: 'Большой номер', trick: 'Сюрприз', ultText: 'Катится прямо и ломает стены', trickText: 'Ловушка под ноги врагу' },
  kora: { name: 'Эликса', role: 'Поддержка', line: 'Ученица ведьмы: врагам вредит, своих лечит', color: 0x9a62ff, shot: 0xffb930, size: 1, attack: 'Склянка', ult: 'Купол', trick: 'Котелок', ultText: 'Купол не пускает снаряды и лечит', trickText: 'Лечит себя и своих рядом' },
  nova: { name: 'Ларк', role: 'Снайпер', line: 'Разведчица с дроном, бьёт дальше всех', color: 0x35c7b8, shot: 0x5ef0e2, size: 1, attack: 'Маячок', ult: 'Глаз неба', trick: 'Винты!', ultText: 'Команда видит всех врагов', trickText: 'Сдувает врагов рядом' },
  vex: { name: 'Зип', role: 'Ассасин', line: 'Паркурщик с тросом: догонит и убежит', color: 0xf0335f, shot: 0xff5577, size: 0.96, attack: 'Хлопки', ult: 'Трос', trick: 'Дымок', ultText: 'Подтягивается к стене или врагу', trickText: 'Невидимость на полторы секунды' },
};

const E = new THREE.Euler(), Q = new THREE.Quaternion();
const outline = new THREE.MeshBasicMaterial({ color: 0x24170f, side: THREE.BackSide });
outline.onBeforeCompile = (s) => {
  s.vertexShader = s.vertexShader.replace('#include <project_vertex>', `
    #ifdef USE_SKINNING
      transformed += normalize(objectNormal) * 0.0085;
    #else
      transformed += normalize(normal) * 0.0085;
    #endif
    #include <project_vertex>`);
};

export class Hero {
  constructor(assets, id) {
    this.id = id;
    this.info = HEROES[id];
    const model = assets.mesh('hero.' + id), weapon = assets.mesh('weapon.' + id);
    this.material = dress(new THREE.MeshPhongMaterial({ vertexColors: true, map: model.texture, shininess: 28, specular: 0x2a2622 }), { rim: 0.55 });
    this.weaponMaterial = dress(new THREE.MeshPhongMaterial({ vertexColors: true, map: weapon.texture, shininess: 50, specular: 0x555555 }), { rim: 0.5 });
    this.group = new THREE.Group(); // position and heading
    this.body = new THREE.Group(); // squash, hop, fall
    this.group.add(this.body);
    this.scale = HERO_HEIGHT * this.info.size;
    this.bones = {};
    this.rest = {};
    const bones = model.bones.map((b) => {
      const bone = new THREE.Bone();
      bone.name = b.name;
      bone.position.fromArray(b.t);
      bone.quaternion.fromArray(b.r);
      this.bones[b.name] = bone;
      this.rest[b.name] = { q: bone.quaternion.clone(), p: bone.position.clone() };
      return bone;
    });
    const root = new THREE.Group();
    model.bones.forEach((b, i) => (b.parent >= 0 ? bones[b.parent] : root).add(bones[i]));
    root.updateMatrixWorld(true);
    const skeleton = new THREE.Skeleton(bones);
    this.mesh = new THREE.SkinnedMesh(model.geometry, this.material);
    this.hull = new THREE.SkinnedMesh(model.geometry, outline);
    for (const m of [this.mesh, this.hull]) {
      m.bind(skeleton, new THREE.Matrix4());
      m.frustumCulled = false;
      root.add(m);
    }
    this.mesh.castShadow = true;
    // The weapon is modelled at the grip, upright: cancel the rest turn of the bone it hangs on.
    const prop = this.bones.Prop, turn = new THREE.Quaternion();
    prop.getWorldQuaternion(turn);
    this.weapon = new THREE.Mesh(weapon.geometry, this.weaponMaterial);
    const weaponHull = new THREE.Mesh(weapon.geometry, outline);
    for (const m of [this.weapon, weaponHull]) {
      m.quaternion.copy(turn).invert();
      prop.add(m);
    }
    this.weapon.castShadow = true;
    this.muzzle = new THREE.Object3D();
    this.muzzle.position.fromArray(weapon.muzzle || [0, 0.05, 0.4]);
    this.weapon.add(this.muzzle);
    this.body.add(root);
    this.body.scale.setScalar(this.scale);
    // Eyelids are closed in the model: hidden except for a blink.
    this.lids = [this.bones.LidL, this.bones.LidR].filter(Boolean);
    this.reset();
  }

  reset() {
    Object.assign(this, { yaw: 0, phase: Math.random() * 6, run: 0, kick: 0, swing: 0, side: 1, hurt: 0, flash: 0, fall: 0, cheer: 0, dash: 0, blink: 1 + Math.random() * 3, dead: false, time: Math.random() * 10, spin: 0 });
    this.body.position.set(0, 0, 0);
    this.body.rotation.set(0, 0, 0);
    this.body.scale.setScalar(this.scale);
  }

  // Extra turn of a bone in the model's space (x = nod, y = turn, z = tilt) on top of its rest pose.
  turn(name, x, y = 0, z = 0) {
    const b = this.bones[name];
    if (b) b.quaternion.copy(Q.setFromEuler(E.set(x, y, z))).multiply(this.rest[name].q);
  }

  attack() { this.id === 'bruno' ? (this.swing = 1) : (this.kick = 1); this.side = -this.side; }
  ouch() { this.hurt = 1; this.flash = 1; }
  die() { this.dead = true; this.fall = 0; }

  setColor(color, amount) {
    for (const m of [this.material, this.weaponMaterial]) {
      m.userData.uniforms.uFlashColor.value.setHex(color);
      m.userData.uniforms.uFlash.value = amount;
    }
  }

  setGhost(ghost) {
    if (ghost === this.ghost) return;
    this.ghost = ghost;
    for (const m of [this.material, this.weaponMaterial]) {
      m.transparent = ghost;
      m.opacity = ghost ? 0.55 : 1;
      m.needsUpdate = true;
    }
    this.hull.visible = !ghost;
    this.weapon.parent.children.forEach((c) => { if (c !== this.weapon) c.visible = !ghost; });
  }

  // speed in cells per second, heading in radians.
  update(dt, { speed = 0, heading = null, dashing = false, stunned = false } = {}) {
    this.time += dt;
    if (heading !== null) {
      let d = heading - this.yaw;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      this.yaw += d * (1 - Math.exp(-dt * 18));
    }
    this.group.rotation.y = this.yaw;
    const running = clamp(speed / 2.6, 0, 1);
    this.run = lerp(this.run, running, 1 - Math.exp(-dt * 14));
    this.dash = lerp(this.dash, dashing ? 1 : 0, 1 - Math.exp(-dt * 20));
    this.phase += dt * (this.run > 0.05 ? 7.5 + speed * 1.4 : 0);
    for (const k of ['kick', 'hurt', 'flash']) this[k] = Math.max(0, this[k] - dt * (k === 'flash' ? 7 : k === 'kick' ? 6 : 5));
    this.swing = Math.max(0, this.swing - dt * 2.4);

    const s = Math.sin(this.phase), c = Math.cos(this.phase), r = this.run, idle = Math.sin(this.time * 2.4);
    const heavy = this.id === 'bruno' ? 1 : 0;
    this.turn('LegL', s * 0.95 * r - this.dash * 0.7);
    this.turn('LegR', -s * 0.95 * r + this.dash * 0.5);
    // Two-handed weapons: the arms stay on the weapon, the whole upper body works.
    let twist = s * 0.13 * r, nod = 0.13 * r + this.dash * 0.55 - this.kick * 0.2, arm = idle * 0.03, prop = 0, armR = arm;
    if (this.swing > 0) {
      const k = 1 - this.swing; // 0 -> 1
      const wind = smooth(clamp(k / 0.22, 0, 1)), hit = smooth(clamp((k - 0.22) / 0.16, 0, 1)), back = smooth(clamp((k - 0.5) / 0.5, 0, 1));
      twist += (-0.9 * wind + 1.9 * hit) * (1 - back);
      nod += (-0.25 * wind + 0.6 * hit) * (1 - back);
      prop = (-1.5 * wind + 2.0 * hit) * (1 - back);
      armR = prop * 0.55;
      arm = prop * 0.55;
    } else if (this.id === 'vex') {
      twist += this.kick * 0.9 * this.side;
      arm = -this.kick * 1.3 * (this.side > 0 ? 1 : 0.2);
      armR = -this.kick * 1.3 * (this.side > 0 ? 0.2 : 1);
    } else arm = armR = -this.kick * 0.28 + arm;
    if (this.cheer > 0) { arm = armR = -2.4 + Math.sin(this.time * 9) * 0.25; }
    this.turn('Body', nod, twist, c * 0.05 * r);
    this.turn('Head', -nod * 0.75 + idle * 0.02 - this.hurt * 0.25, -twist * 0.8 + (r < 0.1 ? Math.sin(this.time * 0.7) * 0.12 : 0), stunned ? Math.sin(this.time * 11) * 0.25 : 0);
    this.turn('ArmL', arm + s * 0.12 * r);
    this.turn('ArmR', armR - s * 0.12 * r);
    this.turn('Prop', prop);
    if (this.bones.Extra) this.bones.Extra.position.copy(this.rest.Extra.p).add({ x: 0, y: Math.sin(this.time * 3.1) * 0.02, z: 0 });

    this.blink -= dt;
    const shut = this.blink < 0.1 || stunned || this.dead;
    if (this.blink < 0) this.blink = 1.6 + Math.random() * 3.5;
    for (const l of this.lids) l.scale.setScalar(shut ? 1 : 0.001);

    // Bounce, squash and recoil of the whole figure.
    const bounce = Math.abs(c) * 0.075 * r * (heavy ? 0.7 : 1), breathe = 1 + idle * 0.012 * (1 - r);
    const squash = 1 - this.hurt * 0.16 - (1 - Math.abs(c)) * 0.05 * r + this.kick * 0.03;
    let lift = bounce + (this.cheer > 0 ? Math.abs(Math.sin(this.time * 6)) * 0.35 : 0);
    this.body.scale.set(this.scale * (1 + (1 - squash) * 0.6), this.scale * squash * breathe, this.scale * (1 + (1 - squash) * 0.6));
    this.body.position.set(0, lift, -this.kick * 0.1);
    this.body.rotation.set(0, 0, 0);
    if (this.dead) {
      this.fall = Math.min(1, this.fall + dt * 2.6);
      const k = this.fall;
      this.body.rotation.x = -smooth(clamp(k * 1.6, 0, 1)) * 1.45;
      this.body.position.y = Math.sin(clamp(k * 1.7, 0, 1) * Math.PI) * 0.7 + 0.1;
      this.body.scale.multiplyScalar(1 - smooth(clamp((k - 0.68) / 0.32, 0, 1)) * 0.98);
    }
    this.setColor(0xffffff, this.flash * 0.75);
  }

  muzzleAt(out) { return this.muzzle.getWorldPosition(out); }

  dispose() { this.material.dispose(); this.weaponMaterial.dispose(); this.mesh.skeleton.dispose(); }
}
