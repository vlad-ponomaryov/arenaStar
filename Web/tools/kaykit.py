"""KayKit packs (CC0, Kay Lousberg, www.kaylousberg.com; Art/Source/3D/KayKit) -> compact meshes for the browser version.

Every KayKit texture is a small palette of gradients, so a colour per vertex gives the same picture: no textures to load, one
material for everything, and a fighter can be put together from parts of several characters in colours of our own.
"""
import colorsys, io, json, os, pathlib, re, struct
import numpy as np
from PIL import Image

KIT = pathlib.Path(__file__).resolve().parents[2] / 'Art/Source/3D/KayKit'
TYPES = {5120: 'i1', 5121: 'u1', 5122: '<i2', 5123: '<u2', 5125: '<u4', 5126: '<f4'}
SIZES = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}
BONES = ['root', 'hips', 'spine', 'chest', 'head'] + [b + s for s in ('.l', '.r') for b in ('upperarm', 'lowerarm', 'wrist', 'hand', 'handslot', 'upperleg', 'lowerleg', 'foot', 'toes')]

# Recolouring: hue from..to (degrees) -> new hue, saturation and brightness multipliers. Greys are 'grey'.
# (from, to, least saturation, most saturation): skin and leather share a hue, skin is paler.
GREEN, LEATHER, SKIN, PURPLE, WINE, BLUE = (130, 185), (5, 24, 0.47, 1), (10, 40, 0.17, 0.47), (225, 255), (318, 360), (192, 222)
HEROES = {
    # A knight with a water staff.
    'pix': [('Adventurers/Knight', 'Knight_(Helmet|ArmLeft|ArmRight|Head|LegLeft|LegRight)', [('grey', 215, 1.6, 1.32), (WINE, 24, 1.05, 1.1)]),
            ('Adventurers/Knight', 'Knight_Body', [('grey', 26, 7.5, 1.55), (WINE, 200, 1.0, 1.2), (BLUE, 26, 5.0, 1.6)]),
            ('Adventurers/Knight', 'Knight_Cape', [(WINE, 24, 1.1, 1.12)]),
            ('Adventurers/Mage', '2H_Staff', [((100, 160), 190, 1.25, 1.35), ('grey', 38, 6.0, 1.45)])],
    # A giant in a bear hood with a two-handed axe.
    'bruno': [('Adventurers/Barbarian', 'Barbarian_(Hat|Cape|ArmLeft|ArmRight|Body|Head|LegLeft|LegRight)', [(BLUE, 36, 1.75, 1.5)]),
              ('Adventurers/Barbarian', '2H_Axe', [(BLUE, 36, 1.8, 1.6)])],
    # Star of the show: pink hair, pink bear hood, a firecracker in the hand.
    'chomp': [('Adventurers/Rogue', 'Rogue_(ArmLeft|ArmRight|Body|LegLeft|LegRight)', [(GREEN, 330, 0.62, 1.5), (LEATHER, 285, 0.75, 1.15)]),
              ('Adventurers/Rogue', 'Rogue_Head', [(LEATHER, 325, 0.95, 1.4)]),
              ('Adventurers/Barbarian', 'Barbarian_Hat', [((0, 40), 334, 1.75, 2.05)]),
              ('Adventurers/Rogue', 'Rogue_Cape', [(GREEN, 46, 0.8, 1.6)]),
              ('Adventurers/Rogue', 'Throwable', [((0, 40), 48, 3.2, 2.2)])],
    # Witch's apprentice: hat, robe, spell book, flask.
    'kora': [('Adventurers/Mage', 'Mage_(Hat|Cape|ArmLeft|ArmRight|Body|LegLeft|LegRight)', [(PURPLE, 268, 1.45, 1.35)]),
             ('Adventurers/Rogue', 'Rogue_Head', [(LEATHER, 292, 0.8, 0.62), (SKIN, 20, 1.25, 0.74)]),
             ('Adventurers/Mage', 'Spellbook_open', [(WINE, 170, 1.0, 1.1)])],
    # Scout with a big crossbow.
    'nova': [('Adventurers/Rogue', 'Rogue_(ArmLeft|ArmRight|Body|LegLeft|LegRight|Cape)', [(GREEN, 174, 0.95, 1.35)]),
             ('Adventurers/Rogue', 'Rogue_Head', [(LEATHER, 14, 1.25, 1.15)]),
             ('Adventurers/Rogue', '2H_Crossbow', [('grey', 44, 5.5, 1.3)])],
    # The assassin: a hooded skeleton with two daggers.
    'vex': [('Skeletons/Skeleton_Rogue', 'Skeleton_Rogue_.*', [((300, 360), 350, 1.15, 1.35)]),
            ('Adventurers/Rogue', 'Knife', []), ('Adventurers/Rogue', 'Knife_Offhand', [])],
}
CLIPS = ['Idle', 'Unarmed_Idle', '2H_Melee_Idle', '2H_Ranged_Aiming', 'Running_A', 'Running_B', 'Running_Strafe_Left', 'Running_Strafe_Right', 'Walking_Backwards',
         'Spellcast_Shoot', 'Spellcast_Raise', '2H_Melee_Attack_Slice', '2H_Melee_Attack_Spin', 'Throw', '2H_Ranged_Shoot', 'Dualwield_Melee_Attack_Slice', '1H_Ranged_Shoot',
         'Block', 'Dodge_Forward', 'Dodge_Backward', 'Hit_A', 'Hit_B', 'Death_A', 'Cheer', 'Use_Item', 'Interact', 'Jump_Land']

# Scenery: name in the game -> file, recolouring.
TREE = [((8, 50), 142, 0.80, 0.80)]
FROST = [((8, 50), 172, 0.55, 0.72)]
ENV = {
    'block': ('Dungeon/floor_foundation_allsides', [('all', 34, 0.55, 1.55)]),
    'crate': ('Dungeon/box_small', []), 'barrel': ('Dungeon/barrel_small', []), 'chest': ('Dungeon/chest_gold', [('grey', 44, 7.0, 1.35)]), 'column': ('Dungeon/column', []),
    'banner_blue': ('Dungeon/banner_patternA_blue', []), 'banner_red': ('Dungeon/banner_patternA_red', []), 'crates': ('Dungeon/crates_stacked', []), 'boxes': ('Dungeon/box_stacked', []),
    'coins': ('Dungeon/coin_stack_medium', []), 'flask': ('Dungeon/bottle_A_green', [((130, 190), 38, 1.2, 1.4)]),
    'pine_a': ('Halloween/tree_pine_orange_large', TREE), 'pine_b': ('Halloween/tree_pine_orange_medium', TREE), 'pine_c': ('Halloween/tree_pine_yellow_medium', [((8, 50), 118, 0.85, 0.78)]),
    'frost_a': ('Halloween/tree_pine_orange_large', FROST), 'frost_b': ('Halloween/tree_pine_orange_medium', FROST), 'frost_c': ('Halloween/tree_pine_yellow_medium', FROST),
    'fall_a': ('Halloween/tree_pine_orange_large', []), 'fall_b': ('Halloween/tree_pine_yellow_large', []), 'fall_c': ('Halloween/tree_pine_orange_medium', []), 'fall_d': ('Halloween/tree_pine_yellow_medium', []),
}
for n in ('floor_tile_small', 'floor_tile_small_broken_A', 'floor_tile_small_broken_B', 'floor_tile_small_weeds_A', 'floor_tile_small_weeds_B', 'floor_tile_small_decorated'):
    ENV[n.replace('floor_tile_small', 'top').lower()] = ('Dungeon/' + n, [])
for n in ('rock_single_A', 'rock_single_B', 'rock_single_C', 'rock_single_D', 'rock_single_E', 'hill_single_A', 'hill_single_B', 'hills_A', 'hills_B', 'mountain_A_grass', 'mountain_B',
          'building_home_A_blue', 'building_home_A_red', 'building_home_A_yellow', 'building_home_B_blue', 'building_home_B_red', 'building_home_B_green', 'building_tower_A_blue',
          'building_tower_A_red', 'building_windmill_blue', 'building_market_red', 'building_well_blue', 'building_castle_blue', 'building_blacksmith_yellow', 'fence_stone_straight',
          'fence_wood_straight', 'waterlily_A', 'waterlily_B', 'waterplant_A', 'waterplant_B', 'waterplant_C', 'tent', 'wheelbarrow', 'target', 'cloud_big'):
    ENV[n.replace('building_', '').replace('_single', '').lower()] = ('MedievalHexagon/' + n, [])
for n in ('tree_dead_large', 'tree_dead_medium', 'pumpkin_orange', 'pumpkin_orange_small', 'pumpkin_yellow', 'pumpkin_yellow_small', 'pumpkin_orange_jackolantern', 'pumpkin_yellow_jackolantern',
          'fence', 'fence_pillar', 'fence_broken', 'grave_A', 'grave_B', 'gravestone', 'lantern_standing', 'post_lantern', 'crypt', 'bench', 'bench_decorated', 'shrine_candles', 'skull_candle', 'ribcage'):
    ENV[n.lower()] = ('Halloween/' + n, [])


class Kit:
    cache = {}

    def __new__(cls, name):
        if name not in cls.cache:
            cls.cache[name] = super().__new__(cls)
            cls.cache[name].load(name)
        return cls.cache[name]

    def load(self, name):
        path = next(p for p in (KIT / (name + '.glb'), KIT / (name + '.gltf')) if p.exists())
        if path.suffix == '.glb':
            raw = path.read_bytes()
            n = struct.unpack_from('<I', raw, 12)[0]
            self.j, self.b = json.loads(raw[20:20 + n]), [raw[28 + n:]]
        else:
            self.j = json.loads(path.read_text())
            self.b = [(path.parent / b['uri']).read_bytes() for b in self.j['buffers']]
        image = self.j['images'][0]
        if 'uri' in image:
            data = (path.parent / image['uri']).read_bytes()
        else:
            v = self.j['bufferViews'][image['bufferView']]
            data = self.b[0][v.get('byteOffset', 0):v.get('byteOffset', 0) + v['byteLength']]
        self.pixels = np.asarray(Image.open(io.BytesIO(data)).convert('RGB')).astype(float) / 255
        self.nodes = self.j['nodes']
        self.parent = {c: i for i, x in enumerate(self.nodes) for c in x.get('children', [])}
        self.world = {}
        for r in self.j['scenes'][self.j.get('scene', 0)]['nodes']:
            self.walk(r, np.eye(4))

    def walk(self, i, m):
        self.world[i] = m @ matrix(self.nodes[i])
        for c in self.nodes[i].get('children', []):
            self.walk(c, self.world[i])

    def read(self, i):
        a = self.j['accessors'][i]
        v = self.j['bufferViews'][a['bufferView']]
        t, c = np.dtype(TYPES[a['componentType']]), SIZES[a['type']]
        return np.ndarray((a['count'], c), t, self.b[v.get('buffer', 0)], v.get('byteOffset', 0) + a.get('byteOffset', 0), (v.get('byteStride', t.itemsize * c), t.itemsize)).copy()

    def part(self, i, rules, skin=False):
        """One node: positions, normals (model space), linear colours, joints, weights, indices."""
        node, out = self.nodes[i], []
        skinned = 'skin' in node
        m = np.eye(4) if skinned else self.world[i]
        for q in self.j['meshes'][node['mesh']]['primitives']:
            at = q['attributes']
            p, n = self.read(at['POSITION']), self.read(at['NORMAL'])
            uv = self.read(at['TEXCOORD_0'])
            h, w = self.pixels.shape[:2]
            rgb = self.pixels[np.clip((uv[:, 1] % 1.0001 * h).astype(int), 0, h - 1), np.clip((uv[:, 0] % 1.0001 * w).astype(int), 0, w - 1)]
            rgb = np.array([recolour(c, rules) for c in map(tuple, rgb)]).reshape(-1, 3)
            linear = np.where(rgb <= 0.04045, rgb / 12.92, ((rgb + 0.055) / 1.055) ** 2.4)
            p = p @ m[:3, :3].T + m[:3, 3]
            n = n @ np.linalg.inv(m[:3, :3])
            n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9)
            joints, weights = np.zeros((len(p), 4), int), np.tile([1.0, 0, 0, 0], (len(p), 1))
            if skin and skinned:
                names = [self.nodes[k]['name'] for k in self.j['skins'][node['skin']]['joints']]
                joints = np.array([[BONES.index(names[k]) if w > 0 else 0 for k, w in zip(a, b)] for a, b in zip(self.read(at['JOINTS_0']), self.unit(at['WEIGHTS_0']))])
                weights = self.unit(at['WEIGHTS_0'])
            elif skin:
                joints[:, 0] = BONES.index(self.nodes[self.parent[i]]['name'])
            out.append((p, n, linear, joints, weights, self.read(q['indices']).ravel().astype(int)))
        return join(out)

    def unit(self, i):
        a = self.read(i)
        return a / np.iinfo(a.dtype).max if a.dtype.kind == 'u' else a

    def find(self, pattern):
        return [i for i, x in enumerate(self.nodes) if 'mesh' in x and re.fullmatch(pattern, x['name'])]


def matrix(n):
    if 'matrix' in n:
        return np.array(n['matrix'], float).reshape(4, 4).T
    x, y, z, w = n.get('rotation', [0, 0, 0, 1])
    m = np.eye(4)
    m[:3, :3] = np.array([[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)], [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)],
                          [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]]) * n.get('scale', [1, 1, 1])
    m[:3, 3] = n.get('translation', [0, 0, 0])
    return m


def join(parts):
    base, index = 0, []
    for p in parts:
        index.append(p[5] + base)
        base += len(p[0])
    return tuple(np.concatenate([p[k] for p in parts]) for k in range(5)) + (np.concatenate(index),)


def recolour(rgb, rules):
    h, s, v = colorsys.rgb_to_hsv(*rgb)
    for where, hue, ks, kv in rules:
        grey = s <= 0.16
        if where == 'all' or (where == 'grey' and grey) or (not isinstance(where, str) and not grey and where[0] <= h * 360 <= where[1] and (len(where) < 3 or where[2] <= s <= where[3])):
            s = min(1, max(s, 0.03) * ks)
            v *= kv
            if v > 1:  # brighter than bright: towards white
                s, v = s / v ** 1.2, 1
            return colorsys.hsv_to_rgb(hue / 360, s, v)
    return rgb


def encode(part, skin=False):
    p, n, c, j, w, i = part
    # The same corner twice (hard edges keep their own normals): one vertex.
    key = np.round(np.c_[p * 4096, n * 64, c * 255, j, w * 255]).astype(int)
    _, first, back = np.unique(key, axis=0, return_index=True, return_inverse=True)
    p, n, c, j, w, i = p[first], n[first], c[first], j[first], w[first], back.ravel()[i]
    out = {'p': p.astype('<f4').tobytes(), 'n': np.c_[np.clip(np.round(n * 127), -127, 127), np.zeros(len(p))].astype(np.int8).tobytes(),
           'c': np.c_[np.round(np.sqrt(np.clip(c, 0, 1)) * 255), np.full(len(p), 255)].astype(np.uint8).tobytes(), 'i': i.astype('<u2').tobytes()}
    if skin:
        q = np.round(w * 255).astype(int)
        q[np.arange(len(q)), q.argmax(1)] += 255 - q.sum(1)
        out['j'], out['w'] = j.astype(np.uint8).tobytes(), q.astype(np.uint8).tobytes()
    return len(p), out


def hero(name):
    parts = []
    for source, pattern, rules in HEROES[name]:
        kit = Kit(source)
        found = kit.find(pattern)
        assert found, (source, pattern)
        parts += [kit.part(i, rules, True) for i in found]
    kit = Kit('Adventurers/Knight')
    ids = {x['name']: i for i, x in enumerate(kit.nodes)}
    bones = [dict(name=b, parent=BONES.index(kit.nodes[kit.parent[ids[b]]]['name']) if b != 'root' else -1, t=[round(float(v), 5) for v in kit.nodes[ids[b]].get('translation', [0, 0, 0])],
                  r=[round(float(v), 6) for v in kit.nodes[ids[b]].get('rotation', [0, 0, 0, 1])]) for b in BONES]
    return encode(join(parts), True) + (bones,)


def scenery(name):
    source, rules = ENV[name]
    kit = Kit(source)
    return encode(join([kit.part(i, rules) for i in kit.find('.*')]))


def clips(fps=30):
    """Every clip as frames of all bones: turn (4 x int16) and place (3 x int16, 1/8192)."""
    kit = Kit('Adventurers/Knight')
    ids = {i: BONES.index(x['name']) for i, x in enumerate(kit.nodes) if x['name'] in BONES}
    rest = [kit.nodes[i] for i in sorted(ids, key=ids.get)]
    data, meta, at = [], {}, 0
    for a in kit.j['animations']:
        if a['name'] not in CLIPS:
            continue
        length = max(float(kit.read(s['input']).max()) for s in a['samplers'])
        frames = int(round(length * fps)) + 1
        q = np.tile(np.array([r.get('rotation', [0, 0, 0, 1]) for r in rest], float), (frames, 1, 1))
        t = np.tile(np.array([r.get('translation', [0, 0, 0]) for r in rest], float), (frames, 1, 1))
        for c in a['channels']:
            b, path = ids.get(c['target']['node']), c['target']['path']
            if b is None or path not in ('rotation', 'translation'):
                continue
            s = a['samplers'][c['sampler']]
            times, values = kit.read(s['input']).ravel(), kit.read(s['output']).astype(float)
            if path == 'rotation':
                for k in range(1, len(values)):
                    if values[k] @ values[k - 1] < 0:
                        values[k] *= -1
            now = np.arange(frames) / fps
            v = np.stack([np.interp(now, times, values[:, k]) for k in range(values.shape[1])], 1)
            if path == 'rotation':
                q[:, b] = v / np.linalg.norm(v, axis=1, keepdims=True)
            else:
                t[:, b] = v
        block = np.concatenate([np.round(q * 32767), np.round(t * 8192)], 2).astype('<i2').tobytes()
        meta[a['name']] = [at // 2, frames]
        at += len(block)
        data.append(block)
    assert set(meta) == set(CLIPS), set(CLIPS) - set(meta)
    return b''.join(data), meta
