// Ties the parts together: menu -> match -> results. The page (main.js) gives it a canvas, a clock and touches.
import * as THREE from 'three';
import { World } from './world.js';
import { UI } from './ui.js';
import { Controls } from './input.js';
import { MODE } from './sim.js';
import { Hero } from './heroes.js';
import { STYLES } from './styles.js';

export class Game {
  constructor({ renderer, uiCanvas, sim, assets, sound, store = {}, style = 'toy' }) {
    Object.assign(this, { renderer, sim, assets, sound, store });
    this.world = new World(renderer, assets, style);
    this.ui = new UI(uiCanvas, assets);
    this.controls = new Controls();
    this.order = sim.content.fighters.map((f) => f.id);
    this.state = { screen: 'menu', fighter: 0, mode: MODE.acorns, bots: 1, sound: true, wins: 0, games: 0, ...store.load?.(), style };
    this.state.screen = 'menu';
    this.slow = 0;
    this.ui.setStyle(style);
  }

  resize(w, h, ratio, uiRatio = ratio) {
    this.renderer.setPixelRatio(ratio);
    this.renderer.setSize(w, h, false);
    this.ui.resize(w, h, uiRatio);
    this.world.resize(w, h);
    this.controls.layout(w, h, this.ui.safe);
    Object.assign(this, { w, h, ratio, uiRatio });
  }

  save() { const { fighter, mode, bots, sound, wins, games, style } = this.state; this.store.save?.({ fighter, mode, bots, sound, wins, games, style }); }

  // Another look: loads its pack the first time (needPack comes from the page), then rebuilds the menu and the small portraits.
  async setStyle(style) {
    if (!STYLES[style] || this.busy) return;
    this.busy = STYLES[style].name;
    try { await this.needPack?.(STYLES[style].pack, (k) => { this.busy = `${STYLES[style].name}, ${Math.round(k * 100)}%`; }); } catch (e) { this.busy = null; this.trouble = 'Не получилось загрузить стиль. Проверьте связь и попробуйте ещё раз.'; console.error(e); return; }
    this.busy = null;
    this.trouble = null;
    this.state.style = style;
    this.world.setStyle(style);
    this.ui.setStyle(style);
    this.makeFaces(160, this.toCanvas);
    this.resize(this.w, this.h, this.ratio, this.uiRatio);
    if (this.state.screen === 'menu' || this.state.screen === 'styles') { const s = this.state.screen; this.openMenu(); this.state.screen = s; }
    this.save();
  }

  openMenu() {
    if (this.state.screen !== 'menu') this.world.clear();
    this.state.screen = 'menu';
    this.controls.reset();
    this.world.showcase(this.order[this.state.fighter]);
  }

  startMatch(options = {}) {
    const { content } = this.sim, maps = content.maps.map((m, i) => i).filter((i) => content.maps[i].modes.includes(this.state.mode));
    const games = this.state.games;
    this.world.leaveShowcase();
    this.sim.start({ map: maps[(games + 1) % maps.length], mode: this.state.mode, fighter: this.state.fighter, difficulty: this.state.bots, seed: (Math.random() * 2 ** 31) | 0, ...options });
    this.world.begin(this.sim);
    this.world.feed = (a, b) => this.ui.kill(a, b, this.sim);
    this.ui.feed = [];
    this.controls.reset();
    this.ui.buttons.length = 0;
    this.ui.hints = this.state.games < 2;
    this.state.screen = 'fight';
    this.state.games++;
    this.endAge = 0;
    this.ui.banner = { title: this.state.mode === MODE.acorns ? this.ui.words.goal : this.ui.words.beast, sub: this.state.mode === MODE.acorns ? this.ui.words.gather(content.acorns.target) : 'Ломайте сундуки и берегитесь тумана', time: 2.6, age: 0, color: '#ffcf33' };
    this.sound?.play('start');
    this.save();
  }

  // --- touches ---------------------------------------------------------------------------------------------------------
  down(id, x, y) {
    this.sound?.unlock();
    if (this.ui.press(x, y)) { this.uiTouch = id; return; }
    if (this.state.screen === 'fight') this.controls.down(id, x, y);
    else if (this.state.screen === 'menu' || this.state.screen === 'styles') this.spin = { id, x, turn: this.turn || 0 };
  }

  drag(id, x, y) {
    if (this.state.screen === 'fight') this.controls.drag(id, x, y);
    if (this.spin?.id === id) this.turn = this.spin.turn + (x - this.spin.x) * 0.012;
  }

  up(id, x, y, cancelled = false) {
    if (this.spin?.id === id) this.spin = null;
    if (this.uiTouch === id) {
      this.uiTouch = null;
      const hit = this.ui.release(x, y);
      if (hit && !cancelled) this.act(hit);
      return;
    }
    if (this.state.screen === 'fight') this.controls.up(id, cancelled);
  }

  act(id) {
    const s = this.state;
    if (id !== 'play') this.sound?.play('button');
    if (this.busy && id !== 'sound') return;
    if (id === 'style') s.screen = 'styles';
    else if (id === 'done') s.screen = 'menu';
    else if (id.startsWith('look.')) this.setStyle(id.slice(5));
    else if (id.startsWith('hero')) { s.fighter = +id.slice(4); this.turn = 0; this.world.showcase(this.order[s.fighter]); this.sound?.hero(this.order[s.fighter], 'vo_effort', 0.8); }
    else if (id.startsWith('mode')) s.mode = +id.slice(4);
    else if (id.startsWith('bots')) s.bots = +id.slice(4);
    else if (id === 'sound') { s.sound = !s.sound; if (this.sound) { this.sound.on = s.sound; this.sound.apply(); } }
    else if (id === 'play' || id === 'again') this.startMatch();
    else if (id === 'pause') { s.screen = 'pause'; this.controls.reset(); }
    else if (id === 'resume') s.screen = 'fight';
    else if (id === 'leave' || id === 'menu') this.openMenu();
    this.save();
  }

  key(code, down) {
    if (down) this.controls.keys.add(code); else this.controls.keys.delete(code);
    if (!down || this.state.screen !== 'fight') return;
    if (code === 'KeyQ' || code === 'KeyF') this.controls.pending.push({ buttons: 4, ax: 0, ay: 0 });
    if (code === 'Space') this.controls.pending.push({ buttons: 1 | 8, ax: 0, ay: 0 });
    if (code === 'KeyE') this.controls.pending.push({ buttons: 2 | 8, ax: 0, ay: 0 });
    if (code === 'Escape') this.act('pause');
  }

  // --- frame -----------------------------------------------------------------------------------------------------------
  frame(dt) {
    const { state: s, ui, world, sim } = this;
    dt = Math.min(dt, 0.1);
    ui.begin(dt);
    if (s.screen === 'menu' || s.screen === 'styles') {
      world.renderShowcase(dt, { turn: this.turn, shiftX: 0, shiftY: ui.wide ? 0 : 0.225 });
      if (s.screen === 'styles') ui.styles(s, this.busy, this.trouble); else ui.menu(s, this.order, sim.content);
    } else {
      if (s.screen === 'fight') sim.advance(sim.ended ? 0 : dt, () => this.controls.consume(), () => world.react(sim.events, this.sound));
      world.render(s.screen === 'pause' ? 0 : dt, s.screen === 'fight' && !sim.ended ? this.controls.aim(null) : null);
      ui.fight(sim, world, this.controls, this.order, s.screen === 'pause' ? 0 : dt);
      if (s.screen === 'pause') ui.pause(s);
      const me = sim.fighter(0), out = sim.mode === MODE.beast && !me.alive;
      if (sim.ended || out) {
        if (this.endAge === 0) {
          const won = sim.mode === MODE.beast ? me.place === 1 : sim.winner === me.team;
          this.sound?.play(won ? 'win' : 'lose');
          if (won) { s.wins++; this.save(); }
        }
        this.endAge += dt;
        if (this.endAge > 1.5) ui.results(sim, this.endAge - 1.5);
      }
    }
    this.sound?.updateMusic(s.screen !== 'menu' && s.screen !== 'styles');
  }

  // Small pictures of the fighters for buttons and tables, taken from the real models.
  makeFaces(size, toCanvas) {
    this.toCanvas = toCanvas;
    const target = new THREE.WebGLRenderTarget(size, size), scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(24, 1, 0.1, 20), pixels = new Uint8Array(size * size * 4);
    scene.add(new THREE.HemisphereLight(0xffffff, 0xb79a80, 1.9));
    const sun = new THREE.DirectionalLight(0xfff0d8, 2.4);
    sun.position.set(-2, 3, 4);
    scene.add(sun);
    const shadows = this.renderer.shadowMap.enabled;
    this.renderer.shadowMap.enabled = false;
    for (const id of this.order) {
      const h = new Hero(this.assets, id, this.world.style);
      h.yaw = 0.35;
      h.update(0.0001, { heading: 0.35 });
      scene.add(h.group);
      const people = h.rig.delta, y = (people ? 1.62 : 1.55) * h.scale;
      camera.position.set(0, y + (people ? 0.05 : 0.25), (people ? 2.0 : 4.1) * h.scale * (id === 'kora' && !people ? 1.25 : 1));
      camera.lookAt(0, y, 0);
      this.renderer.setRenderTarget(target);
      this.renderer.setClearColor(0x000000, 0);
      this.renderer.clear();
      this.renderer.render(scene, camera);
      this.renderer.readRenderTargetPixels(target, 0, 0, size, size, pixels);
      this.ui.faces[id] = toCanvas(pixels, size);
      scene.remove(h.group);
      h.dispose();
    }
    this.renderer.setRenderTarget(null);
    this.renderer.shadowMap.enabled = shadows;
    target.dispose();
  }
}
