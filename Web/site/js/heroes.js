// The six fighters: names, colours, and their moves. Models and motion: KayKit (CC0), put together by Web/tools/kaykit.py.
import * as THREE from 'three';
import { dress, clamp, lerp, smooth } from './look.js';

// Order and ids as in the content pack. `shot` = the look of the attack. Clips: [name, from second, to second, speed].
export const HEROES = {
  pix: { name: 'Тео', role: 'Стрелок', line: 'Рыцарь с водяным посохом', color: 0xff9a2e, shot: 0x3fd0ff, size: 1, attack: 'Струя', ult: 'Большой плюх', trick: 'Пузо-слайд', ultText: 'Веер из десяти капель', trickText: 'Рывок в сторону движения',
    idle: 'Idle', acts: [['Spellcast_Shoot', 0.3, 0.93, 1.5], ['Spellcast_Raise', 0.7, 1.7, 1.5], ['Dodge_Forward', 0, 0.4, 0.9]] },
  bruno: { name: 'Ковач', role: 'Танк', line: 'Великан с топором, спокойный и очень крепкий', color: 0xf0b429, shot: 0xffa23a, size: 1.2, attack: 'Наковальня', ult: 'Раскалённый разбег', trick: 'Закалка', ultText: 'Бежит и проламывает стены', trickText: 'На две секунды меньше урона',
    idle: '2H_Melee_Idle', hold: 0.75, acts: [['2H_Melee_Attack_Slice', 0.33, 1.1, 1.35], ['2H_Melee_Attack_Spin', 0.5, 1.6, 1.3], ['Block', 0.1, 1.0, 1.0]] },
  chomp: { name: 'Гала', role: 'Метатель', line: 'Звезда шоу талантов, бросает хлопушки через стены', color: 0xff5fae, shot: 0xff6fb8, size: 1, attack: 'Хлопушка', ult: 'Большой номер', trick: 'Сюрприз', ultText: 'Катится прямо и ломает стены', trickText: 'Ловушка под ноги врагу',
    idle: 'Idle', acts: [['Throw', 0.52, 1.3, 1.5], ['Throw', 0.45, 1.37, 1.3], ['Interact', 0.3, 1.0, 1.6]] },
  kora: { name: 'Эликса', role: 'Поддержка', line: 'Ученица ведьмы: врагам вредит, своих лечит', color: 0x9a62ff, shot: 0xffb930, size: 1, attack: 'Склянка', ult: 'Купол', trick: 'Котелок', ultText: 'Купол не пускает снаряды и лечит', trickText: 'Лечит себя и своих рядом',
    idle: 'Idle', acts: [['Throw', 0.52, 1.3, 1.5], ['Spellcast_Raise', 0.7, 1.8, 1.4], ['Spellcast_Raise', 0.7, 1.7, 1.7]] },
  nova: { name: 'Ларк', role: 'Снайпер', line: 'Разведчица с большим арбалетом, бьёт дальше всех', color: 0x25c4b0, shot: 0x5ef0e2, size: 1, attack: 'Маячок', ult: 'Глаз неба', trick: 'Винты!', ultText: 'Команда видит всех врагов', trickText: 'Сдувает врагов рядом',
    idle: '2H_Ranged_Aiming', hold: 1, acts: [['2H_Ranged_Shoot', 0.1, 0.9, 1.2], ['Cheer', 0.2, 1.1, 1.2], ['2H_Melee_Attack_Spin', 0.6, 1.5, 1.7]] },
  vex: { name: 'Зип', role: 'Ассасин', line: 'Скелет с кинжалами и тросом: догонит и убежит', color: 0xf0335f, shot: 0xff5577, size: 0.96, attack: 'Хлопки', ult: 'Трос', trick: 'Дымок', ultText: 'Подтягивается к стене или врагу', trickText: 'Невидимость на полторы секунды',
    idle: 'Unarmed_Idle', acts: [['Dualwield_Melee_Attack_Slice', 0.28, 0.95, 1.9], ['1H_Ranged_Shoot', 0.1, 0.8, 1.3], ['Dodge_Backward', 0, 0.4, 0.8]] },
};
export const HERO_SCALE = 0.86;

const UPPER = /^(spine|chest|head|upperarm|lowerarm|wrist|hand|handslot)/, E = new THREE.Euler(), Q = new THREE.Quaternion(), STRIDE = 7;

// Frames of all clips (assets 'clips'): pose() mixes one clip into a pose with a weight for legs and for the upper body.
class Moves {
  constructor(assets, bones) {
    const b = assets.bytes('clips');
    this.data = new Int16Array(b.buffer, b.byteOffset, b.byteLength / 2);
    this.clips = assets.index.clips.clips;
    this.count = bones.length;
    this.upper = bones.map((x) => UPPER.test(x.name));
  }

  length(name) { return (this.clips[name][1] - 1) / 30; }

  // pose = Float32Array(count * 7): x y z w, tx ty tz.
  pose(out, name, time, legs, body, loop) {
    const [at, frames] = this.clips[name], last = frames - 1;
    let f = time * 30;
    f = loop ? ((f % last) + last) % last : clamp(f, 0, last);
    const i = Math.min(last - (last > 0 ? 1 : 0), Math.floor(f)), k = f - i, d = this.data, size = this.count * STRIDE, a0 = at + i * size, b0 = last > 0 ? a0 + size : a0;
    for (let b = 0; b < this.count; b++) {
      const w = this.upper[b] ? body : legs;
      if (w <= 0.001) continue;
      const o = b * STRIDE, a = a0 + o, c = b0 + o;
      const same = d[a] * d[c] + d[a + 1] * d[c + 1] + d[a + 2] * d[c + 2] + d[a + 3] * d[c + 3] < 0 ? -1 : 1;
      let x = (d[a] * (1 - k) + d[c] * k * same) / 32767, y = (d[a + 1] * (1 - k) + d[c + 1] * k * same) / 32767, z = (d[a + 2] * (1 - k) + d[c + 2] * k * same) / 32767, v = (d[a + 3] * (1 - k) + d[c + 3] * k * same) / 32767;
      if (out[o] * x + out[o + 1] * y + out[o + 2] * z + out[o + 3] * v < 0) { x = -x; y = -y; z = -z; v = -v; }
      const m = w >= 0.999 ? 1 : w;
      out[o] += (x - out[o]) * m; out[o + 1] += (y - out[o + 1]) * m; out[o + 2] += (z - out[o + 2]) * m; out[o + 3] += (v - out[o + 3]) * m;
      const n = 1 / (Math.hypot(out[o], out[o + 1], out[o + 2], out[o + 3]) || 1);
      for (let j = 0; j < 4; j++) out[o + j] *= n;
      for (let j = 4; j < 7; j++) out[o + j] += ((d[a + j] * (1 - k) + d[c + j] * k) / 8192 - out[o + j]) * m;
    }
  }
}

export class Hero {
  constructor(assets, id) {
    this.id = id;
    this.info = HEROES[id];
    const model = assets.mesh('hero.' + id);
    this.moves = assets.moves ??= new Moves(assets, model.bones);
    this.material = dress(new THREE.MeshLambertMaterial({ vertexColors: true }), { rim: 0.5, lift: 0.1 });
    this.group = new THREE.Group(); // position and heading
    this.body = new THREE.Group(); // squash, hop, fall
    this.group.add(this.body);
    this.scale = HERO_SCALE * this.info.size;
    this.height = (id === 'kora' ? 2.72 : id === 'pix' ? 2.45 : 2.3) * this.scale;
    this.bones = model.bones.map((b) => {
      const bone = new THREE.Bone();
      bone.name = b.name;
      bone.position.fromArray(b.t);
      bone.quaternion.fromArray(b.r);
      return bone;
    });
    model.bones.forEach((b, i) => (b.parent >= 0 ? this.bones[b.parent] : this.body).add(this.bones[i]));
    this.body.updateMatrixWorld(true);
    this.mesh = new THREE.SkinnedMesh(model.geometry, this.material);
    this.mesh.bind(new THREE.Skeleton(this.bones), new THREE.Matrix4());
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = this.mesh.receiveShadow = true;
    this.body.add(this.mesh);
    this.head = this.bones.find((b) => b.name === 'head');
    this.chest = this.bones.find((b) => b.name === 'chest');
    this.hips = this.bones.find((b) => b.name === 'hips');
    this.slot = this.bones.find((b) => b.name === 'handslot.r');
    this.out = new Float32Array(this.bones.length * STRIDE);
    this.body.scale.setScalar(this.scale);
    this.reset();
  }

  reset() {
    Object.assign(this, { yaw: 0, phase: Math.random(), run: 0, legs: [1, 0, 0, 0], act: null, hurt: 0, flash: 0, fall: 0, cheer: 0, dash: 0, kick: 0, dead: false, time: Math.random() * 10, turnLegs: 0 });
    for (let b = 0; b < this.bones.length; b++) this.out[b * STRIDE + 3] = 1;
    this.moves.pose(this.out, this.info.idle, 0, 1, 1, true);
    this.body.position.set(0, 0, 0);
    this.body.rotation.set(0, 0, 0);
    this.body.scale.setScalar(this.scale);
  }

  // slot: 0 attack, 1 ult, 2 trick.
  attack(slot = 0) {
    const [name, from, to, speed] = this.info.acts[slot];
    this.act = { name, at: from, from, to, speed, full: name.startsWith('Dodge') };
    this.kick = slot < 2 ? 1 : 0.4;
  }

  ouch() { this.hurt = 1; this.flash = 1; if (!this.act) this.act = { name: 'Hit_A', at: 0.05, from: 0, to: 0.45, speed: 1.6 }; }
  die() { this.dead = true; this.fall = 0; this.act = null; }

  setColor(color, amount) {
    const u = this.material.userData.uniforms;
    u.uFlashColor.value.setHex(color);
    u.uFlash.value = amount;
  }

  setGhost(ghost) {
    if (ghost === this.ghost) return;
    this.ghost = ghost;
    this.material.transparent = ghost;
    this.material.opacity = ghost ? 0.6 : 1;
    this.material.needsUpdate = true;
  }

  // speed in cells per second, heading and moving direction in radians.
  update(dt, { speed = 0, heading = null, moving = null, dashing = false, stunned = false } = {}) {
    this.time += dt;
    if (heading !== null) {
      let d = heading - this.yaw;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      this.yaw += d * (1 - Math.exp(-dt * 16));
    }
    this.group.rotation.y = this.yaw;
    this.run = lerp(this.run, clamp(speed / 2, 0, 1), 1 - Math.exp(-dt * 14));
    this.dash = lerp(this.dash, dashing ? 1 : 0, 1 - Math.exp(-dt * 20));
    for (const [k, v] of [['hurt', 5], ['flash', 7], ['kick', 6]]) this[k] = Math.max(0, this[k] - dt * v);

    const { moves, out, info } = this;
    if (this.dead) {
      moves.pose(out, 'Death_A', this.fall * 0.8, 1, 1, false);
    } else {
      const idle = this.cheer > 0 ? 'Cheer' : info.idle;
      const ease = 1 - Math.exp(-dt * 20);
      moves.pose(out, idle, this.time, ease, ease, true);
      if (this.run > 0.02) {
        // Legs go where the fighter goes, the body looks where it aims.
        let a = moving === null ? 0 : Math.atan2(Math.sin(moving - this.yaw), Math.cos(moving - this.yaw));
        const back = Math.abs(a) > 2.2, side = !back && Math.abs(a) > 0.95, want = [!back && !side ? 1 : 0, back ? 1 : 0, side && a > 0 ? 1 : 0, side && a < 0 ? 1 : 0];
        for (let i = 0; i < 4; i++) this.legs[i] = lerp(this.legs[i], want[i], 1 - Math.exp(-dt * 12));
        this.turnLegs = lerp(this.turnLegs, back ? Math.atan2(Math.sin(a + Math.PI), Math.cos(a + Math.PI)) : side ? 0 : a, 1 - Math.exp(-dt * 12));
        this.phase += dt * clamp(speed / 3.1, 0.6, 1.7) * (info.size > 1.1 ? 0.9 : 1.05);
        const names = [this.dash > 0.5 ? 'Running_B' : 'Running_A', 'Walking_Backwards', 'Running_Strafe_Left', 'Running_Strafe_Right'];
        let sum = 0;
        for (let i = 0; i < 4; i++) {
          const w = this.legs[i];
          if (w < 0.02) continue;
          sum += w;
          const t = this.phase * moves.length(names[i]) * 1.3, k = (w / sum) * this.run;
          moves.pose(out, names[i], t, k, k * (1 - (info.hold || 0)), true);
        }
      } else this.turnLegs *= 0.9;
      const a = this.act;
      if (a) {
        a.at += dt * a.speed;
        const k = clamp((a.to - a.at) / 0.16, 0, 1);
        if (a.at >= a.to) this.act = null; else moves.pose(out, a.name, a.at, a.full ? k : k * (1 - this.run), k, false);
      }
    }
    for (let b = 0; b < this.bones.length; b++) {
      const o = b * STRIDE;
      this.bones[b].quaternion.fromArray(out, o);
      this.bones[b].position.fromArray(out, o + 4);
    }
    if (!this.dead) {
      // Hips follow the feet, the chest turns back to the aim.
      const t = this.turnLegs * this.run;
      if (Math.abs(t) > 0.01) {
        this.hips.quaternion.premultiply(Q.setFromEuler(E.set(0, t, 0)));
        this.chest.quaternion.premultiply(Q.setFromEuler(E.set(0, -t, 0)));
      }
      if (stunned) this.head.quaternion.multiply(Q.setFromEuler(E.set(0.15, 0, Math.sin(this.time * 9) * 0.3)));
    }

    // Squash and recoil of the whole figure.
    const s = this.scale, squash = 1 - this.hurt * 0.12 + this.kick * 0.03;
    this.body.scale.set(s * (1 + (1 - squash) * 0.7), s * squash, s * (1 + (1 - squash) * 0.7));
    this.body.position.set(0, 0, this.id === 'bruno' ? 0 : -this.kick * 0.1);
    if (this.dead) {
      this.fall = Math.min(1.6, this.fall + dt * 1.5);
      this.body.scale.multiplyScalar(1 - smooth(clamp((this.fall - 1.15) / 0.4, 0, 1)) * 0.98);
    }
    this.setColor(0xffffff, this.flash * 0.7);
  }

  // Where a shot leaves: in front of the chest.
  muzzleAt(out) { return out.set(0.1, 1.15, 0.95).multiplyScalar(this.scale).applyEuler(E.set(0, this.yaw, 0)).add(this.group.position); }

  dispose() { this.material.dispose(); this.mesh.skeleton.dispose(); }
}
