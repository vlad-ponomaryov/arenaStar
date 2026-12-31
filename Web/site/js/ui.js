// Everything flat: menu, signs above the fighters, sticks, score, pause, results. Drawn on one 2D canvas over the 3D view.
import { HEROES, heroInfo } from './heroes.js';
import { SKINS } from './skins.js';
import { STYLES } from './styles.js';
import { MODE, TICK } from './sim.js';
import { clamp, lerp, smooth } from './look.js';

const INK = '#1b1530', PAPER = '#fff8e8', SUN = '#ffcf33', SUN2 = '#f09a16', ALLY = '#3aa9ff', ENEMY = '#ff4f4f', OWN = '#57e389', GOLD = '#ffd94a';
const FONT = 'Nunito, "Nunito Sans", system-ui, sans-serif';
export const BOTS = [['Новичок', 0], ['Лёгкий', 1], ['Средний', 2]];
export const MODES = [
  { mode: MODE.acorns, name: 'goal', text: 'goalText', icon: 'icon.acorn' },
  { mode: MODE.beast, name: 'beast', text: 'beastText', icon: 'icon.paw' },
];

export class UI {
  constructor(canvas, assets) {
    this.canvas = canvas;
    this.g = canvas.getContext('2d');
    this.assets = assets;
    this.buttons = [];
    this.pressed = null;
    this.safe = { top: 0, right: 0, bottom: 0, left: 0 };
    this.time = 0;
    this.faces = {};
    this.feed = [];
    this.setStyle('toy');
  }

  setStyle(style) { this.style = style; this.skin = SKINS[style]; this.words = this.skin.words; }
  hero(id) { return heroInfo(id, this.style); }
  ink(color) { return this.skin.colors[color] ?? color; }
  fade(colors, y0, y1) { const f = this.g.createLinearGradient(0, y0, 0, y1); colors.forEach((c, i) => f.addColorStop(i / (colors.length - 1), c)); return f; }

  resize(w, h, ratio) {
    this.w = w;
    this.h = h;
    this.canvas.width = Math.round(w * ratio);
    this.canvas.height = Math.round(h * ratio);
    this.ratio = ratio;
    this.wide = w > h * 1.15;
    this.s = clamp(Math.min(w, h) / 390, 0.78, 1.5);
  }

  begin(dt) {
    this.time += dt;
    this.g.setTransform(this.ratio, 0, 0, this.ratio, 0, 0);
    this.g.clearRect(0, 0, this.w, this.h);
    this.buttons.length = 0;
  }

  // --- small kit -------------------------------------------------------------------------------------------------------
  rect(x, y, w, h, r, fill, stroke = null, line = 0) {
    const g = this.g, cut = this.skin.corner === 'cut';
    r = Math.min(r * this.skin.radius, w / 2, h / 2);
    fill = this.ink(fill);
    stroke = this.ink(stroke);
    g.beginPath();
    if (cut) { g.moveTo(x + r, y); g.lineTo(x + w - r, y); g.lineTo(x + w, y + r); g.lineTo(x + w, y + h - r); g.lineTo(x + w - r, y + h); g.lineTo(x + r, y + h); g.lineTo(x, y + h - r); g.lineTo(x, y + r); g.closePath(); }
    else {
    g.moveTo(x + r, y);
    g.arcTo(x + w, y, x + w, y + h, r);
    g.arcTo(x + w, y + h, x, y + h, r);
    g.arcTo(x, y + h, x, y, r);
    g.arcTo(x, y, x + w, y, r);
    g.closePath();
    }
    if (fill) { g.fillStyle = fill; g.fill(); }
    if (stroke) { g.strokeStyle = stroke; g.lineWidth = line; g.stroke(); }
  }

  circle(x, y, r, fill, stroke = null, line = 0) {
    const g = this.g;
    fill = this.ink(fill);
    stroke = this.ink(stroke);
    g.beginPath();
    g.arc(x, y, Math.max(r, 0), 0, Math.PI * 2);
    if (fill) { g.fillStyle = fill; g.fill(); }
    if (stroke) { g.strokeStyle = stroke; g.lineWidth = line; g.stroke(); }
  }

  text(value, x, y, size, { color = '#fff', align = 'left', outline = 0, ink = INK, weight = 800, max = 0, alpha = 1 } = {}) {
    const g = this.g;
    const face = this.skin.font && size > 15.5 * this.s ? (k) => `${this.skin.font === 'Philosopher' ? '700' : '400'} ${k}px "${this.skin.font}", ${FONT}` : (k) => `${weight} ${k}px ${FONT}`;
    g.font = face(size);
    if (max) { const w = g.measureText(value).width; if (w > max) { size *= max / w; g.font = face(size); } }
    if (typeof color === 'string') color = this.ink(color);
    ink = this.ink(ink);
    g.textAlign = align;
    g.textBaseline = 'middle';
    g.globalAlpha = alpha;
    if (outline) {
      g.lineJoin = 'round';
      g.strokeStyle = ink;
      g.lineWidth = outline;
      g.strokeText(value, x, y + size * 0.05);
    }
    g.fillStyle = color;
    g.fillText(value, x, y + size * 0.05);
    g.globalAlpha = 1;
    return g.measureText(value).width;
  }

  icon(name, x, y, size, alpha = 1) {
    if (this.style !== 'toy' && (name === 'icon.acorn' || name === 'icon.paw')) { this.sign2(name, x, y, size, alpha); return; }
    const i = this.assets.images[name];
    if (!i) return;
    this.g.globalAlpha = alpha;
    this.g.drawImage(i, x - size / 2, y - size / 2, size, size);
    this.g.globalAlpha = 1;
  }

  // Crystal and crossed blades: the goals of the two modes in the grown-up styles.
  sign2(name, x, y, size, alpha) {
    const g = this.g, k = size / 2;
    g.save();
    g.globalAlpha = alpha;
    g.translate(x, y);
    g.lineJoin = 'round';
    const poly = (p, fill) => { g.beginPath(); p.forEach(([a, b], i) => (i ? g.lineTo(a * k, b * k) : g.moveTo(a * k, b * k))); g.closePath(); g.fillStyle = fill; g.fill(); };
    if (name === 'icon.acorn') {
      const edge = [[0, -0.95], [0.52, -0.42], [0.42, 0.4], [0, 0.95], [-0.42, 0.4], [-0.52, -0.42]];
      g.beginPath(); edge.forEach(([a, b], i) => (i ? g.lineTo(a * k, b * k) : g.moveTo(a * k, b * k))); g.closePath(); g.lineWidth = size * 0.14; g.strokeStyle = '#0a0f1c'; g.stroke();
      poly([[0, -0.95], [-0.52, -0.42], [-0.16, -0.3]], '#a8f0ff'); poly([[0, -0.95], [0.52, -0.42], [0.18, -0.3], [-0.16, -0.3]], '#e8fdff'); poly([[-0.52, -0.42], [-0.16, -0.3], [-0.06, 0.95], [-0.42, 0.4]], '#38b4ee'); poly([[-0.16, -0.3], [0.18, -0.3], [0, 0.95], [-0.06, 0.95]], '#7fe0ff'); poly([[0.18, -0.3], [0.52, -0.42], [0.42, 0.4], [0, 0.95]], '#1c74c8');
    } else for (const s of [-1, 1]) {
      g.save(); g.scale(s, 1); g.rotate(0.72);
      g.lineWidth = size * 0.13; g.strokeStyle = '#0a0f1c';
      const blade = [[-0.11, 0.35], [-0.11, -0.8], [0, -1.02], [0.11, -0.8], [0.11, 0.35]];
      g.beginPath(); blade.forEach(([a, b], i) => (i ? g.lineTo(a * k, b * k) : g.moveTo(a * k, b * k))); g.closePath(); g.stroke();
      g.strokeRect(-0.34 * k, 0.33 * k, 0.68 * k, 0.12 * k); g.strokeRect(-0.07 * k, 0.45 * k, 0.14 * k, 0.42 * k);
      poly([[-0.11, 0.35], [-0.11, -0.8], [0, -1.02], [0, 0.35]], '#f4f8ff'); poly([[0, 0.35], [0, -1.02], [0.11, -0.8], [0.11, 0.35]], '#9fb0c8');
      g.fillStyle = '#e0b050'; g.fillRect(-0.34 * k, 0.33 * k, 0.68 * k, 0.12 * k); g.fillStyle = '#8a5a2c'; g.fillRect(-0.07 * k, 0.45 * k, 0.14 * k, 0.42 * k);
      g.restore();
    }
    g.restore();
  }

  // Three overlapping spots: the sign of the style button.
  brush(x, y, size, color) {
    const r = size * 0.27;
    [[0, -0.24, '#ff6a5a'], [-0.24, 0.17, '#ffd24a'], [0.24, 0.17, '#4fb8ff']].forEach(([a, b, c]) => this.circle(x + a * size, y + b * size, r, c, color, 1.6 * this.s));
  }

  // The frame of a button outside the toy style.
  frame(x, y, w, h, r, id, { fill, foot, selected }) {
    const { s, skin, g } = this, main = fill === SUN, down = this.pressed === id, tone = main ? skin.play : selected ? skin.chosen : fill && this.ink(fill) !== fill && !['#4b3f78', '#3b3166'].includes(fill) ? [this.ink(fill), this.ink(fill)] : skin.panel;
    if (skin.corner === 'ink') {
      const d = 4 * s, o = down ? d * 0.8 : 0;
      this.rect(x + d * 0.7, y + d, w, h - d, r, '#0d0a14');
      this.rect(x + o * 0.7, y + o, w, h - d, r, this.fade(tone, y, y + h), '#0d0a14', 2.6 * s);
      return y + o + (h - d) / 2;
    }
    if (selected || main) { g.save(); g.shadowColor = main ? 'rgba(255,190,90,0.55)' : 'rgba(110,170,255,0.6)'; g.shadowBlur = 14 * s; this.rect(x, y, w, h, r, foot); g.restore(); }
    this.rect(x, y, w, h, r, this.fade(down ? [...tone].reverse() : tone, y, y + h), main ? '#fff0c0' : selected ? '#f2d08a' : skin.soft, (main || selected ? 1.8 : 1.2) * s);
    this.rect(x + 3.5 * s, y + 3.5 * s, w - 7 * s, h - 7 * s, r * 0.8, null, main ? 'rgba(90,50,10,0.45)' : 'rgba(255,255,255,0.09)', 1 * s);
    return y + h / 2;
  }

  // Chunky button: a darker foot that disappears while it is pressed.
  button(id, x, y, w, h, label, { fill = '#4b3f78', foot = '#2c2350', color = '#fff', size = 18, icon = null, selected = false, sub = null, round = 16 } = {}) {
    this.buttons.push({ id, x, y, w, h });
    const down = this.pressed === id ? 1 : 0, d = 5 * this.s, top = y + (down ? d * 0.8 : 0), r = round * this.s;
    let cy = top + (h - d) / 2;
    if (this.style !== 'toy') { cy = this.frame(x, y, w, h, r, id, { fill, foot, selected }); if (this.skin.dark && color === '#fff' && fill !== '#8a3f5c') color = this.skin.dark; } else {
      this.rect(x, y + d, w, h - d, r, foot);
      this.rect(x, top, w, h - d, r, fill, selected ? '#fff' : null, selected ? 3 * this.s : 0);
      this.rect(x + 4 * this.s, top + 3 * this.s, w - 8 * this.s, (h - d) * 0.42, r * 0.8, 'rgba(255,255,255,0.13)');
    }
    if (icon && label) {
      const s = Math.min(h * 0.62, 44 * this.s), pad = 12 * this.s;
      if (icon.startsWith('look.')) this.spot(icon.slice(5), x + pad + s / 2, cy, s); else if (icon === 'brush') this.brush(x + pad + s / 2, cy, s * 0.8, color); else this.icon(icon, x + pad + s / 2, cy, s);
      const tx = x + pad * 1.6 + s, max = w - (tx - x) - pad;
      this.text(label, tx, sub ? cy - 9 * this.s : cy, size, { color, max });
      if (sub) this.text(sub, tx, cy + 11 * this.s, 12.5 * this.s, { color, weight: 700, max, alpha: 0.85 });
    } else if (icon) this.icon(icon, x + w / 2, cy, h * 0.6);
    else this.text(label, x + w / 2, cy, size, { color, align: 'center', max: w - 14 * this.s });
  }

  press(x, y) { const b = this.find(x, y); this.pressed = b?.id ?? null; return !!b; }
  release(x, y) { const b = this.find(x, y), id = this.pressed; this.pressed = null; return b && b.id === id ? id : null; }
  find(x, y) { return [...this.buttons].reverse().find((b) => x >= b.x - 4 && x <= b.x + b.w + 4 && y >= b.y - 4 && y <= b.y + b.h + 4); }

  // --- menu ------------------------------------------------------------------------------------------------------------
  menu(state, order, content) {
    const { w, h, s, safe, wide } = this, id = order[state.fighter], hero = this.hero(id), def = content.fighters[state.fighter], g = this.g, plain = this.style === 'toy', comic = this.style === 'comic';
    const pad = 16 * s, left = safe.left + pad, right = w - safe.right - pad, top = safe.top + pad * 0.8, bottom = h - safe.bottom - pad * 0.8;
    const shade = (x0, y0, x1, y1, a) => { const f = g.createLinearGradient(x0, y0, x1, y1); const q = plain ? '29,22,58' : comic ? '255,205,30' : '6,10,20'; f.addColorStop(0, `rgba(${q},${a})`); f.addColorStop(1, `rgba(${q},0)`); g.fillStyle = f; g.fillRect(0, 0, w, h); };
    if (wide) { shade(0, 0, w * 0.4, 0, 0.85); shade(w, 0, w * 0.62, 0, 0.85); }
    this.text('ARENA', left, top + 20 * s, (plain ? 34 : 36) * s, { outline: (plain ? 6 : 5) * s, color: plain ? SUN : this.fade(this.skin.title, top + 6 * s, top + 34 * s) });
    const sw = 118 * s;
    this.button('style', right - 54 * s - sw, top, sw, 44 * s, STYLES[state.style].short, { size: 15 * s, icon: 'brush' });
    this.button('sound', right - 46 * s, top, 46 * s, 44 * s, state.sound ? '♪' : '✕', { size: 22 * s, fill: state.sound ? '#4b3f78' : '#7a4358' });

    const chips = (x, y, size, gap, perRow) => order.forEach((k, i) => {
      const cx = x + (i % perRow) * (size + gap), cy = y + Math.floor(i / perRow) * (size + gap), on = i === state.fighter;
      this.buttons.push({ id: 'hero' + i, x: cx, y: cy, w: size, h: size });
      const c = '#' + HEROES[k].color.toString(16).padStart(6, '0');
      this.rect(cx + (comic ? 3 * s : 0), cy + 3 * s, size, size, 14 * s, INK);
      const f = g.createLinearGradient(0, cy, 0, cy + size);
      f.addColorStop(0, plain || comic ? c : on ? '#4a6ea8' : '#2b3c5c');
      f.addColorStop(1, plain ? '#3a2f63' : comic ? '#ffffff' : '#0c1424');
      this.rect(cx, cy, size, size, 14 * s, f);
      if (this.faces[k]) { g.save(); this.rect(cx, cy, size, size, 14 * s, null); g.clip(); g.drawImage(this.faces[k], cx, cy, size, size); g.restore(); }
      this.rect(cx + 1.5 * s, cy + 1.5 * s, size - 3 * s, size - 3 * s, 13 * s, null, comic ? (on ? '#ff3328' : INK) : on ? SUN : plain ? 'rgba(255,255,255,0.25)' : this.skin.soft, (on ? (plain ? 4 : 3) : plain || comic ? 2.4 : 1.2) * s);
    });
    const card = (x, y, cw) => {
      const rw = this.text(hero.name, x, y, 40 * s, { outline: (plain ? 7 : comic ? 7 : 4) * s, max: cw, color: plain ? '#fff' : comic ? '#ffffff' : this.fade(['#ffffff', '#e8c98a'], y - 16 * s, y + 16 * s) });
      g.font = `800 ${15 * s}px ${FONT}`;
      const tag = hero.role, tw = g.measureText(tag).width + (plain ? 20 : 26) * s;
      if (rw + tw + 12 * s < cw) { this.rect(x + rw + 12 * s, y - 13 * s, tw, 26 * s, 13 * s, plain || comic ? '#' + hero.color.toString(16).padStart(6, '0') : '#17233b', plain ? null : this.skin.line, plain ? 0 : (comic ? 2.4 : 1.2) * s); this.text(tag, x + rw + 12 * s + tw / 2, y, 15 * s, { align: 'center', outline: (plain || comic ? 3 : 0) * s, color: plain || comic ? '#fff' : '#f2d08a' }); }
      this.text(hero.line, x, y + 32 * s, 14.5 * s, { color: PAPER, weight: 700, max: cw });
      return y + 32 * s;
    };
    const stats = (x, y, cw) => {
      const rows = [['Здоровье', def.health / 5600, String(def.health)], ['Дальность', def.attack.range / 10, def.attack.range.toFixed(1)], ['Скорость', def.speed / 3.6, def.speed.toFixed(1)]];
      rows.forEach(([n, k, v], i) => {
        const ry = y + i * 21 * s, bx = x + 86 * s, bw = cw - 86 * s - 44 * s;
        this.text(n, x, ry, 13.5 * s, { color: PAPER, weight: 700 });
        this.rect(bx, ry - 5 * s, bw, 10 * s, 5 * s, comic ? '#ffffff' : 'rgba(255,255,255,0.2)', comic ? INK : null, 2 * s);
        this.rect(bx, ry - 5 * s, bw * clamp(k, 0.05, 1), 10 * s, 5 * s, comic ? '#ff3328' : SUN);
        this.text(v, x + cw, ry, 13.5 * s, { align: 'right', color: comic ? PAPER : '#fff' });
      });
      return y + rows.length * 21 * s;
    };
    const skills = (x, y, cw) => [['icon.ult', hero.ult, hero.ultText], ['icon.trick', hero.trick, hero.trickText]].forEach(([i, n, t], k) => {
      const ry = y + k * 42 * s;
      this.circle(x + 17 * s, ry, 17 * s, comic ? '#35c8ff' : plain ? 'rgba(255,255,255,0.16)' : '#17233b', plain ? null : this.skin.line, (comic ? 2.4 : 1.2) * s);
      this.icon(i, x + 17 * s, ry, 26 * s);
      this.text(n, x + 44 * s, ry - 9 * s, (plain ? 15 : 16) * s, { max: cw - 44 * s, color: comic ? PAPER : plain ? '#fff' : '#f2d9a4' });
      this.text(t, x + 44 * s, ry + 9 * s, 13 * s, { color: PAPER, weight: 700, max: cw - 44 * s, alpha: 0.9 });
    });
    const modes = (x, y, cw, mh) => MODES.forEach((m, i) => {
      const on = state.mode === m.mode;
      this.button('mode' + m.mode, x, y + i * (mh + 8 * s), cw, mh, this.words[m.name], { icon: m.icon, sub: this.words[m.text], size: 17 * s, fill: on ? '#6b52c8' : '#3b3166', foot: '#231b42', selected: on });
    });
    const bots = (x, y, cw, bh) => { const gap = 8 * s, bw = (cw - gap * 2) / 3; BOTS.forEach(([n, d], i) => this.button('bots' + d, x + i * (bw + gap), y, bw, bh, n, { size: (plain ? 14.5 : 15.6) * s, fill: state.bots === d ? '#6b52c8' : '#3b3166', foot: '#231b42', selected: state.bots === d, round: 13 })); };
    const play = (x, y, cw, ph) => this.button('play', x, y, cw, ph, 'ИГРАТЬ', { size: 30 * s, fill: SUN, foot: SUN2, color: '#4a2500', round: 20 });

    if (wide) {
      const lw = Math.min(w * 0.31, 330 * s), rw = Math.min(w * 0.3, 310 * s), rx = right - rw;
      const free = bottom - top - 50 * s, size = clamp((lw - 5 * 7 * s) / 6, 36 * s, 62 * s);
      let y = card(left, top + 74 * s, lw);
      y = stats(left, y + 26 * s, lw);
      if (free > 245 * s) skills(left, y + 16 * s, lw);
      chips(left, bottom - size, size, 7 * s, 6);
      const mh = 58 * s;
      play(rx, bottom - 72 * s, rw, 72 * s);
      this.text('Боты', rx, bottom - 72 * s - 70 * s, 13.5 * s, { color: PAPER, weight: 700 });
      bots(rx, bottom - 72 * s - 58 * s, rw, 44 * s);
      modes(rx, bottom - 72 * s - 84 * s - mh * 2 - 8 * s - 8 * s, rw, mh);
    } else {
      const cw = right - left, size = Math.min((cw - 5 * 7 * s) / 6, 74 * s), ph = 62 * s, mh = 54 * s, tall = h > 640 * s;
      const sheet = bottom - ph - 50 * s - mh * 2 - 18 * s - size - 14 * s - (tall ? 82 * s : 0) - 56 * s;
      const f = g.createLinearGradient(0, sheet, 0, h);
      const tones = this.skin.sheet || ['#43368a', '#2c2359', '#231b47'];
      tones.forEach((c, i) => f.addColorStop(i / 2, c));
      this.rect(-6 * s, sheet - (plain ? 5 : 2) * s, w + 12 * s, h - sheet + 60 * s, 30 * s, plain ? 'rgba(255,255,255,0.28)' : this.skin.line);
      this.rect(-6 * s, sheet + (comic ? 2 * s : 0), w + 12 * s, h - sheet + 60 * s, 28 * s, f);
      let y = bottom - ph;
      play(left, y, cw, ph);
      y -= 50 * s;
      bots(left, y, cw, 41 * s);
      y -= mh * 2 + 17 * s;
      modes(left, y, cw, mh);
      y -= size + 14 * s;
      chips(left, y, size, 7 * s, 6);
      if (tall) { y -= 74 * s; skills(left, y, cw); }
      card(left, sheet + 4 * s, cw);
    }
  }

  // Choice of the look: the fighter stands above in the style that is on now, every card changes it at once.
  styles(state, busy, trouble) {
    const { w, h, s, safe, wide, g } = this, pad = 16 * s, comic = this.style === 'comic', plain = this.style === 'toy', keys = Object.keys(STYLES), gap = 10 * s, ch = 66 * s;
    const cw = wide ? Math.min(w * 0.4, 380 * s) : w - safe.left - safe.right - pad * 2, x = wide ? w - safe.right - pad - cw : safe.left + pad, total = 42 * s + keys.length * (ch + gap) + 62 * s, y0 = wide ? Math.max(safe.top + 8 * s, (h - total) / 2) : h - safe.bottom - pad * 0.8 - total;
    if (!wide) {
      this.rect(-6 * s, y0 - 18 * s, w + 12 * s, h - y0 + 80 * s, 30 * s, plain ? 'rgba(255,255,255,0.28)' : this.skin.line);
      this.rect(-6 * s, y0 - 14 * s, w + 12 * s, h - y0 + 80 * s, 28 * s, this.fade(this.skin.sheet || ['#43368a', '#2c2359', '#231b47'], y0, h));
    } else this.rect(x - 14 * s, y0 - 12 * s, cw + 28 * s, total + 24 * s, 24 * s, this.fade(this.skin.sheet || ['#43368a', '#2c2359', '#231b47'], y0, y0 + total), plain ? 'rgba(255,255,255,0.28)' : this.skin.line, 2 * s);
    this.text(busy ? `Загружаем: ${busy}` : trouble || 'Стиль игры', x + 2 * s, y0 + 14 * s, (trouble ? 14 : 24) * s, { max: cw, color: comic ? PAPER : '#fff' });
    keys.forEach((k, i) => {
      const y = y0 + 42 * s + i * (ch + gap), on = k === state.style;
      this.button('look.' + k, x, y, cw, ch, STYLES[k].name, { icon: 'look.' + k, sub: STYLES[k].text, size: 19 * s, fill: on ? '#6b52c8' : '#3b3166', foot: '#231b42', selected: on });
    });
    this.button('done', x, y0 + total - 58 * s, cw, 56 * s, 'Готово', { size: 24 * s, fill: SUN, foot: SUN2, color: '#4a2500', round: 20 });
    this.text('ARENA', safe.left + pad, safe.top + pad * 0.8 + 20 * s, (plain ? 34 : 36) * s, { outline: (plain ? 6 : 5) * s, color: plain ? SUN : this.fade(this.skin.title, safe.top + 14 * s, safe.top + 46 * s) });
  }

  // Small sign of a style: a round spot in its colours.
  spot(style, x, y, size) {
    const [a, b, c] = { toy: ['#7ed957', '#ffcf33', '#6b52c8'], legends: ['#24385c', '#d99a34', '#7fd8ff'], comic: ['#ffd21e', '#ff3328', '#35c8ff'] }[style] || ['#444', '#888', '#ccc'], r = size / 2, g = this.g;
    this.circle(x, y, r, this.fade([a, a], y - r, y + r), '#0d0a14', 2 * this.s);
    g.save(); g.beginPath(); g.arc(x, y, r - 1.5 * this.s, 0, 6.2832); g.clip();
    g.fillStyle = b; g.beginPath(); g.moveTo(x - r, y + r); g.lineTo(x + r, y - r * 0.5); g.lineTo(x + r, y + r); g.fill();
    g.fillStyle = c; g.beginPath(); g.arc(x - r * 0.25, y - r * 0.25, r * 0.34, 0, 6.2832); g.fill();
    g.restore();
  }

  // --- fight -----------------------------------------------------------------------------------------------------------
  fight(sim, world, controls, order, dt) {
    const { w, h, s, safe, g } = this, me = sim.fighter(0), at = {};
    if (world.hurtFlash > 0 || (me.alive && me.health / me.maxHealth < 0.3)) {
      const a = Math.max(world.hurtFlash * 0.4, me.alive && me.health / me.maxHealth < 0.3 ? 0.16 + Math.sin(this.time * 6) * 0.06 : 0);
      const f = g.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.42, w / 2, h / 2, Math.hypot(w, h) * 0.55);
      f.addColorStop(0, 'rgba(255,40,40,0)');
      f.addColorStop(1, `rgba(255,30,40,${a})`);
      g.fillStyle = f;
      g.fillRect(0, 0, w, h);
    }
    for (let i = world.heroes.length - 1; i >= 0; i--) {
      const hero = world.heroes[i];
      if (!hero.seen) continue;
      const f = sim.fighter(i);
      world.project(hero.x, hero.height + 0.15, hero.y, at);
      this.sign(at.x, at.y, f, i, me, sim, hero);
    }
    for (const t of world.texts) {
      t.age += dt;
      const k = t.age / 0.8;
      world.project(t.x, 1.5 + k * 1.1, t.y, at);
      const pop = t.age < 0.1 ? 0.6 + t.age * 7 : 1.3 - Math.min(0.3, (t.age - 0.1) * 2);
      this.text(t.value, at.x, at.y, 21 * s * t.size * pop, { color: t.color, align: 'center', outline: 5 * s * t.size, alpha: clamp((1 - k) * 2.5, 0, 1) });
    }
    world.texts = world.texts.filter((t) => t.age < 0.8);

    if (sim.mode === MODE.acorns) this.scoreAcorns(sim, me); else this.scoreBeast(sim, me);
    this.button('pause', safe.left + 12 * s, safe.top + 10 * s, 44 * s, 42 * s, 'II', { size: 17 * s, fill: 'rgba(59,49,102,0.85)', foot: 'rgba(27,21,48,0.85)' });

    this.feed = this.feed.filter((f) => (f.age += dt) < 4.5);
    this.feed.forEach((f, i) => {
      const y = safe.top + (this.wide ? 26 : 92) * s + i * 27 * s, x = w - safe.right - 12 * s, a = clamp((4.5 - f.age) * 2, 0, 1);
      g.font = `800 ${14 * s}px ${FONT}`;
      const b = g.measureText(f.b).width, aw = g.measureText(f.a).width, total = b + aw + 48 * s;
      g.globalAlpha = a;
      this.rect(x - total, y - 12 * s, total, 24 * s, 12 * s, 'rgba(27,21,48,0.62)');
      this.text(f.b, x - 12 * s, y, 14 * s, { align: 'right', color: f.cb, alpha: a });
      this.text('›', x - b - 24 * s, y, 18 * s, { align: 'center', alpha: a });
      this.text(f.a, x - b - 36 * s, y, 14 * s, { align: 'right', color: f.ca, alpha: a });
    });

    if (!me.alive && !sim.ended && sim.mode === MODE.acorns) {
      const left = Math.max(0, (me.respawnAt - sim.tick) * TICK);
      g.fillStyle = 'rgba(20,14,40,0.38)';
      g.fillRect(0, 0, w, h);
      this.text('Возвращаемся через', w / 2, h * 0.4, 20 * s, { align: 'center', outline: 5 * s });
      this.text(String(Math.ceil(left)), w / 2, h * 0.4 + 50 * s, 60 * s, { align: 'center', outline: 9 * s, color: SUN });
    }
    if (this.banner) {
      this.banner.age += dt;
      const a = this.banner.age, k = a < 0.2 ? smooth(a / 0.2) : a > this.banner.time - 0.3 ? clamp((this.banner.time - a) / 0.3, 0, 1) : 1;
      if (a > this.banner.time) this.banner = null;
      else {
        this.text(this.banner.title, w / 2, h * 0.27, 38 * s * (0.7 + 0.3 * k), { align: 'center', outline: 8 * s, color: this.banner.color || '#fff', alpha: k, max: w * 0.86 });
        if (this.banner.sub) this.text(this.banner.sub, w / 2, h * 0.27 + 36 * s, 17 * s, { align: 'center', outline: 5 * s, alpha: k, max: w * 0.86 });
      }
    }
    if (me.alive && !sim.ended) { this.sticks(sim, controls, me); if (this.hints && sim.tick < 420) this.hint(controls); }
  }

  sign(x, y, f, i, me, sim, hero) {
    const { s, g } = this, own = i === 0, ally = f.team === me.team, w = (own ? 66 : 54) * s, h = (own ? 12 : 10) * s, k = clamp(f.health / f.maxHealth, 0, 1), color = own ? OWN : ally ? ALLY : ENEMY;
    hero.bar = hero.bar === undefined ? k : k > hero.bar ? k : lerp(hero.bar, k, 0.12);
    const top = y - (own ? 12 : 6) * s;
    this.text(own ? 'Вы' : this.hero(hero.id).name, x, top - 9 * s, (own ? 13 : 11) * s, { align: 'center', outline: 3 * s, color: own ? '#eaffef' : ally ? '#dcefff' : '#ffe0dc' });
    this.rect(x - w / 2 - 2 * s, top - 2 * s, w + 4 * s, h + 4 * s, 6 * s, INK);
    this.rect(x - w / 2, top, w, h, 4.5 * s, '#4b3b57');
    if (hero.bar > k) this.rect(x - w / 2, top, w * hero.bar, h, 4.5 * s, '#fff2c4');
    if (k > 0.01) { this.rect(x - w / 2, top, w * k, h, 4.5 * s, color); this.rect(x - w / 2 + 2 * s, top + 1.5 * s, Math.max(0, w * k - 4 * s), h * 0.32, 2 * s, 'rgba(255,255,255,0.4)'); }
    this.text(String(Math.ceil(f.health)), x, top + h / 2, (own ? 10.5 : 9) * s, { align: 'center', outline: 2.6 * s });
    if (own) {
      const def = sim.content.fighters[f.def], n = sim.content.rules.maxCharges, gap = 3 * s, cw = (w - gap * (n - 1)) / n;
      for (let c = 0; c < n; c++) {
        const fill = c < f.charges ? 1 : c === f.charges ? clamp((f.progress + sim.alpha) / def.recharge, 0, 1) : 0, cx = x - w / 2 + c * (cw + gap), cy = top + h + 4 * s;
        this.rect(cx - 1.2 * s, cy - 1.2 * s, cw + 2.4 * s, 7.4 * s, 3.5 * s, INK);
        this.rect(cx, cy, cw, 5 * s, 2.5 * s, '#5b4a3a');
        if (fill > 0.05) this.rect(cx, cy, cw * fill, 5 * s, 2.5 * s, fill >= 1 ? '#ffb02e' : '#c98a3a');
      }
    }
    const count = sim.mode === MODE.beast ? f.berries : f.acorns;
    if (count > 0) {
      const bx = x + w / 2 + 13 * s, by = top + h / 2;
      this.circle(bx, by, 12 * s, INK);
      if (sim.mode === MODE.beast) this.circle(bx, by, 9.5 * s, '#ff3f86'); else this.icon('icon.acorn', bx, by, 21 * s);
      this.text(String(count), bx + (sim.mode === MODE.beast ? 0 : 7 * s), by + (sim.mode === MODE.beast ? 0 : 6 * s), 13 * s, { align: 'center', outline: 3.5 * s });
    }
    if (f.ult >= sim.content.fighters[f.def].ultCharge && !own) this.icon('icon.ult', x - w / 2 - 11 * s, top + h / 2, 17 * s);
  }

  scoreAcorns(sim, me) {
    const plain = this.style === 'toy', { w, s, safe, g } = this, target = sim.content.acorns.target, a = sim.now[me.team === 0 ? 6 : 7], b = sim.now[me.team === 0 ? 7 : 6];
    const left = Math.max(0, (sim.content.acorns.duration - sim.tick) * TICK), cy = safe.top + 31 * s, half = 32 * s, bw = Math.min(118 * s, w / 2 - half - 66 * s);
    const side = (dir, value, color) => {
      const x = dir < 0 ? w / 2 - half - bw : w / 2 + half;
      this.rect(x - 2 * s, cy - 15 * s, bw + 4 * s, 30 * s, 15 * s, 'rgba(27,21,48,0.78)');
      const k = clamp(value / target, 0, 1), fw = (bw - 4 * s) * k;
      if (k > 0) { g.save(); this.rect(x, cy - 13 * s, bw, 26 * s, 13 * s, null); g.clip(); g.fillStyle = color; g.fillRect(dir < 0 ? x + bw - fw - 4 * s : x, cy - 13 * s, fw + 4 * s, 26 * s); g.restore(); }
      const ix = dir < 0 ? x + 17 * s : x + bw - 17 * s;
      this.icon('icon.acorn', ix, cy, 25 * s);
      this.text(`${value}`, dir < 0 ? x + bw - 14 * s : x + 14 * s, cy, 20 * s, { align: dir < 0 ? 'right' : 'left', outline: 4.5 * s });
    };
    side(-1, a, ALLY);
    side(1, b, ENEMY);
    this.rect(w / 2 - half, cy - 18 * s, half * 2, 36 * s, 12 * s, INK, plain ? null : this.skin.line === '#0d0a14' ? '#ffffff' : this.skin.line, 1.4 * s);
    this.text(`${Math.floor(left / 60)}:${String(Math.floor(left % 60)).padStart(2, '0')}`, w / 2, cy, 17 * s, { align: 'center' });
    const holder = sim.now[2];
    if (holder >= 0 && !sim.ended) {
      const t = Math.max(0, Math.ceil((sim.now[3] - sim.tick) * TICK)), ours = holder === me.team, beat = 1 + 0.12 * Math.max(0, Math.sin(this.time * 6.28));
      this.text(ours ? this.words.hold : this.words.lost, w / 2, cy + 40 * s, 17 * s, { align: 'center', outline: 5 * s, color: ours ? '#a9ddff' : '#ffc0b8' });
      this.text(String(t), w / 2, cy + 74 * s, 40 * s * beat, { align: 'center', outline: 8 * s, color: ours ? ALLY : ENEMY });
    }
  }

  scoreBeast(sim, me) {
    const { w, s, safe } = this, cy = safe.top + 30 * s, left = Math.max(0, Math.ceil((sim.now[13] - sim.tick) * TICK));
    this.rect(w / 2 - 92 * s, cy - 18 * s, 184 * s, 36 * s, 18 * s, 'rgba(27,21,48,0.8)');
    this.icon('icon.paw', w / 2 - 70 * s, cy, 26 * s);
    this.text(String(sim.now[8]), w / 2 - 50 * s, cy, 21 * s);
    this.text(`туман ${left} с`, w / 2 + 78 * s, cy, 15 * s, { align: 'right', color: '#d9b8ff' });
    const a = sim.now, out = me.alive && (me.x < a[9] || me.x > a[11] || me.y < a[10] || me.y > a[12]);
    if (out && !sim.ended) this.text('Вы в тумане, бегите к центру!', w / 2, cy + 42 * s, 18 * s, { align: 'center', outline: 5 * s, color: '#e3b8ff' });
    if (me.berries > 0) this.text(`сила +${me.berries * sim.content.beast.damagePercent}%`, w / 2, cy + (out ? 66 : 38) * s, 14 * s, { align: 'center', outline: 4 * s, color: '#ff9cc4' });
  }

  sticks(sim, c, me) {
    const { s, g } = this, def = sim.content.fighters[me.def], rest = 0.42;
    const base = (x, y, r, color, alpha) => { g.globalAlpha = alpha; this.circle(x, y, r, 'rgba(255,255,255,0.13)', color, 3 * s); g.globalAlpha = 1; };
    const knob = (x, y, r, color, alpha = 1) => { g.globalAlpha = alpha; this.circle(x, y + 3 * s, r, 'rgba(20,14,40,0.5)'); this.circle(x, y, r, color, 'rgba(20,14,40,0.75)', 2.5 * s); this.circle(x, y - r * 0.32, r * 0.62, 'rgba(255,255,255,0.22)'); g.globalAlpha = 1; };
    const m = c.move, r = c.stickRadius;
    if (m) { const v = c.vector(m); base(m.ox, m.oy, r, '#fff', 0.8); knob(m.ox + v.x * v.length * r * 0.8, m.oy - v.y * v.length * r * 0.8, r * 0.46, '#5b8cff'); }
    else { base(c.homeMove.x, c.homeMove.y, r, '#fff', rest); knob(c.homeMove.x, c.homeMove.y, r * 0.46, '#5b8cff', 0.6); }

    const a = c.attack, empty = me.charges < 1;
    if (a) { const v = c.vector(a); base(a.ox, a.oy, r, '#ff8a7a', 0.9); knob(a.ox + v.x * v.length * r * 0.8, a.oy - v.y * v.length * r * 0.8, r * 0.5, '#ff5a4a'); }
    else { base(c.homeAttack.x, c.homeAttack.y, c.homeAttack.r + 6 * s, '#ff8a7a', 0.6); knob(c.homeAttack.x, c.homeAttack.y, c.homeAttack.r * 0.74, empty ? '#8a6a70' : '#ff5a4a', 0.88); this.cross(c.homeAttack.x, c.homeAttack.y, 15 * s); }

    const u = c.homeUlt, k = clamp(me.ult / def.ultCharge, 0, 1), ready = k >= 1;
    if (ready) { const p = 0.5 + 0.5 * Math.sin(this.time * 5); g.globalAlpha = 0.35 + p * 0.3; this.circle(u.x, u.y, u.r + (7 + p * 5) * s, GOLD); g.globalAlpha = 1; }
    this.circle(u.x, u.y, u.r + 4 * s, INK);
    g.beginPath(); g.arc(u.x, u.y, u.r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * k); g.strokeStyle = GOLD; g.lineWidth = 6 * s; g.stroke();
    this.circle(u.x, u.y, u.r - 5 * s, ready ? '#ffbe1a' : '#4b3f78');
    this.icon('icon.ult', u.x, u.y, u.r * 1.05, ready ? 1 : 0.5);
    if (c.ult?.far) { const v = c.vector(c.ult); knob(u.x + v.x * v.length * r * 0.8, u.y - v.y * v.length * r * 0.8, u.r * 0.6, '#ffbe1a', 0.9); }

    const t = c.homeTrick, wait = Math.max(0, (me.trickAt - sim.tick) * TICK), can = me.tricks > 0 && wait <= 0;
    this.circle(t.x, t.y, t.r + 3 * s, INK);
    this.circle(t.x, t.y, t.r, can ? '#2fb37a' : '#4b4660');
    this.icon('icon.trick', t.x, t.y, t.r * 1.15, can ? 1 : 0.4);
    if (wait > 0 && me.tricks > 0) this.text(String(Math.ceil(wait)), t.x, t.y, 20 * s, { align: 'center', outline: 5 * s });
    this.circle(t.x + t.r * 0.78, t.y - t.r * 0.72, 10 * s, INK);
    this.text(String(me.tricks), t.x + t.r * 0.78, t.y - t.r * 0.72, 13 * s, { align: 'center' });
  }

  // First matches only: what the two thumbs do.
  hint(c) {
    const { s } = this, o = { align: 'center', outline: 4 * s, color: '#fffaf0' };
    this.text('Бег', c.homeMove.x, c.homeMove.y - c.stickRadius - 14 * s, 15 * s, o);
    this.text('Коснитесь: выстрел', c.homeAttack.x - 14 * s, c.homeAttack.y + c.homeAttack.r + 16 * s, 12.5 * s, { ...o, max: 170 * s });
    this.text('Потяните: прицел', c.homeAttack.x - 14 * s, c.homeAttack.y + c.homeAttack.r + 31 * s, 12.5 * s, { ...o, max: 170 * s });
  }

  cross(x, y, r) {
    const g = this.g;
    g.strokeStyle = '#fff';
    g.lineWidth = 3.2 * this.s;
    g.lineCap = 'round';
    g.beginPath();
    g.arc(x, y, r * 0.66, 0, Math.PI * 2);
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { g.moveTo(x + dx * r * 0.42, y + dy * r * 0.42); g.lineTo(x + dx * r, y + dy * r); }
    g.stroke();
  }

  kill(source, target, sim) {
    const me = sim.fighter(0).team, side = (i) => (i === 0 ? '#9dffbf' : sim.fighter(i).team === me ? '#a9ddff' : '#ffb3aa');
    const name = (i) => (i < 0 ? 'Туман' : i === 0 ? 'Вы' : HEROES[sim.content.fighters[sim.fighter(i).def].id].name);
    this.feed.push({ a: name(source), b: name(target), ca: source < 0 ? '#d9b8ff' : side(source), cb: side(target), age: 0 });
    if (this.feed.length > 4) this.feed.shift();
  }

  // --- pause and results -----------------------------------------------------------------------------------------------
  pause(state) {
    const { w, h, s, g } = this, pw = Math.min(330 * s, w - 40), ph = 292 * s, x = (w - pw) / 2, y = (h - ph) / 2;
    g.fillStyle = 'rgba(20,14,40,0.62)';
    g.fillRect(0, 0, w, h);
    this.buttons.length = 0;
    this.rect(x, y, pw, ph, 24 * s, '#33295c', '#6b5bb0', 3 * s);
    this.text('Пауза', w / 2, y + 36 * s, 28 * s, { align: 'center', outline: 5 * s });
    const bx = x + 22 * s, bw = pw - 44 * s;
    this.button('resume', bx, y + 66 * s, bw, 58 * s, 'Продолжить', { size: 21 * s, fill: SUN, foot: SUN2, color: '#4a2500' });
    this.button('sound', bx, y + 134 * s, bw, 48 * s, state.sound ? 'Звук: включён' : 'Звук: выключен', { size: 17 * s });
    this.button('leave', bx, y + 192 * s, bw, 48 * s, 'Выйти в меню', { size: 17 * s, fill: '#8a3f5c', foot: '#5a2540' });
    this.text('Левая половина: бег. Справа: коснитесь, чтобы выстрелить,', w / 2, y + 256 * s, 12 * s, { align: 'center', color: PAPER, weight: 700, max: pw - 20 * s });
    this.text('потяните, чтобы прицелиться.', w / 2, y + 272 * s, 12 * s, { align: 'center', color: PAPER, weight: 700, max: pw - 20 * s });
  }

  results(sim, age) {
    const { w, h, s, g, safe } = this, me = sim.fighter(0), beast = sim.mode === MODE.beast, k = smooth(clamp(age / 0.45, 0, 1));
    const won = beast ? me.place === 1 : sim.winner === me.team, draw = !beast && sim.winner < 0;
    g.fillStyle = `rgba(20,14,40,${0.66 * k})`;
    g.fillRect(0, 0, w, h);
    this.buttons.length = 0;
    const title = draw ? 'Ничья' : beast ? `${me.place || 1}-е место` : won ? 'Победа!' : 'Поражение';
    const list = Array.from({ length: sim.count }, (_, i) => ({ i, ...sim.fighter(i) }));
    if (beast) list.sort((a, b) => (a.place || 0) - (b.place || 0) || b.kills - a.kills || b.damage - a.damage); else list.sort((a, b) => (a.team === me.team ? 0 : 1) - (b.team === me.team ? 0 : 1) || b.kills - a.kills || b.damage - a.damage);
    const rows = beast ? list.slice(0, h < 430 * s ? 5 : 10) : list, rh = (h < 430 * s ? 27 : 36) * s, pw = Math.min(w - 24 * s, 460 * s);
    const total = 74 * s + 24 * s + rows.length * rh + 82 * s, y0 = Math.max(safe.top + 6 * s, (h - total) / 2), x = (w - pw) / 2;
    if (won) for (let i = 0; i < 12; i++) { const a = this.time * 0.35 + (i / 12) * 6.283; g.save(); g.translate(w / 2, y0 + 36 * s); g.rotate(a); g.fillStyle = 'rgba(255,217,74,0.13)'; g.beginPath(); g.moveTo(0, 0); g.lineTo(-34 * s, -330 * s); g.lineTo(34 * s, -330 * s); g.fill(); g.restore(); }
    this.text(title, w / 2, y0 + 34 * s, 46 * s * (0.6 + 0.4 * k), { align: 'center', outline: 9 * s, color: won ? SUN : draw ? '#fff' : '#ff9a8c' });
    const y = y0 + 74 * s, cols = beast ? [['Победы', 'kills'], ['Урон', 'damage']] : [['Победы', 'kills'], ['Выбыл', 'deaths'], ['Урон', 'damage'], [this.words.column, 'collected']], cw = Math.min(66 * s, (pw - 130 * s) / cols.length);
    cols.forEach(([n], c) => this.text(n, x + pw - (cols.length - c - 0.5) * cw - 6 * s, y + 8 * s, 12 * s, { align: 'center', color: '#fffaf0', weight: 700 }));
    rows.forEach((f, r) => {
      const ry = y + 20 * s + r * rh, own = f.i === 0, ally = f.team === me.team, id = sim.content.fighters[f.def].id;
      this.rect(x, ry, pw, rh - 4 * s, 11 * s, own ? '#2f7d58' : beast ? '#3b3166' : ally ? '#2b5688' : '#83384c');
      if (this.faces[id]) { g.save(); this.rect(x + 5 * s, ry + 1 * s, rh - 6 * s, rh - 6 * s, 8 * s, 'rgba(255,255,255,0.18)'); g.clip(); g.drawImage(this.faces[id], x + 5 * s, ry + 1 * s, rh - 6 * s, rh - 6 * s); g.restore(); }
      let tx = x + rh + 6 * s;
      if (beast) { this.text(f.place ? String(f.place) : '·', tx + 6 * s, ry + (rh - 4 * s) / 2, 15 * s, { align: 'center', color: SUN }); tx += 22 * s; }
      this.text(own ? 'Вы' : HEROES[id].name, tx, ry + (rh - 4 * s) / 2, 16 * s);
      if (!beast && sim.mvp === f.i) this.icon('icon.leafmedal', tx + 66 * s, ry + (rh - 4 * s) / 2, 24 * s);
      cols.forEach(([, key], c) => this.text(String(Math.round(f[key])), x + pw - (cols.length - c - 0.5) * cw - 6 * s, ry + (rh - 4 * s) / 2, 15 * s, { align: 'center' }));
    });
    const by = y + 20 * s + rows.length * rh + 10 * s, gap = 10 * s, bw = (pw - gap) / 2;
    if (age > 0.5) {
      this.button('menu', x, by, bw, 56 * s, 'Меню', { size: 19 * s });
      this.button('again', x + bw + gap, by, bw, 56 * s, 'Ещё раз', { size: 21 * s, fill: SUN, foot: SUN2, color: '#4a2500' });
    }
  }
}
