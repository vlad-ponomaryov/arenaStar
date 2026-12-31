// The six fighters: names, colours, and their moves. Models and motion: KayKit (CC0), put together by Web/tools/kaykit.py.
import * as THREE from 'three';
import { dress, clamp, lerp, smooth } from './look.js';
import { painted } from './paint.js';
import { STYLES } from './styles.js';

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

// The same six in the grown-up styles: clips of the realistic skeleton (Quaternius, CC0; Web/tools/legends.py).
const PEOPLE = {
  pix: { line: 'Боевой маг с водяным посохом', ult: 'Веер волн', trick: 'Кувырок', idle: 'Idle_Torch_Loop', hold: 0.6, tall: 1.0, acts: [['Spell_Simple_Shoot', 0.02, 0.5, 1.1], ['Sword_Regular_B', 0.05, 0.56, 0.9], ['Roll', 0.12, 1.2, 1.7]] },
  bruno: { line: 'Кузнец-великан с молотом, самый крепкий', idle: 'Sword_Idle', hold: 0.5, tall: 1.13, acts: [['Sword_Attack', 0.3, 1.2, 1.7], ['Shield_Dash', 0.1, 1.1, 1.1], ['Sword_Block', 0.1, 1.2, 1.0]] },
  chomp: { line: 'Огненная метательница, бьёт через стены', attack: 'Бомба', ult: 'Огненный шар', idle: 'Idle_Loop', hold: 0, tall: 1.0, acts: [['OverhandThrow', 0.32, 1.2, 1.5], ['OverhandThrow', 0.25, 1.3, 1.3], ['PickUp_Table', 0.1, 0.8, 1.2]] },
  kora: { line: 'Чародейка: врагам вредит, своих лечит', trick: 'Эликсир', idle: 'Idle_Loop', hold: 0, tall: 1.0, acts: [['OverhandThrow', 0.32, 1.2, 1.5], ['Spell_Simple_Shoot', 0.0, 0.5, 0.7], ['Spell_Simple_Enter', 0, 0.55, 0.7]] },
  nova: { line: 'Охотница с тяжёлым арбалетом, бьёт дальше всех', attack: 'Болт', trick: 'Порыв ветра', idle: 'Pistol_Idle_Loop', hold: 1, tall: 1.0, acts: [['Pistol_Shoot', 0.03, 0.6, 1.1], ['Yes', 0.2, 1.2, 1.3], ['Sword_Regular_B', 0.05, 0.56, 1.0]] },
  vex: { line: 'Тень в капюшоне: догонит, ударит и исчезнет', attack: 'Два клинка', ult: 'Крюк', trick: 'Тень', idle: 'Sword_Idle', hold: 0.15, tall: 0.98, acts: [['Sword_Regular_A', 0.03, 0.46, 1.25], ['Melee_Hook', 0.02, 0.48, 1.0], ['Slide_Start', 0.0, 0.6, 1.2]] },
};

export const heroInfo = (id, style) => (STYLES[style]?.heroes === 'people' ? { ...HEROES[id], ...PEOPLE[id] } : HEROES[id]);

// What the two skeletons call things. `delta` = the clips hold turns on top of the fighter's own rest pose.
const RIGS = {
  toy: { mesh: 'hero.', clips: 'clips', upper: /^(spine|chest|head|upperarm|lowerarm|wrist|hand|handslot)/, hips: 'hips', turn: ['chest'], head: 'head', slot: 'handslot.r', scale: HERO_SCALE,
    hurt: ['Hit_A', 0, 0.45, 1.6], death: ['Death_A', 0.8], cheer: 'Cheer', step: 1.3, runs: ['Running_A', 'Walking_Backwards', 'Running_Strafe_Left', 'Running_Strafe_Right'], sprint: 'Running_B', full: /^Dodge/, muzzle: [0.1, 1.15, 0.95] },
  people: { mesh: 'lg.', clips: 'lg.clips', upper: /^(spine|neck|Head|clavicle|upperarm|lowerarm|hand)/, hips: 'pelvis', turn: ['spine_01', 'spine_02', 'spine_03'], head: 'Head', slot: 'hand_r', scale: 1.24, delta: true,
    hurt: ['Hit_Chest', 0.02, 0.33, 1.1], death: ['Death01', 1.35], cheer: 'Dance_Loop', step: 1.0, runs: ['Jog_Fwd_Loop'], sprint: 'Sprint_Loop', full: /^(Roll|Slide|Shield_Dash)/, muzzle: [-0.12, 1.3, 0.7] },
};

const E = new THREE.Euler(), Q = new THREE.Quaternion(), X = new THREE.Vector3(1, 0, 0), STRIDE = 7;

// Frames of all clips (assets 'clips'): pose() mixes one clip into a pose with a weight for legs and for the upper body.
class Moves {
  constructor(assets, bones, rig) {
    const b = assets.bytes(rig.clips);
    this.data = new Int16Array(b.buffer, b.byteOffset, b.byteLength / 2);
    this.clips = assets.index[rig.clips].clips;
    this.count = bones.length;
    this.upper = bones.map((x) => rig.upper.test(x.name));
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
  constructor(assets, id, style = 'toy') {
    this.id = id;
    const look = STYLES[style], people = look.heroes === 'people', rig = (this.rig = RIGS[look.heroes]);
    this.info = people ? { ...HEROES[id], ...PEOPLE[id] } : HEROES[id];
    const model = assets.mesh(rig.mesh + id);
    this.moves = (assets.moves ??= {})[look.heroes] ??= new Moves(assets, model.bones, rig);
    this.material = people ? painted({ map: assets.texture(rig.mesh + id + '.tex'), look: look.shade, hero: true }) : dress(new THREE.MeshLambertMaterial({ vertexColors: true }), { rim: 0.5, lift: 0.1 });
    this.group = new THREE.Group(); // position and heading
    this.body = new THREE.Group(); // squash, hop, fall
    this.group.add(this.body);
    this.scale = rig.scale * (people ? this.info.tall : this.info.size);
    this.height = (people ? 2.0 : id === 'kora' ? 2.72 : id === 'pix' ? 2.45 : 2.3) * this.scale;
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
    if (people && look.outline) {
      this.edge = new THREE.SkinnedMesh(model.geometry, painted({ map: this.material.map, look: 'edge' }));
      this.edge.bind(this.mesh.skeleton, new THREE.Matrix4());
      this.edge.frustumCulled = false;
      this.body.add(this.edge);
    }
    const bone = (name) => this.bones.find((b) => b.name === name);
    this.head = bone(rig.head);
    this.hips = bone(rig.hips);
    this.slot = bone(rig.slot);
    this.waist = rig.turn.map(bone);
    this.cape = ['cape_1', 'cape_2', 'cape_3'].map(bone).filter(Boolean);
    this.rest = rig.delta ? this.bones.map((b) => [b.position.clone(), b.quaternion.clone()]) : null;
    this.out = new Float32Array(this.bones.length * STRIDE);
    this.body.scale.setScalar(this.scale);
    this.reset();
  }

  reset() {
    Object.assign(this, { yaw: 0, phase: Math.random(), run: 0, legs: [1, 0, 0, 0], act: null, hurt: 0, flash: 0, fall: 0, cheer: 0, dash: 0, kick: 0, dead: false, time: Math.random() * 10, turnLegs: 0, wind: 0 });
    for (let b = 0; b < this.bones.length; b++) this.out[b * STRIDE + 3] = 1;
    this.moves.pose(this.out, this.info.idle, 0, 1, 1, true);
    this.body.position.set(0, 0, 0);
    this.body.rotation.set(0, 0, 0);
    this.body.scale.setScalar(this.scale);
  }

  // slot: 0 attack, 1 ult, 2 trick.
  attack(slot = 0) {
    const [name, from, to, speed] = this.info.acts[slot];
    this.act = { name, at: from, from, to, speed, full: this.rig.full.test(name) };
    this.kick = slot < 2 ? 1 : 0.4;
  }

  ouch() { this.hurt = 1; this.flash = 1; const [name, from, to, speed] = this.rig.hurt; if (!this.act) this.act = { name, at: from + 0.05, from, to, speed }; }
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
    if (this.edge) this.edge.visible = !ghost;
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

    const { moves, out, info, rig } = this;
    if (this.dead) {
      moves.pose(out, rig.death[0], this.fall * rig.death[1], 1, 1, false);
    } else {
      const idle = this.cheer > 0 ? rig.cheer : info.idle;
      const ease = 1 - Math.exp(-dt * 20);
      moves.pose(out, idle, this.time, ease, ease, true);
      if (this.run > 0.02) {
        // Legs go where the fighter goes, the body looks where it aims.
        let a = moving === null ? 0 : Math.atan2(Math.sin(moving - this.yaw), Math.cos(moving - this.yaw));
        const four = rig.runs.length > 1, back = Math.abs(a) > (four ? 2.2 : 1.75), side = four && !back && Math.abs(a) > 0.95, want = [!back && !side ? 1 : 0, back ? 1 : 0, side && a > 0 ? 1 : 0, side && a < 0 ? 1 : 0];
        for (let i = 0; i < 4; i++) this.legs[i] = lerp(this.legs[i], want[i], 1 - Math.exp(-dt * 12));
        this.turnLegs = lerp(this.turnLegs, back ? Math.atan2(Math.sin(a + Math.PI), Math.cos(a + Math.PI)) : side ? 0 : clamp(a, -1.35, 1.35), 1 - Math.exp(-dt * 12));
        const pace = dt * clamp(speed / 3.1, 0.6, 1.7) * (info.size > 1.1 ? 0.9 : 1.05), first = this.dash > 0.5 ? rig.sprint : rig.runs[0];
        if (four) {
          this.phase += pace;
          let sum = 0;
          for (let i = 0; i < 4; i++) {
            const w = this.legs[i];
            if (w < 0.02) continue;
            sum += w;
            const name = i ? rig.runs[i] : first, t = this.phase * moves.length(name) * rig.step, k = (w / sum) * this.run;
            moves.pose(out, name, t, k, k * (1 - (info.hold || 0)), true);
          }
        } else { // one run: backwards it plays in reverse
          this.phase += pace * (back ? -1 : 1);
          moves.pose(out, first, this.phase * moves.length(first) * 1.45, this.run, this.run * (1 - (info.hold || 0)), true);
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
      if (this.rest) {
        this.bones[b].quaternion.set(out[o], out[o + 1], out[o + 2], out[o + 3]).premultiply(this.rest[b][1]);
        this.bones[b].position.fromArray(out, o + 4).add(this.rest[b][0]);
      } else {
        this.bones[b].quaternion.fromArray(out, o);
        this.bones[b].position.fromArray(out, o + 4);
      }
    }
    if (!this.dead) {
      // Hips follow the feet, the chest turns back to the aim.
      const t = this.turnLegs * this.run;
      if (Math.abs(t) > 0.01) {
        if (rig.delta) {
          this.twist(this.hips, t);
          for (const b of this.waist) this.twist(b, -t / this.waist.length);
        } else {
          this.hips.quaternion.premultiply(Q.setFromEuler(E.set(0, t, 0)));
          this.waist[0].quaternion.premultiply(Q.setFromEuler(E.set(0, -t, 0)));
        }
      }
      if (stunned) this.head.quaternion.multiply(Q.setFromEuler(E.set(0.15, 0, Math.sin(this.time * 9) * 0.3)));
    }

    if (this.cape.length) {
      // The cape trails behind the run and settles with a soft wave.
      this.wind = lerp(this.wind, clamp(speed / 3, 0, 1.6) * (moving === null ? 1 : Math.max(0.15, Math.cos(moving - this.yaw))) + (this.act ? 0.25 : 0), 1 - Math.exp(-dt * 7));
      const back = this.cape[0].parent;
      Q.identity();
      for (let p = back; p && p !== this.body; p = p.parent) Q.premultiply(p.quaternion);
      Q.multiply((this.backRest ??= this.restTurn(back).invert()));
      const down = new THREE.Vector3(0, -1, 0).applyQuaternion(Q), lean = clamp(Math.atan2(-down.z, -down.y), -0.6, 1.5);
      this.cape.forEach((b, i) => b.quaternion.setFromAxisAngle(X, 0.03 - lean * [0.55, 0.12, 0.05][i] + this.wind * [0.42, 0.22, 0.12][i] + Math.sin(this.time * (2.1 + this.wind * 7) - i * 0.9) * (0.02 + this.wind * 0.07)).premultiply(this.rest[this.bones.indexOf(b)][1]));
    }

    // Squash and recoil of the whole figure.
    const s = this.scale, soft = rig.delta ? 0.35 : 1, squash = 1 - (this.hurt * 0.12 - this.kick * 0.03) * soft;
    this.body.scale.set(s * (1 + (1 - squash) * 0.7), s * squash, s * (1 + (1 - squash) * 0.7));
    this.body.position.set(0, 0, this.id === 'bruno' ? 0 : -this.kick * 0.1);
    if (this.dead) {
      this.fall = Math.min(1.6, this.fall + dt * 1.5);
      this.body.scale.multiplyScalar(1 - smooth(clamp((this.fall - 1.15) / 0.4, 0, 1)) * 0.98);
    }
    this.setColor(0xffffff, this.flash * 0.7);
  }

  restTurn(bone) {
    const q = new THREE.Quaternion();
    for (let p = bone; p && p !== this.body; p = p.parent) q.premultiply(this.rest[this.bones.indexOf(p)][1]);
    return q;
  }

  // Turns a bone round the vertical of the figure, whatever its own axes are.
  twist(bone, angle) {
    Q.identity();
    for (let p = bone.parent; p && p !== this.body; p = p.parent) Q.premultiply(p.quaternion);
    const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0).applyQuaternion(Q.invert()), angle);
    bone.quaternion.premultiply(q);
  }

  // Where a shot leaves: in front of the chest.
  muzzleAt(out) { return out.fromArray(this.rig.muzzle).multiplyScalar(this.scale).applyEuler(E.set(0, this.yaw, 0)).add(this.group.position); }

  dispose() { this.material.dispose(); this.edge?.material.dispose(); this.mesh.skeleton.dispose(); }
}
