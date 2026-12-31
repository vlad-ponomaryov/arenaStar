// Two thumbs: the left half of the screen moves, the right stick shoots (tap = auto-aim, drag = aim, release = fire).
// The ult button works like the attack stick. Keyboard and mouse for a computer.
import { BUTTON } from './sim.js';
import { clamp } from './look.js';

export class Controls {
  constructor() {
    this.touches = new Map();
    this.keys = new Set();
    this.mouse = null;
    this.reset();
  }

  reset() {
    this.move = null; // {id, ox, oy, x, y}
    this.attack = this.ult = this.trick = null;
    this.pending = [];
    this.touches.clear();
    this.keys.clear();
  }

  // Places of the controls for the current screen (CSS pixels); ui draws the same circles.
  layout(w, h, safe) {
    const s = clamp(Math.min(w, h) / 390, 0.82, 1.5), wide = w > h * 1.15;
    this.scale = s;
    const bottom = h - safe.bottom, right = w - safe.right, left = safe.left;
    this.stickRadius = 58 * s;
    this.homeMove = { x: left + 92 * s, y: bottom - 96 * s, r: this.stickRadius };
    this.homeAttack = { x: right - 86 * s, y: bottom - 92 * s, r: 50 * s };
    this.homeUlt = wide ? { x: right - 190 * s, y: bottom - 62 * s, r: 36 * s } : { x: right - 178 * s, y: bottom - 58 * s, r: 36 * s };
    this.homeTrick = { x: right - 58 * s, y: bottom - 194 * s, r: 30 * s };
    this.w = w;
    this.h = h;
  }

  hit(c, x, y, extra = 14) { return Math.hypot(x - c.x, y - c.y) < c.r + extra * this.scale; }

  down(id, x, y) {
    if (this.hit(this.homeTrick, x, y, 12)) { this.trick = { id }; this.pending.push({ buttons: BUTTON.trick, ax: 0, ay: 0 }); return; }
    if (!this.ult && this.hit(this.homeUlt, x, y)) { this.ult = { id, ox: this.homeUlt.x, oy: this.homeUlt.y, x: this.homeUlt.x, y: this.homeUlt.y, far: false }; return; }
    if (x > this.w * 0.5) { if (!this.attack && y > this.h * 0.25) this.attack = { id, ox: x, oy: y, x, y, far: false }; return; }
    if (!this.move && y > this.h * 0.2) this.move = { id, ox: x, oy: y, x, y };
  }

  drag(id, x, y) {
    for (const s of [this.move, this.attack, this.ult]) {
      if (!s || s.id !== id) continue;
      s.x = x;
      s.y = y;
      const d = Math.hypot(x - s.ox, y - s.oy), r = this.stickRadius;
      if (d > r * 0.32) s.far = true;
      // The base follows a thumb that slides away.
      if (s === this.move && d > r * 1.25) { const k = (d - r * 1.25) / d; s.ox += (x - s.ox) * k; s.oy += (y - s.oy) * k; }
    }
  }

  up(id, cancelled = false) {
    if (this.move?.id === id) this.move = null;
    if (this.trick?.id === id) this.trick = null;
    for (const name of ['attack', 'ult']) {
      const s = this[name];
      if (s?.id !== id) continue;
      this[name] = null;
      if (cancelled) continue;
      const v = this.vector(s);
      if (v.length > 0.3) this.pending.push({ buttons: BUTTON[name], ax: v.x * v.length, ay: v.y * v.length });
      else if (!s.far) this.pending.push({ buttons: BUTTON[name] | BUTTON.auto, ax: 0, ay: 0 }); // dragged back to the middle = cancelled
    }
  }

  vector(s) {
    if (!s) return { x: 0, y: 0, length: 0 };
    const dx = s.x - s.ox, dy = -(s.y - s.oy), d = Math.hypot(dx, dy), length = clamp(d / this.stickRadius, 0, 1);
    return d < 1 ? { x: 0, y: 0, length: 0 } : { x: dx / d, y: dy / d, length };
  }

  // What to show on the ground.
  aim(mouseAim) {
    const s = this.ult || this.attack;
    if (!s) return mouseAim;
    const v = this.vector(s);
    if (v.length > 0.3) return { ...v, ult: !!this.ult };
    return s.far ? null : { x: 0, y: 0, length: 0, auto: true, ult: !!this.ult };
  }

  // Input of one tick. Presses are single ticks: the simulation reacts to the rising edge.
  consume() {
    let mx = 0, my = 0;
    if (this.move) {
      const v = this.vector(this.move), k = v.length < 0.16 ? 0 : 1;
      mx = v.x * k;
      my = v.y * k;
    }
    const key = (...names) => names.some((n) => this.keys.has(n));
    if (key('KeyA', 'ArrowLeft')) mx -= 1;
    if (key('KeyD', 'ArrowRight')) mx += 1;
    if (key('KeyW', 'ArrowUp')) my += 1;
    if (key('KeyS', 'ArrowDown')) my -= 1;
    const d = Math.hypot(mx, my);
    if (d > 1) { mx /= d; my /= d; }
    // One press per tick, and an empty tick in between, so that two quick taps are two shots.
    let p = null;
    if (this.rest) this.rest = false;
    else if ((p = this.pending.shift())) this.rest = true;
    if (this.pending.length > 2) this.pending.length = 2;
    return { mx, my, ax: p?.ax || 0, ay: p?.ay || 0, buttons: p?.buttons || 0 };
  }

  get held() { return !!(this.attack || this.ult); }
}
