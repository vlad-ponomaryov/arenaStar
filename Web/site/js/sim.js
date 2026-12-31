// The fight itself: Arena.Core + Arena.Bots compiled to WebAssembly (Web/Arena.Web). One call per 1/30 s tick, then the
// whole visible state is read from one float array. Two copies are kept, so that the views can glide between ticks.

export const TICK = 1 / 30;
export const BUTTON = { attack: 1, ult: 2, trick: 4, auto: 8 };
export const EVENT = {
  spawned: 1, charge: 2, fired: 3, damaged: 4, healed: 5, defeated: 6, projectileHit: 7, projectileEnded: 8, areaTriggered: 9,
  ultReady: 10, status: 11, tileBroken: 12, pickupSpawned: 13, pickupCollected: 14, acornsDropped: 15, countdown: 16,
  countdownReset: 17, ended: 18, boxDamaged: 19, fog: 20, placed: 21,
};
export const MODE = { acorns: 1, beast: 2 };

export class Sim {
  constructor(runtime, api, pack) {
    this.runtime = runtime;
    this.api = api;
    this.content = JSON.parse(api.Load(pack));
    const l = (this.layout = this.content.layout);
    this.now = new Float32Array(l.size);
    this.before = new Float32Array(l.size);
    this.events = [];
  }

  start({ map, mode, fighter, difficulty, seed, autopilot = false }) {
    this.map = this.content.maps[map];
    this.mode = mode;
    this.api.Start(map, mode, fighter, difficulty, seed | 0, autopilot);
    this.read();
    this.before.set(this.now);
    this.events.length = 0;
    this.time = 0;
  }

  // Runs the ticks that are due and calls onTick after each. input() is asked once per tick.
  advance(dt, input, onTick) {
    this.time += Math.min(dt, 0.2);
    let n = 0;
    while (this.time >= TICK && n < 6) {
      this.time -= TICK;
      n++;
      const i = input();
      this.before.set(this.now);
      this.api.Tick(i.mx, i.my, i.ax, i.ay, i.buttons);
      this.read();
      onTick();
      if (this.ended) break;
    }
    if (this.time > TICK) this.time = 0;
    this.alpha = this.ended ? 1 : this.time / TICK;
    return n;
  }

  read() {
    const heap = this.runtime.localHeapViewF32();
    const from = this.api.FrameAddress() >> 2;
    this.now.set(heap.subarray(from, from + this.layout.size));
    const { events, eventStride } = this.layout, a = this.now;
    this.events.length = 0;
    for (let i = 0, n = a[28]; i < n; i++) {
      const o = events + i * eventStride;
      this.events.push({ type: a[o], source: a[o + 1], target: a[o + 2], value: a[o + 3], x: a[o + 4], y: a[o + 5], dx: a[o + 6], dy: a[o + 7], ability: a[o + 8] });
    }
    for (const e of this.events) {
      if (e.type === EVENT.fired) e.ability = e.value;
      else if (e.type === EVENT.projectileHit || e.type === EVENT.projectileEnded) e.ability = this.abilityOf('projectiles', 24, this.layout.projectileStride, e);
      else if (e.type === EVENT.areaTriggered) e.ability = this.abilityOf('areas', 25, this.layout.areaStride, e);
    }
  }

  // The event names a slot; which ability it was stands in the frame before (or, for a new one, in this one).
  abilityOf(list, count, stride, e) {
    for (const a of [this.before, this.now])
      for (let i = 0, n = a[count], o = this.layout[list]; i < n; i++, o += stride) if (a[o] === e.value) return a[o + 9];
    return e.source >= 0 ? this.fighter(e.source).def * 3 : -1;
  }

  get tick() { return this.now[0]; }
  get ended() { return this.now[1] === 1; }
  get winner() { return this.now[5]; }
  get count() { return this.now[15]; }
  get mvp() { return this.now[16]; }

  fighter(i, a = this.now) {
    const o = this.layout.fighters + i * this.layout.fighterStride;
    return {
      alive: a[o] === 1, def: a[o + 1], team: a[o + 2], x: a[o + 3], y: a[o + 4], fx: a[o + 5], fy: a[o + 6], vx: a[o + 7], vy: a[o + 8],
      health: a[o + 9], maxHealth: a[o + 10], charges: a[o + 11], progress: a[o + 12], ult: a[o + 13], tricks: a[o + 14], trickAt: a[o + 15],
      acorns: a[o + 16], berries: a[o + 17], visible: a[o + 18] === 1, inBush: a[o + 19] === 1, invisible: a[o + 20] === 1, stunned: a[o + 21] === 1,
      speed: a[o + 22], taken: a[o + 23], dashing: a[o + 24] === 1, respawnAt: a[o + 25], kills: a[o + 26], deaths: a[o + 27], damage: a[o + 28],
      healing: a[o + 29], collected: a[o + 30], place: a[o + 31], boosted: a[o + 32], revealed: a[o + 33] === 1,
    };
  }

  // Position between the last two ticks; a jump of more than two cells (respawn) is not smoothed.
  at(i, out) {
    const o = this.layout.fighters + i * this.layout.fighterStride + 3;
    return mix(this.before, o, this.now, o, this.alpha, out);
  }

  *list(name, count, stride) {
    const from = this.layout[name];
    for (let i = 0, n = this.now[count]; i < n; i++) yield from + i * stride;
  }

  projectiles() {
    const out = [], { projectileStride: s, projectiles } = this.layout, a = this.now;
    const old = new Map();
    for (let i = 0, n = this.before[24]; i < n; i++) old.set(this.before[projectiles + i * s] * 65536 + this.before[projectiles + i * s + 1], projectiles + i * s);
    for (const o of this.list('projectiles', 24, s)) {
      const key = a[o] * 65536 + a[o + 1], was = old.get(key);
      const p = { key, spawn: a[o + 1], owner: a[o + 2], ally: a[o + 3] === 1, x: a[o + 4], y: a[o + 5], dx: a[o + 6], dy: a[o + 7], radius: a[o + 8], ability: a[o + 9], boost: a[o + 10] };
      if (was !== undefined) mix(this.before, was + 4, a, o + 4, this.alpha, p);
      out.push(p);
    }
    return out;
  }

  areas() {
    const out = [], a = this.now;
    for (const o of this.list('areas', 25, this.layout.areaStride))
      out.push({ key: a[o] * 65536 + a[o + 1], spawn: a[o + 1], owner: a[o + 2], ally: a[o + 3] === 1, x: a[o + 4], y: a[o + 5], ox: a[o + 6], oy: a[o + 7], radius: a[o + 8], ability: a[o + 9], kind: a[o + 10], activate: a[o + 11], expire: a[o + 12], triggered: a[o + 13] === 1 });
    return out;
  }

  pickups() {
    const out = [], a = this.now;
    for (const o of this.list('pickups', 26, this.layout.pickupStride))
      out.push({ key: a[o] * 65536 + a[o + 1], spawn: a[o + 1], kind: a[o + 2], value: a[o + 3], x: a[o + 4], y: a[o + 5] });
    return out;
  }

  boxes() {
    const out = [], a = this.now;
    for (const o of this.list('boxes', 27, this.layout.boxStride)) out.push({ cell: a[o], health: a[o + 1] });
    return out;
  }

  ability(ref) {
    if (ref < 0) return null;
    return this.content.fighters[Math.floor(ref / 3)][['attack', 'ult', 'trick'][ref % 3]];
  }
}

function mix(a, i, b, j, k, out) {
  const ax = a[i], ay = a[i + 1], bx = b[j], by = b[j + 1];
  const jump = (bx - ax) ** 2 + (by - ay) ** 2 > 4;
  out.x = jump ? bx : ax + (bx - ax) * k;
  out.y = jump ? by : ay + (by - ay) * k;
  return out;
}
