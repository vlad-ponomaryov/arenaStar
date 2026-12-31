#!/usr/bin/env python3
"""Packs the models, textures, icons, font and sounds into Web/site/assets.bin for the browser version.

Everything comes from this repository (licences: Docs/AssetLicenses.md); nothing is downloaded.
Needs: python3 with numpy and Pillow, ffmpeg (sounds -> mp3). Run from anywhere: python3 Web/tools/pack_assets.py
Format: u32 length of the JSON index, the index, then the data (every entry starts on a 4-byte boundary).
"""
import io, json, pathlib, struct, subprocess, sys
import numpy as np
from PIL import Image

import kaykit

ROOT = pathlib.Path(__file__).resolve().parents[2]
ART3D = ROOT / 'Art/Source/3D'
TEX = ROOT / 'Assets/_Project/Art/Textures'
UI = ROOT / 'Assets/_Project/Art/UI/Sprites'
AUDIO = ROOT / 'Assets/_Project/Audio/Fighters'
OUT = ROOT / 'Web/site/assets.bin'

# Fighter id in the simulation -> sound folder. Models: kaykit.py.
SOUNDS = {'pix': 'Theo', 'bruno': 'Kovach', 'chomp': 'Gala', 'kora': 'Elixa', 'nova': 'Lark', 'vex': 'Zip'}
TYPES = {5120: 'i1', 5121: 'u1', 5122: '<i2', 5123: '<u2', 5125: '<u4', 5126: '<f4'}
SIZES = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}

index, blobs, position = {}, [], 0


def add(name, data, **meta):
    global position
    data = bytes(data)
    index[name] = dict(o=position, n=len(data), **meta)
    pad = -len(data) % 4
    blobs.append(data + b'\0' * pad)
    position += len(data) + pad


def image(img, quality=86, alpha=False):
    b = io.BytesIO()
    img.save(b, 'WEBP', quality=quality, method=6)
    return b.getvalue()


def add_parts(name, parts, **meta):
    data, at = b'', {}
    for k, v in parts.items():
        at[k] = [len(data), len(v)]
        data += v + b'\0' * (-len(v) % 4)
    add(name, data, parts=at, **meta)


class Glb:
    def __init__(self, path):
        raw = path.read_bytes()
        n = struct.unpack_from('<I', raw, 12)[0]
        self.j = json.loads(raw[20:20 + n])
        self.bin = raw[28 + n:]

    def accessor(self, i):
        a = self.j['accessors'][i]
        v = self.j['bufferViews'][a['bufferView']]
        t = np.dtype(TYPES[a['componentType']])
        c = SIZES[a['type']]
        start = v.get('byteOffset', 0) + a.get('byteOffset', 0)
        stride = v.get('byteStride', t.itemsize * c)
        rows = np.ndarray((a['count'], c), t, self.bin, start, (stride, t.itemsize)).copy()
        return rows

    def normalized(self, i):
        rows = self.accessor(i)
        return rows / np.iinfo(rows.dtype).max if rows.dtype.kind == 'u' else rows

    def texture(self):
        if not self.j.get('images'):
            return None
        v = self.j['bufferViews'][self.j['images'][0]['bufferView']]
        start = v.get('byteOffset', 0)
        return Image.open(io.BytesIO(self.bin[start:start + v['byteLength']]))


def pack_mesh(name, path, texture_size=0):
    g = Glb(path)
    prim = g.j['meshes'][0]['primitives'][0]
    at = prim['attributes']
    pos = g.accessor(at['POSITION']).astype(np.float32)
    normal = g.accessor(at['NORMAL'])
    n = len(pos)
    textured = texture_size > 0 and g.texture() is not None
    colors = np.ones((n, 4))
    key = 'COLOR_1' if 'COLOR_1' in at else 'COLOR_0'
    flat = g.normalized(at[key]) if key in at else np.ones((n, 4))
    if flat.shape[1] == 3:
        flat = np.c_[flat, np.ones(n)]
    uv = g.accessor(at['TEXCOORD_0']).astype(np.float32) if 'TEXCOORD_0' in at else np.zeros((n, 2), np.float32)
    plain = np.ones(n, bool) if not textured else uv[:, 0] < -0.001
    colors[plain] = flat[plain]
    # Vertex colour is linear; store it with a square root so that dark tones keep their steps (the shader squares it).
    parts = {
        'p': pos.tobytes(),
        'n': np.c_[np.clip(np.round(normal * 127), -127, 127), np.zeros(n)].astype(np.int8).tobytes(),
        'c': np.c_[np.round(np.sqrt(np.clip(colors[:, :3], 0, 1)) * 255), np.where(plain, 255, 0)].astype(np.uint8).tobytes(),
        'i': g.accessor(prim['indices']).astype(np.uint16).tobytes(),
    }
    if textured:
        parts['u'] = np.clip(uv, 0, 1).astype(np.float32).tobytes()
    meta = dict(verts=n)
    if 'JOINTS_0' in at:
        parts['j'] = g.accessor(at['JOINTS_0']).astype(np.uint8).tobytes()
        parts['w'] = np.round(g.normalized(at['WEIGHTS_0']) * 255).astype(np.uint8).tobytes()
        nodes, parent = g.j['nodes'], {}
        for i, node in enumerate(nodes):
            for c in node.get('children', []):
                parent[c] = i
        joints = g.j['skins'][0]['joints']
        meta['bones'] = [dict(name=nodes[i]['name'], parent=joints.index(parent[i]) if parent.get(i) in joints else -1,
                              t=nodes[i].get('translation', [0, 0, 0]), r=nodes[i].get('rotation', [0, 0, 0, 1])) for i in joints]
    for node in g.j['nodes']:
        if node.get('name') == 'Muzzle':
            meta['muzzle'] = node['translation']
    add_parts(name, parts, **meta)
    if textured:
        t = g.texture().convert('RGB').resize((texture_size, texture_size), Image.LANCZOS)
        add(name + '.tex', image(t, 88))


def main():
    for hero, sounds in SOUNDS.items():
        verts, parts, bones = kaykit.hero(hero)
        add_parts('hero.' + hero, parts, verts=verts, bones=bones)
        folder = AUDIO / sounds
        for wav in sorted(folder.glob('*.wav')):
            key = wav.stem.split('_', 1)[1].replace('shot', 'attack')
            mp3 = subprocess.run(['ffmpeg', '-v', 'error', '-i', wav, '-ac', '1', '-ar', '44100', '-b:a', '80k', '-map_metadata', '-1',
                                  '-f', 'mp3', '-'], check=True, capture_output=True).stdout
            add('sound.%s.%s' % (hero, key), mp3)
    data, meta = kaykit.clips()
    add('clips', data, clips=meta)
    for name in kaykit.ENV:
        verts, parts = kaykit.scenery(name)
        add_parts('kit.' + name, parts, verts=verts)
    for name in ('acorn', 'acorn_gold', 'stump_hollow'):
        pack_mesh('env.' + name, ART3D / 'env/export' / (name + '.glb'))
    for png in sorted(UI.glob('Icon*.png')):
        add('icon.' + png.stem[4:].lower(), image(Image.open(png).convert('RGBA'), 92))
    for ttf in sorted((ROOT / 'Assets/_Project/Art/Fonts').rglob('*.ttf')):
        add('font.' + ttf.stem.split('-')[-1].lower(), ttf.read_bytes())
    head = json.dumps(index, separators=(',', ':')).encode()
    head += b' ' * (-len(head) % 4)
    OUT.write_bytes(struct.pack('<I', len(head)) + head + b''.join(blobs))
    (OUT.parent / 'content.bin').write_bytes((ROOT / 'Assets/_Project/Data/Net/ArenaContent.bytes').read_bytes())
    print('PACK: OK, %d entries, %.2f MB' % (len(index), OUT.stat().st_size / 1e6))


if __name__ == '__main__':
    sys.exit(main())
