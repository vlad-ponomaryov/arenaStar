// The page: loads the game code (WebAssembly) and the assets, then hands clock, screen and touches to the game.
import * as THREE from 'three';
import { Assets } from './assets.js';
import { Sim } from './sim.js';
import { Game } from './game.js';
import { Sound } from './audio.js';
import { STYLES } from './styles.js';

const $ = (id) => document.getElementById(id);
const bar = $('bar'), note = $('note');
const share = { code: 0, assets: 0, pictures: 0 };
const progress = (part, value) => {
  share[part] = value;
  bar.style.width = `${Math.round((share.code * 0.5 + share.assets * 0.35 + share.pictures * 0.15) * 100)}%`;
};
const fail = (error) => {
  console.error(error);
  document.body.classList.add('failed');
  note.textContent = 'Игра не запустилась. Обновите страницу или откройте её в Chrome. Подробность: ' + (error?.message || error);
};

async function loadBytes(url, onProgress, expected) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(url + ': ' + r.status);
  if (!r.body) return new Uint8Array(await r.arrayBuffer());
  const reader = r.body.getReader(), parts = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    parts.push(value);
    size += value.length;
    onProgress(Math.min(1, size / expected));
  }
  const all = new Uint8Array(size);
  let at = 0;
  for (const p of parts) { all.set(p, at); at += p.length; }
  onProgress(1);
  return all;
}

async function loadSim() {
  const { dotnet } = await import('../wasm/dotnet.js');
  const runtime = await dotnet.withModuleConfig({ onDownloadResourceProgress: (n, all) => progress('code', all ? n / all : 0) }).create();
  const config = runtime.getConfig();
  const api = (await runtime.getAssemblyExports(config.mainAssemblyName)).Arena.Web.Program;
  await runtime.runMain(config.mainAssemblyName, []);
  const pack = await loadBytes('content.bin', () => {}, 1);
  progress('code', 1);
  return new Sim(runtime, api, pack);
}

const store = {
  load() { try { return JSON.parse(localStorage.getItem('arena.web')) || {}; } catch { return {}; } },
  save(v) { try { localStorage.setItem('arena.web', JSON.stringify(v)); } catch { /* private window */ } },
};

async function start() {
  const canvas = $('view'), uiCanvas = $('ui');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  // The first visit opens in the grown-up style with the choice on the screen; later the one the player picked.
  const saved = store.load().style;
  let style = STYLES[saved] ? saved : 'legends';
  const extra = STYLES[style].pack, part = [0, 0];
  const got = (i, k) => { part[i] = k; progress('assets', extra ? part[0] * 0.4 + part[1] * 0.6 : part[0]); };
  const [sim, pack, more] = await Promise.all([loadSim(), loadBytes('assets.bin', (k) => got(0, k), 3.7e6), extra ? loadBytes(extra, (k) => got(1, k), 5.8e6).catch(() => null) : null]);
  if (extra && !more) style = 'toy'; // the second pack did not come: the look that needs only the first one
  const assets = new Assets(pack.buffer, (bytes) => createImageBitmap(new Blob([bytes], { type: 'image/webp' }), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }).catch(() => createImageBitmap(new Blob([bytes], { type: 'image/webp' }))));
  if (more) assets.extend(more.buffer);
  await assets.loadImages((k) => progress('pictures', k));
  for (const [name, weight] of [['font.bold', '700'], ['font.extrabold', '800']]) {
    try { const f = new FontFace('Nunito', assets.bytes(name).slice().buffer, { weight }); await f.load(); document.fonts.add(f); } catch { /* the system font will do */ }
  }
  const letters = async () => {
    for (const [name, family, weight] of [['font.philosopher', 'Philosopher', '700'], ['font.russo', 'Russo One', '400']]) if (assets.index[name]) try { const f = new FontFace(family, assets.bytes(name).slice().buffer, { weight }); await f.load(); document.fonts.add(f); } catch { /* the system font will do */ }
  };
  if (more) await letters();
  const sound = new Sound(assets), game = new Game({ renderer, uiCanvas, sim, assets, sound, store, style }), packs = new Set(more ? [extra] : []);
  game.needPack = async (file, onProgress = () => {}) => {
    if (!file || packs.has(file)) return;
    const bytes = await loadBytes(file, onProgress, 5.8e6);
    assets.extend(bytes.buffer);
    await assets.loadImages();
    await letters();
    packs.add(file);
  };
  sound.on = game.state.sound;
  let quality = 1, slow = 0, fast = 0;
  const probe = $('safe');
  const resize = () => {
    const w = innerWidth, h = innerHeight, p = getComputedStyle(probe), px = (v) => parseFloat(v) || 0, dpr = devicePixelRatio || 1;
    game.ui.safe = { top: px(p.paddingTop), right: px(p.paddingRight), bottom: px(p.paddingBottom), left: px(p.paddingLeft) };
    game.resize(w, h, Math.min(dpr, 2) * quality, Math.min(dpr, 2.5));
  };
  resize();
  addEventListener('resize', resize);
  game.makeFaces(160, (pixels, size) => {
    const c = document.createElement('canvas');
    c.width = c.height = size;
    const g = c.getContext('2d'), image = g.createImageData(size, size);
    for (let y = 0; y < size; y++) image.data.set(pixels.subarray((size - 1 - y) * size * 4, (size - y) * size * 4), y * size * 4);
    toScreen(image.data);
    g.putImageData(image, 0, 0);
    return c;
  });
  resize();

  const at = (e) => [e.clientX, e.clientY];
  uiCanvas.addEventListener('pointerdown', (e) => { e.preventDefault(); try { uiCanvas.setPointerCapture(e.pointerId); } catch { /* fine */ } mouseAim(e); if (e.pointerType === 'mouse' && game.state.screen === 'fight' && !game.ui.find(e.clientX, e.clientY)) { sound.unlock(); shoot(e); } else game.down(e.pointerId, ...at(e)); });
  uiCanvas.addEventListener('pointermove', (e) => { for (const c of e.getCoalescedEvents?.().slice(-1) ?? [e]) { mouseAim(e); game.drag(e.pointerId, c.clientX || e.clientX, c.clientY || e.clientY); } });
  uiCanvas.addEventListener('pointerup', (e) => game.up(e.pointerId, ...at(e)));
  uiCanvas.addEventListener('pointercancel', (e) => game.up(e.pointerId, ...at(e), true));
  for (const n of ['touchstart', 'touchmove', 'contextmenu', 'gesturestart', 'dblclick']) addEventListener(n, (e) => e.preventDefault(), { passive: false });
  addEventListener('keydown', (e) => { if (!e.repeat) game.key(e.code, true); });
  addEventListener('keyup', (e) => game.key(e.code, false));
  addEventListener('blur', () => game.controls.keys.clear());
  document.addEventListener('visibilitychange', () => { if (document.hidden) { if (game.state.screen === 'fight' && !sim.ended) game.act('pause'); sound.ctx?.suspend(); } else sound.ctx?.resume(); });

  // Mouse: aim at the pointer, left button shoots, right button is the ult.
  const mouse = {}, mouseAim = (e) => { if (e.pointerType === 'mouse') { mouse.x = e.clientX; mouse.y = e.clientY; } };
  function shoot(e) {
    const me = sim.fighter(0), p = game.world.ground(e.clientX, e.clientY, {}), def = sim.content.fighters[me.def], ult = e.button === 2;
    const a = ult ? def.ult : def.attack, dx = p.x - me.x, dy = p.y - me.y, d = Math.hypot(dx, dy) || 1, k = Math.min(1, d / (a.range || 1));
    game.controls.pending.push({ buttons: ult ? 2 : 1, ax: (dx / d) * Math.max(k, 0.31), ay: (dy / d) * Math.max(k, 0.31) });
  }

  game.openMenu();
  if (!STYLES[saved]) game.act('style');
  let last = performance.now();
  const loop = (now) => {
    requestAnimationFrame(loop);
    const dt = (now - last) / 1000;
    last = now;
    game.frame(dt);
    // Too slow for this phone: fewer pixels first, then simpler shadows.
    if (dt > 0.026 && dt < 0.2) { slow++; fast = 0; } else if (++fast > 90) slow = 0;
    if (slow > 70 && quality > 0.5) { quality -= quality > 0.75 ? 0.25 : 0.2; slow = 0; if (quality < 0.8) { game.world.sun.shadow.mapSize.set(1024, 1024); game.world.sun.shadow.map?.dispose(); game.world.sun.shadow.map = null; game.world.fx.quality = 0.6; } resize(); }
  };
  requestAnimationFrame(loop);
  document.body.classList.add('ready');
  setTimeout(() => $('load').remove(), 500);
  globalThis.arena = game;
}

// Linear light from the render target -> sRGB for the canvas.
export function toScreen(data) {
  for (let i = 0; i < data.length; i += 4)
    for (let k = 0; k < 3; k++) { const v = data[i + k] / 255; data[i + k] = 255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055); }
}

start().catch(fail);
