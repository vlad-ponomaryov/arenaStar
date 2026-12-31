// Reads assets.bin (Web/tools/pack_assets.py): models, textures, icons, font, sounds.
import * as THREE from 'three';

export class Assets {
  // decode(bytes) -> something that can be a texture and be drawn on a 2D canvas (ImageBitmap in the browser).
  constructor(buffer, decode) {
    this.index = {};
    this.decode = decode;
    this.images = {};
    this.textures = {};
    this.meshes = {};
    this.extend(buffer);
  }

  // One more pack of the same format; its names must be new.
  extend(buffer) {
    const n = new DataView(buffer).getUint32(0, true), index = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 4, n)));
    for (const e of Object.values(index)) { e.buffer = buffer; e.o += 4 + n; }
    Object.assign(this.index, index);
  }

  bytes(name) {
    const e = this.index[name];
    if (!e) throw new Error('No asset ' + name);
    return new Uint8Array(e.buffer, e.o, e.n);
  }

  names(prefix) { return Object.keys(this.index).filter((k) => k.startsWith(prefix)); }

  async loadImages(progress) {
    const names = Object.keys(this.index).filter((k) => /^(tex|icon)\.|\.tex$/.test(k) && !this.images[k]);
    let done = 0;
    await Promise.all(names.map(async (k) => {
      this.images[k] = await this.decode(this.bytes(k));
      progress?.(++done / names.length);
    }));
  }

  texture(name, repeat = false) {
    if (this.textures[name]) return this.textures[name];
    const t = new THREE.Texture(this.images[name]);
    t.flipY = false; // glTF convention; ImageBitmap textures cannot be flipped anyway
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = repeat ? 8 : 4;
    if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.needsUpdate = true;
    return (this.textures[name] = t);
  }

  mesh(name) {
    if (this.meshes[name]) return this.meshes[name];
    const e = this.index[name], base = e.o;
    const part = (k, Type) => new Type(e.buffer, base + e.parts[k][0], e.parts[k][1] / Type.BYTES_PER_ELEMENT);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(part('p', Float32Array), 3));
    g.setAttribute('normal', new THREE.BufferAttribute(part('n', Int8Array), 4, true));
    // Square root of the linear colour, see pack_assets.py; alpha = 1 where the colour replaces the texture.
    const c = part('c', Uint8Array), rgb = new Float32Array((c.length / 4) * 3);
    for (let i = 0, k = 0; i < c.length; i += 4) for (let j = 0; j < 3; j++) rgb[k++] = (c[i + j] / 255) ** 2;
    g.setAttribute('color', new THREE.BufferAttribute(rgb, 3));
    if (e.parts.u) g.setAttribute('uv', new THREE.BufferAttribute(part('u', Float32Array), 2));
    if (e.parts.j) {
      g.setAttribute('skinIndex', new THREE.BufferAttribute(part('j', Uint8Array), 4));
      g.setAttribute('skinWeight', new THREE.BufferAttribute(part('w', Uint8Array), 4, true));
    }
    g.setIndex(new THREE.BufferAttribute(part('i', Uint16Array), 1));
    g.computeBoundingSphere();
    return (this.meshes[name] = { geometry: g, bones: e.bones, looks: e.looks, texture: this.index[name + '.tex'] ? this.texture(name + '.tex') : null });
  }
}
