"""Quaternius packs (CC0, www.quaternius.com) -> fighters and scenery of the grown-up styles ("Legends", "Comic").

Sources (folders under SOURCE, see get_quaternius.py): Universal Base Characters, Modular Character Outfits - Fantasy, Universal Animation
Library 1 and 2, Fantasy Props MegaKit, Medieval Village MegaKit, Stylized Nature MegaKit; crossbow and staff from KayKit Adventurers.
Every fighter becomes one mesh with one picture: clothes, skin, hair, eyes and weapon side by side, shade and shine painted in.
"""
import colorsys, functools, io, json, math, os, pathlib, re, subprocess, tempfile
import numpy as np
from PIL import Image

import kaykit

SOURCE = pathlib.Path(__file__).resolve().parents[2] / 'Art/Source/3D/Quaternius'
BONES = ['root', 'pelvis', 'spine_01', 'spine_02', 'spine_03', 'neck_01', 'Head'] + [b + s for s in ('_l', '_r') for b in ('clavicle', 'upperarm', 'lowerarm', 'hand', 'thigh', 'calf', 'foot', 'ball')] + ['cape_1', 'cape_2', 'cape_3']
CAPE = {'cape_1': 'spine_03', 'cape_2': 'cape_1', 'cape_3': 'cape_2'}
# Picture of a fighter (pixels): name -> x, y, size.
SHEET = (1536, 768)
TILES = {'cloth': (0, 0, 768), 'skin': (768, 0, 512), 'hair': (1280, 0, 256), 'eyes': (1280, 256, 128), 'white': (1408, 256, 128), 'metal': (1280, 384, 128), 'props': (768, 512, 256), 'furniture': (1024, 512, 256), 'cape': (1280, 512, 256)}

GREEN, PANTS, LEATHER = (60, 165, 0.12, 1, 0.2, 1), (100, 175, 0.12, 1, 0, 0.2), (0, 50, 0.2, 1, 0, 1)
PALE, TAN, DARK = (20, 80, 0, 0.42, 0.45, 1), (20, 50, 0.4, 1, 0.24, 1), (0, 60, 0.0, 1, 0, 0.24)

# base = whose head and proportions; cloth = outfit (file, parts left out); rules = colours (hue from, to, saturation from, to, brightness from, to) -> hue, saturation x, brightness x, brightness +
HEROES = {
    'pix': dict(base='Male', outfit='Male_Ranger', drop='Hood', hair=['Hair_SimpleParted', 'Eyebrows_Regular'], tint=(1.0, 0.74, 0.36), skin=(1.12, 1.04, 0.98), wide=1.06,
                rules=[(GREEN, 212, 1.35, 1.35, 0.06), (PANTS, 220, 0.9, 2.6, 0.12), (LEATHER, 30, 1.15, 1.35, 0.04)], cape=((0.10, 0.28, 0.75), (0.02, 0.07, 0.28), (0.95, 0.68, 0.22)), weapon='staff'),
    'bruno': dict(base='Male', outfit='Male_Peasant', drop='', hair=['Hair_Beard', 'Hair_Buzzed', 'Eyebrows_Regular'], tint=(0.42, 0.2, 0.09), skin=(1.05, 0.93, 0.86), wide=1.24, extra=[('Male_Ranger', 'Pauldron|Bracer')],
                  rules=[(PALE, 8, 1.6, 0.62, 0), (TAN, 26, 1.1, 1.5, 0.05), (DARK, 18, 1.0, 2.2, 0.05), (GREEN, 26, 1.0, 1.4, 0.05)], cape=((0.34, 0.20, 0.11), (0.12, 0.06, 0.03), (0.62, 0.46, 0.30)), weapon='hammer'),
    'chomp': dict(base='Female', outfit='Female_Peasant', drop='', hair=['Hair_Buns', 'Eyebrows_Female'], tint=(1.0, 0.26, 0.42), skin=(1.18, 1.1, 1.06), wide=1.05,
                  rules=[(PALE, 40, 0.7, 1.12, 0.05), (TAN, 338, 1.25, 1.5, 0.08), (DARK, 330, 1.0, 2.6, 0.06)], cape=((0.86, 0.12, 0.34), (0.32, 0.02, 0.14), (1.0, 0.78, 0.3)), weapon='bomb'),
    'kora': dict(base='Female', outfit='Female_Peasant', drop='', hair=['Hair_Long', 'Eyebrows_Female'], tint=(0.92, 0.9, 1.0), skin=(1.12, 1.04, 1.08), wide=1.05, extra=[('Female_Ranger', 'Hood')],
                 rules=[(PALE, 268, 1.8, 0.75, 0.0), (TAN, 36, 0.95, 1.2, 0.02), (DARK, 272, 1.0, 2.7, 0.07), (GREEN, 274, 1.2, 1.15, 0.03), (LEATHER, 36, 1.0, 1.1, 0.02)], cape=((0.42, 0.20, 0.82), (0.10, 0.03, 0.30), (0.95, 0.74, 0.3)), weapon='potion'),
    'nova': dict(base='Female', outfit='Female_Ranger', drop='Hood', hair=['Hair_Long', 'Eyebrows_Female'], tint=(0.86, 0.27, 0.10), skin=(1.16, 1.06, 1.0), wide=1.05,
                 rules=[(GREEN, 172, 1.2, 1.25, 0.05), (PANTS, 186, 0.9, 2.4, 0.1), (LEATHER, 26, 1.0, 1.35, 0.05)], cape=((0.05, 0.50, 0.46), (0.01, 0.16, 0.18), (0.95, 0.76, 0.34)), weapon='crossbow'),
    'vex': dict(base='Male', outfit='Male_Ranger', drop='', hair=[], tint=(0.1, 0.1, 0.1), skin=(0.16, 0.12, 0.16), wide=1.05, eyes=(1.0, 0.35, 0.2),
                rules=[(GREEN, 352, 1.5, 1.05, 0.02), (PANTS, 250, 0.35, 2.2, 0.05), (LEATHER, 250, 0.35, 0.72, 0.02)], cape=((0.70, 0.05, 0.10), (0.16, 0.01, 0.04), (0.16, 0.13, 0.2)), weapon='daggers'),
}
CLIPS = {1: ['Idle_Loop', 'Idle_Torch_Loop', 'Sword_Idle', 'Pistol_Idle_Loop', 'Jog_Fwd_Loop', 'Sprint_Loop', 'Spell_Simple_Shoot', 'Pistol_Shoot', 'Hit_Chest', 'Death01', 'Dance_Loop', 'Roll', 'Sword_Attack', 'PickUp_Table', 'Punch_Cross', 'Spell_Simple_Enter', 'Walk_Loop'],
         2: ['OverhandThrow', 'Sword_Regular_A', 'Sword_Regular_B', 'Sword_Regular_C', 'Shield_Dash', 'Sword_Block', 'Slide_Start', 'NinjaJump_Start', 'Melee_Hook', 'Chest_Open', 'Yes', 'TreeChopping_Loop']}


@functools.lru_cache(None)
def load(path):
    """glTF with its nodes and world matrices; `where` finds the pictures."""
    g = object.__new__(kaykit.Kit)
    raw = path.read_bytes()
    if raw[:4] == b'glTF':
        n = int.from_bytes(raw[12:16], 'little')
        g.j, g.b = json.loads(raw[20:20 + n]), [raw[28 + n:]]
    else:
        g.j = json.loads(raw)
        g.b = [(path.parent / b['uri'].replace('%20', ' ')).read_bytes() for b in g.j['buffers']]
    g.nodes, g.world, g.where = g.j['nodes'], {}, path.parent
    g.parent = {c: i for i, x in enumerate(g.nodes) for c in x.get('children', [])}
    for r in g.j['scenes'][g.j.get('scene', 0)]['nodes']:
        g.walk(r, np.eye(4))
    g.ids = {x['name']: i for i, x in enumerate(g.nodes)}
    return g


def outfit(name): return load(SOURCE / 'Outfits' / (name + '.gltf'))
def body(name): return load(SOURCE / 'Base' / ('Superhero_%s_FullBody.gltf' % name))
def hair(name): return load(SOURCE / 'Hair' / (name + '.gltf'))
def motion(k): return load(SOURCE / 'Motion' / ('UAL%d_Standard.glb' % k))
def quat(n): return np.array(n.get('rotation', [0, 0, 0, 1]), float)
def tile_of(material): return 'metal' if 'Metal' in material else 'furniture' if 'Furniture' in material else 'props'


def mul(a, b):
    x, y, z, w = a[..., 0], a[..., 1], a[..., 2], a[..., 3]
    X, Y, Z, W = b[..., 0], b[..., 1], b[..., 2], b[..., 3]
    return np.stack([w * X + x * W + y * Z - z * Y, w * Y - x * Z + y * W + z * X, w * Z + x * Y - y * X + z * W, w * W - x * X - y * Y - z * Z], -1)


def inv(q): return q * np.array([-1, -1, -1, 1.0])


def sample(kit, clip, bone_names, fps=30):
    """{bone: turns} of a clip at even steps, in the library's own skeleton."""
    a = next(x for x in kit.j['animations'] if x['name'] == clip)
    length = max(float(kit.read(s['input']).max()) for s in a['samplers'])
    n = int(round(length * fps)) + 1
    now, out, move = np.arange(n) / fps, {}, {}
    for c in a['channels']:
        name, path = kit.nodes[c['target']['node']]['name'], c['target']['path']
        if name not in bone_names or path not in ('rotation', 'translation'):
            continue
        s = a['samplers'][c['sampler']]
        t, v = kit.read(s['input']).ravel(), kit.read(s['output']).astype(float)
        if path == 'rotation':
            for k in range(1, len(v)):
                if v[k] @ v[k - 1] < 0:
                    v[k] *= -1
        r = np.stack([np.interp(now, t, v[:, k]) for k in range(v.shape[1])], 1)
        if path == 'rotation':
            out[name] = r / np.linalg.norm(r, axis=1, keepdims=True)
        else:
            move[name] = r
    return n, out, move


def fist(kit):
    """Skin matrices that close the fingers round a handle (fingers of the sword pose, the hand stays)."""
    lib = motion(1)
    names = [x['name'] for x in lib.nodes if re.match(r'(index|middle|ring|pinky|thumb)_', x.get('name', ''))]
    _, turns, _ = sample(lib, 'Sword_Idle', set(names))
    out = {}
    for side in ('_l', '_r'):
        root = kit.ids['hand' + side]
        def go(i, m):
            node = kit.nodes[i]
            local = dict(node)
            if node['name'] in names and node['name'].replace('_l', '_r') in turns:
                key = node['name'].replace('_l', '_r')
                q = turns[key][0].copy()
                if side == '_l':  # the right hand holds the sword: mirror its fingers
                    q = q * np.array([1, -1, -1, 1.0])
                rest = quat(lib.nodes[lib.ids[key]])
                if side == '_l':
                    rest = rest * np.array([1, -1, -1, 1.0])
                local['rotation'] = mul(quat(node), mul(inv(rest), q)).tolist()
            now = m if i == root else m @ kaykit.matrix(local)
            out[node['name']] = now @ np.linalg.inv(kit.world[i])
            for c in node.get('children', []):
                go(c, now)
        go(root, kit.world[root])
    return out


def part(kit, i, tiles, close=None, keep=None):
    node, out = kit.nodes[i], []
    for q in kit.j['meshes'][node['mesh']]['primitives']:
        at = q['attributes']
        name = kit.j['materials'][q['material']]['name']
        p, n, uv = kit.read(at['POSITION']).astype(float), kit.read(at['NORMAL']).astype(float), kit.read(at['TEXCOORD_0']).astype(float)
        names = [kit.nodes[k]['name'] for k in kit.j['skins'][node['skin']]['joints']]
        J, W = kit.read(at['JOINTS_0']).astype(int), kit.unit(at['WEIGHTS_0'])
        W = W / np.maximum(W.sum(1, keepdims=True), 1e-9)
        if close:
            m = np.array([close.get(x, np.eye(4)) for x in names])
            mix = np.einsum('vk,vkab->vab', W, m[J])
            p = np.einsum('vab,vb->va', mix, np.c_[p, np.ones(len(p))])[:, :3]
            n = np.einsum('vab,vb->va', mix[:, :3, :3], n)
        to = [BONES.index(kaykit_bone(x)) for x in names]
        weights = np.zeros((len(p), len(BONES)))
        for k in range(4):
            np.add.at(weights, (np.arange(len(p)), np.array(to)[J[:, k]]), W[:, k])
        order = np.argsort(-weights, 1)[:, :4]
        w4 = np.take_along_axis(weights, order, 1)
        w4 /= w4.sum(1, keepdims=True)
        index = kit.read(q['indices']).ravel().astype(int)
        if keep is not None:
            good = keep(p, weights)
            tri = index.reshape(-1, 3)
            index = tri[good[tri].all(1)].ravel()
        out.append((p, n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9), place(uv, tiles(name)), np.ones((len(p), 3)), np.where(w4 > 0, order, 0), w4, index))
    return out


def kaykit_bone(name):
    if name in BONES:
        return name
    if re.match(r'(index|middle|ring|pinky|thumb)_', name):
        return 'hand' + ('_l' if name.endswith('_l') else '_r')
    return 'ball' + name[-2:] if name.startswith('ball') else 'root'


def place(uv, tile):
    x, y, s = TILES[tile]
    pad = 1.5 / s
    uv = uv % 1.0 if (uv.min() < -0.001 or uv.max() > 1.001) else uv
    uv = np.clip(uv, pad, 1 - pad)
    return np.c_[(x + uv[:, 0] * s) / SHEET[0], (y + uv[:, 1] * s) / SHEET[1]]


def rigid(p, n, uv, c, i, bone):
    j = np.zeros((len(p), 4), int)
    j[:, 0] = BONES.index(bone)
    return p, n, uv, c, j, np.tile([1.0, 0, 0, 0], (len(p), 1)), i


def in_hand(kit, side, p, n, across=0.0, along=0.1, up=0.0):
    """Model space with Y = blade, Z = thin side -> the hand: the blade leaves the fist on the side of the thumb."""
    m = kit.world[kit.ids['hand_' + side]]
    turn = np.array([[0, 0, 1], [1, 0, 0], [0, 1, 0]], float)  # columns: model x, y, z in the hand
    q = p @ turn.T + np.array([across, along, up])
    return q @ m[:3, :3].T + m[:3, 3], n @ turn.T @ m[:3, :3].T


def prop(name, scale=1.0):
    kit, out = load(SOURCE / 'Props' / (name + '.gltf')), []
    for i, x in enumerate(kit.nodes):
        if 'mesh' not in x:
            continue
        m = kit.world[i]
        for q in kit.j['meshes'][x['mesh']]['primitives']:
            at = q['attributes']
            p, n = kit.read(at['POSITION']) @ m[:3, :3].T + m[:3, 3], kit.read(at['NORMAL']) @ m[:3, :3].T
            out.append((p * scale, n, place(kit.read(at['TEXCOORD_0']).astype(float), tile_of(kit.j['materials'][q['material']]['name'])), np.ones((len(p), 3)), kit.read(q['indices']).ravel().astype(int)))
    return out


def toy(source, pattern, rules, gain=1.0):
    """A KayKit weapon in the T pose: handle at the origin, colours in the vertices."""
    kit = kaykit.Kit(source)
    i = kit.find(pattern)[0]
    p, n, c, _, _, index = kit.part(i, rules)
    slot = kit.world[kit.parent[i]][:3, 3]
    return p - slot, n, c * gain, index


def lathe(profile, color, sides=10):
    """Turned shape round Y: [(radius, height)], colour (linear) for each ring."""
    p, c, i = [], [], []
    for k, (r, y) in enumerate(profile):
        for s in range(sides):
            a = s / sides * 2 * math.pi
            p.append([math.cos(a) * r, y, math.sin(a) * r]); c.append(color[k] if isinstance(color, list) else color)
    for k in range(len(profile) - 1):
        for s in range(sides):
            a, b = k * sides + s, k * sides + (s + 1) % sides
            i += [a, a + sides, b, b, a + sides, b + sides]
    p, i = np.array(p, float), np.array(i)
    return p, smooth_normals(p, i), np.array(c, float), i


def smooth_normals(p, i):
    t = i.reshape(-1, 3)
    f = np.cross(p[t[:, 1]] - p[t[:, 0]], p[t[:, 2]] - p[t[:, 0]])
    n = np.zeros_like(p)
    for k in range(3):
        np.add.at(n, t[:, k], f)
    return n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9)


def weapon(kind, kit):
    white = lambda n: np.tile(place(np.full((1, 2), 0.5), 'white'), (n, 1))
    out = []
    def hold(side, p, n, uv, c, i, **at):
        p, n = in_hand(kit, side, p, n, **at)
        out.append(rigid(p, n, uv, c, i, 'hand_' + side))
    if kind == 'hammer':
        for p, n, uv, c, i in prop('Hammer_Large_Bronze', 2.35):
            hold('r', p * [1.25, 1, 1.9] - [0, 0.1, 0], n, uv, c * [1.0, 0.86, 0.72], i, across=-0.03)
    elif kind == 'daggers':
        for side in 'rl':
            for p, n, uv, c, i in prop('Dagger_Bronze', 1.35):
                hold(side, p, n, uv, c * [1.3, 1.15, 1.2], i, across=-0.03 if side == 'r' else 0.03)
    elif kind == 'staff':
        wood, gold, ice = (0.12, 0.05, 0.025), (0.7, 0.38, 0.07), (0.08, 0.5, 0.85)
        for p, n, c, i in (lathe([(0.0, -0.75), (0.022, -0.74), (0.024, 0.9), (0.05, 0.98), (0.05, 1.02), (0.0, 1.03)], [gold, gold, wood, gold, gold, gold]),
                           lathe([(0.0, 1.0), (0.085, 1.16), (0.05, 1.3), (0.0, 1.46)], [ice, ice, (0.3, 0.8, 1), (0.6, 0.95, 1)], 6)):
            hold('r', p, n, white(len(p)), c, i, across=-0.03)
        for k in range(3):  # three horns round the crystal
            a = k * 2.094
            p, n, c, i = lathe([(0.03, 0), (0.026, 0.14), (0.0, 0.36)], gold, 5)
            p = np.c_[p[:, 0] + 0.045 + np.sin(p[:, 1] / 0.36 * math.pi) * 0.085, p[:, 1] + 0.98, p[:, 2]]
            r = np.array([[math.cos(a), 0, math.sin(a)], [0, 1, 0], [-math.sin(a), 0, math.cos(a)]])
            p = p @ r.T
            hold('r', p, smooth_normals(p, i), white(len(p)), c, i, across=-0.03)
    elif kind == 'crossbow':
        p, n, c, i = toy('Adventurers/Rogue', '2H_Crossbow', [('grey', 32, 3.0, 0.6)], 0.42)
        # KayKit: +Z forward, +Y up, the hand on the left of the figure's right side.
        turn = np.array([[-1, 0, 0], [0, 0, 1], [0, 1, 0]], float)
        m = kit.world[kit.ids['hand_r']]
        q = p * 0.62 @ turn.T + [-0.02, 0.12, 0.03]
        out.append(rigid(q @ m[:3, :3].T + m[:3, 3], n @ turn.T @ m[:3, :3].T, white(len(p)), c, i, 'hand_r'))
    elif kind == 'bomb':
        red, gold, dark = (0.5, 0.03, 0.08), (0.8, 0.42, 0.08), (0.12, 0.05, 0.04)
        ring = [(math.sin(a) * 0.12, -math.cos(a) * 0.12) for a in np.linspace(0, math.pi, 9)]
        for p, n, c, i in (lathe(ring, [red, red, red, gold, gold, gold, red, red, red], 12), lathe([(0.035, 0.11), (0.035, 0.15), (0.0, 0.15)], gold, 8), lathe([(0.008, 0.14), (0.008, 0.22), (0.0, 0.23)], dark, 4), lathe([(0.0, 0.2), (0.03, 0.235), (0.0, 0.29)], (1.0, 0.85, 0.4), 5)):
            hold('r', p, n, white(len(p)), c, i, across=-0.08, along=0.13)
    elif kind == 'potion':
        glass, gold, liquid = (0.3, 0.42, 0.5), (0.7, 0.42, 0.1), (0.95, 0.3, 0.02)
        for p, n, c, i in (lathe([(0.0, -0.1), (0.07, -0.09), (0.1, -0.02), (0.085, 0.05), (0.035, 0.1), (0.03, 0.15)], [liquid, liquid, liquid, (0.95, 0.5, 0.08), glass, glass], 10), lathe([(0.042, 0.14), (0.042, 0.18), (0.0, 0.185)], gold, 8)):
            hold('r', p * 1.15, n, white(len(p)), c, i, across=-0.07, along=0.12)
        for p, n, c, i in (box((0.24, 0.32, 0.06), (0.16, 0.03, 0.3)), box((0.225, 0.3, 0.068), (0.5, 0.42, 0.28), (0.012, 0, 0)), box((0.08, 0.08, 0.072), (0.8, 0.48, 0.1), (0, 0, 0))):
            hold('l', p, n, white(len(p)), c, i, across=0.07, along=0.12)
    return out


def box(size, color, at=(0, 0, 0)):
    p, n, i = [], [], []
    for a in range(3):
        for s in (-1, 1):
            u, v = np.eye(3)[(a + 1) % 3], np.eye(3)[(a + 2) % 3] * s
            b = len(p)
            for x, y in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
                p.append((np.eye(3)[a] * s + u * x + v * y) / 2 * size + at); n.append(np.eye(3)[a] * s)
            i += [b, b + 1, b + 2, b, b + 2, b + 3]
    return np.array(p, float), np.array(n, float), np.tile(color, (len(p), 1)).astype(float), np.array(i)


def cape(kit, female):
    """Cloth on three bones of its own, from the shoulders to the calves."""
    top, rows, cols = kit.world[kit.ids['spine_03']][:3, 3], 9, 9
    y0, y1, back = top[1] + (0.21 if not female else 0.19), 0.34, -0.13 if not female else -0.11
    p, uv, j, w = [], [], [], []
    joints = [y0 - 0.02, y0 - 0.36, y0 - 0.70]
    for r in range(rows):
        k = r / (rows - 1)
        y = y0 + (y1 - y0) * k
        half = 0.15 + 0.17 * k ** 0.8
        for c in range(cols):
            s = c / (cols - 1) * 2 - 1
            fold = math.sin(s * math.pi * 2.5) * 0.022 * k
            hem = abs(math.sin(s * math.pi * 1.5)) * 0.05 * (r == rows - 1)
            p.append([s * half, y + hem, back - 0.09 * k + fold + 0.07 * s * s * (1 - 0.4 * k)])
            uv.append([c / (cols - 1), k])
            t = k * 2.999
            a, f = int(t), t - int(t)
            names = ['spine_03', 'cape_1', 'cape_2', 'cape_3']
            j.append([BONES.index(names[a]), BONES.index(names[a + 1]), 0, 0]); w.append([1 - f, f, 0, 0])
    i = []
    for r in range(rows - 1):
        for c in range(cols - 1):
            a = r * cols + c
            i += [a, a + 1, a + cols, a + 1, a + cols + 1, a + cols]
    p, i = np.array(p), np.array(i)
    n = smooth_normals(p, i)
    if n[:, 2].mean() > 0:
        i, n = i.reshape(-1, 3)[:, ::-1].ravel(), -n
    uv, one = place(np.array(uv), 'cape'), np.ones((len(p), 3))
    front = (p, n, uv, one, np.array(j), np.array(w, float), i)
    inner = (p + [0, 0, 0.012], -n, uv, one * 0.45, np.array(j), np.array(w, float), i.reshape(-1, 3)[:, ::-1].ravel())
    return [front, inner], [[0, joints[0], back], [0, joints[1], back - 0.03], [0, joints[2], back - 0.06]]


def hero(name):
    h = HEROES[name]
    kit = outfit(h['outfit'])
    close, clothes, skins = fist(kit), [], []
    tiles = lambda m: 'skin' if 'Regular' in m or 'Superhero' in m else 'hair' if 'Hair' in m else 'eyes' if 'Eye' in m else 'cloth'
    for i, x in enumerate(kit.nodes):
        if 'mesh' in x and not (h['drop'] and re.search(h['drop'], x['name'])):
            clothes += part(kit, i, tiles, close)
    for file, pattern in h.get('extra', []):
        other = outfit(file)
        for i, x in enumerate(other.nodes):
            if 'mesh' in x and re.search(pattern, x['name']):
                clothes += part(other, i, lambda m: 'extra', fist(other))
    base = body(h['base'])
    head = BONES.index('Head'), BONES.index('neck_01')
    for i, x in enumerate(base.nodes):
        if 'mesh' in x:
            skins += part(base, i, tiles, None, lambda p, w: (w[:, head[0]] + w[:, head[1]] > 0.6))
    for f in h['hair']:
        k = hair(f)
        for i, x in enumerate(k.nodes):
            if 'mesh' in x:
                skins += part(k, i, tiles)
    arms = weapon(h['weapon'], kit)
    cloth, places = cape(kit, h['base'] == 'Female')
    clothes = simplify([join(clothes)], [4300])[0]
    skins = simplify([join(skins)], [2500])[0]
    arms = simplify([join(arms)], [900])[0] if sum(len(a[6]) for a in arms) > 2700 else join(arms)
    mesh = join([clothes, skins, arms] + cloth)
    # The rest pose: this outfit's own skeleton, the cape's bones in the world's axes.
    bones, world = [], {}
    for b in BONES:
        if b in CAPE:
            m = np.eye(4)
            m[:3, 3] = places[int(b[-1]) - 1]
        else:
            m = kit.world[kit.ids[b]]
        world[b] = m
    for b in BONES:
        parent = None if b == 'root' else CAPE.get(b) or kit.nodes[kit.parent[kit.ids[b]]]['name']
        local = world[b] if parent is None else np.linalg.inv(world[parent]) @ world[b]
        bones.append(dict(name=b, parent=-1 if parent is None else BONES.index(parent), t=[round(float(v), 5) for v in local[:3, 3]], r=[round(float(v), 6) for v in from_matrix(local[:3, :3])]))
    return mesh, bones, sheet(h)


def from_matrix(m):
    m = m / np.linalg.norm(m, axis=0)
    w = math.sqrt(max(0, 1 + m[0, 0] + m[1, 1] + m[2, 2])) / 2
    if w > 1e-3:
        return [(m[2, 1] - m[1, 2]) / 4 / w, (m[0, 2] - m[2, 0]) / 4 / w, (m[1, 0] - m[0, 1]) / 4 / w, w]
    a = int(np.argmax(np.diag(m)))
    b, c = (a + 1) % 3, (a + 2) % 3
    s = math.sqrt(1 + m[a, a] - m[b, b] - m[c, c]) * 2
    q = [0, 0, 0, (m[c, b] - m[b, c]) / s]
    q[a], q[b], q[c] = s / 4, (m[b, a] + m[a, b]) / s, (m[c, a] + m[a, c]) / s
    return q


def join(parts):
    base, index = 0, []
    for p in parts:
        index.append(p[-1] + base)
        base += len(p[0])
    return tuple(np.concatenate([p[k] for p in parts]) for k in range(len(parts[0]) - 1)) + (np.concatenate(index),)


def weld(m):
    key = np.round(np.c_[m[0] * 8192, m[1] * 24, m[2] * 4096, m[3] * 255]).astype(int)
    _, first, back = np.unique(key, axis=0, return_index=True, return_inverse=True)
    i = back.ravel()[m[-1]].reshape(-1, 3)
    i = i[(i[:, 0] != i[:, 1]) & (i[:, 1] != i[:, 2]) & (i[:, 0] != i[:, 2])]
    return tuple(a[first] for a in m[:-1]) + (i.ravel(),)


def simplify(meshes, targets, error=0.04):
    meshes = [weld(m) for m in meshes]
    with tempfile.TemporaryDirectory() as tmp:
        a, b = os.path.join(tmp, 'a.json'), os.path.join(tmp, 'b.json')
        json.dump([dict(p=m[0].ravel().round(5).tolist(), n=m[1].ravel().round(3).tolist(), u=(m[2] * [2, 1]).ravel().round(5).tolist(), i=m[-1].tolist(), target=t, error=error) for m, t in zip(meshes, targets)], open(a, 'w'))
        subprocess.run(['node', str(pathlib.Path(__file__).with_name('simplify.mjs')), a, b], check=True)
        done = json.load(open(b))
    out = []
    for m, d in zip(meshes, done):
        used, i = np.unique(np.array(d['i']), return_inverse=True)
        out.append(tuple(x[used] for x in m[:-1]) + (i.ravel(),))
    return out


# --- pictures ------------------------------------------------------------------------------------------------------------

def picture(path, size): return np.asarray(Image.open(path).convert('RGB').resize((size, size), Image.LANCZOS)).astype(float) / 255


def baked(color, normal=None, orm=None, rough=None, light=0.55):
    """Shade of the relief and of the corners goes into the colour, shine into the fourth channel."""
    c = color.copy()
    if normal is not None:
        n = normal * 2 - 1
        c *= (1 + light * (n[..., 1] * 0.55 - n[..., 0] * 0.3))[..., None]
    shine = np.full(c.shape[:2], 0.12)
    if orm is not None:
        c *= (0.35 + 0.65 * orm[..., 0])[..., None]
        shine = (1 - orm[..., 1]) ** 1.3 * (0.35 + 0.65 * orm[..., 2])
        c *= (1 - 0.42 * orm[..., 2])[..., None]
    if rough is not None:
        shine = (1 - rough[..., 0]) ** 1.4 * 0.5
    return np.clip(np.dstack([c, shine]), 0, 1)


def hsv(a):
    mx, mn = a.max(-1), a.min(-1)
    d = np.maximum(mx - mn, 1e-9)
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    h = np.where(mx == r, (g - b) / d % 6, np.where(mx == g, (b - r) / d + 2, (r - g) / d + 4)) * 60
    return h, np.where(mx > 0, (mx - mn) / np.maximum(mx, 1e-9), 0), mx


def rgb(h, s, v):
    k = lambda n: (n + h / 60) % 6
    f = lambda n: v - v * s * np.clip(np.minimum(k(n), 4 - k(n)), 0, 1)
    return np.stack([f(5), f(3), f(1)], -1)


def recolour(a, rules):
    h, s, v = hsv(a)
    out, free = a.copy(), np.ones(h.shape, bool)
    for (h0, h1, s0, s1, v0, v1), hue, ks, kv, add in rules:
        m = free & (h >= h0) & (h <= h1) & (s >= s0) & (s <= s1) & (v >= v0) & (v <= v1)
        out[m] = rgb(np.full(m.sum(), float(hue)), np.clip(s[m] * ks, 0, 0.95), np.clip(v[m] * kv + add, 0, 1))
        free &= ~m
    return np.clip(out, 0, 1)


def clothes(name, size, rules):
    d = SOURCE / 'Outfits'
    kind = 'Ranger' if 'Ranger' in name else 'Peasant'
    color = picture(d / ('T_%s_BaseColor.png' % kind), size)
    return baked(recolour(color, rules), picture(d / ('T_%s_Normal.png' % kind), size), picture(d / ('T_%s_ORM.png' % kind), size))


def sheet(h):
    out = np.zeros((SHEET[1], SHEET[0], 4))
    def put(tile, a):
        x, y, s = TILES[tile]
        out[y:y + s, x:x + s] = a[:s, :s]
    put('cloth', clothes(h['outfit'], TILES['cloth'][2], h['rules']))
    b, sex = SOURCE / 'Base', h['base']
    s = TILES['skin'][2]
    skin = picture(b / ('T_Superhero_Male_Dark.png' if sex == 'Male' else 'T_Superhero_Female_Dark_BaseColor.png'), s) * h['skin']
    put('skin', baked(skin, picture(b / ('T_Superhero_%s_Normal.png' % sex), s), None, picture(b / ('T_Superhero_%s_Roughness.png' % sex), s), 0.35))
    s = TILES['hair'][2]
    n = 1 if sex == 'Male' else 2
    put('hair', baked(np.clip(picture(b / ('T_Hair_%d_BaseColor.png' % n), s) * 1.25, 0, 1) * h['tint'], picture(b / ('T_Hair_%d_Normal.png' % n), s)))
    eye = picture(b / 'T_Eye_Brown.png', TILES['eyes'][2])
    put('eyes', np.dstack([np.ones_like(eye) * h['eyes'] if 'eyes' in h else np.clip(eye * 1.15, 0, 1), np.full(eye.shape[:2], 0.4)]))
    s = TILES['white'][2]
    put('white', np.dstack([np.ones((s, s, 3)), np.full((s, s), 0.35)]))
    d = SOURCE / 'Props'
    for tile, t in (('metal', 'Metal'), ('props', 'Props'), ('furniture', 'Furniture')):
        s = TILES[tile][2]
        put(tile, baked(picture(d / ('T_Trim_%s_BaseColor.png' % t), s), picture(d / ('T_Trim_%s_Normal.png' % t), s), picture(d / ('T_Trim_%s_ORM.png' % t), s)))
    if h.get('extra'):  # pieces of the other outfit stand in for the unused furniture picture
        s = TILES['furniture'][2]
        put('furniture', clothes(h['extra'][0][0], s, h['rules']))
    # The cape: folds, a lighter border and a darker foot.
    s = TILES['cape'][2]
    y, x = np.mgrid[0:s, 0:s] / (s - 1)
    top, low, trim = (np.array(v) for v in h['cape'])
    c = top + (low - top) * np.clip(y * 1.05, 0, 1)[..., None] ** 1.2
    c = c * (0.82 + 0.26 * np.sin(x * math.pi * 5) ** 2 * (0.3 + 0.7 * y))[..., None]
    edge = (np.minimum(x, 1 - x) < 0.055) | ((y > 0.91) & (y < 0.955))
    c[edge] = trim * (0.75 + 0.25 * np.sin(y[edge] * 60))[..., None]
    put('cape', np.dstack([np.clip(c, 0, 1), np.full((s, s), 0.15)]))
    out[..., 3] = 0.5 + 0.5 * np.clip(out[..., 3], 0, 1)  # never empty: pictures drop the colour where alpha is zero
    return Image.fromarray((np.clip(out, 0, 1) * 255).round().astype(np.uint8), 'RGBA')


TILES['extra'] = TILES['furniture']


def clips():
    """Clips on the fighters' bones: turns relative to the library's rest pose are put on each fighter's own rest pose in the browser."""
    data, meta, at = [], {}, 0
    for k, names in CLIPS.items():
        lib = motion(k)
        own = [b for b in BONES if b not in CAPE]
        rest = {b: quat(lib.nodes[lib.ids[b]]) for b in own}
        place0 = np.array(lib.nodes[lib.ids['pelvis']]['translation'], float)
        for clip in names:
            n, turns, move = sample(lib, clip, set(own))
            q = np.tile(np.array([0, 0, 0, 1.0]), (n, len(BONES), 1))
            t = np.zeros((n, len(BONES), 3))
            for b in own:
                if b in turns:
                    q[:, BONES.index(b)] = mul(np.tile(inv(rest[b]), (n, 1)), turns[b])
            if 'pelvis' in move:
                t[:, BONES.index('pelvis')] = move['pelvis'] - place0
            block = np.concatenate([np.round(q * 32767), np.round(t * 8192)], 2).astype('<i2').tobytes()
            meta[clip] = [at // 2, n]
            at += len(block)
            data.append(block)
    return b''.join(data), meta
# --- places --------------------------------------------------------------------------------------------------------------
# All scenery shares one picture: 16 tiles of 512 (480 of picture, 16 of wrapped border), so a place is a handful of draw calls.
ATLAS = 2048
WORLD = {k: (i % 4 * 512, i // 4 * 512, 512) for i, k in enumerate(['brick', 'flag', 'trim', 'wood', 'plaster', 'tiles', 'bark', 'dark', 'rock', 'leaf', 'pine', 'twist', 'herbs', 'metal', 'extra', 'props'])}
SUB = {'vine': ('extra', 0, 0), 'flowers': ('extra', 256, 0), 'path': ('extra', 0, 256), 'mush': ('extra', 256, 256), 'chestwood': ('props', 0, 0), 'chestmetal': ('props', 256, 0), 'chesttrim': ('props', 0, 256), 'plain': ('props', 256, 256)}
MATERIALS = {'MI_Brick': 'brick', 'MI_RedBrick': 'brick', 'MI_UnevenBrick': 'flag', 'MI_RockTrim': 'trim', 'MI_WoodTrim': 'wood', 'MI_WoodTrim_Wear': 'wood', 'MI_Plaster': 'plaster', 'MI_RoundTiles': 'tiles', 'MI_MetalOrnaments': 'metal', 'MI_Vine': 'vine',
             'Bark_NormalTree': 'bark', 'Bark_TwistedTree': 'dark', 'Bark_DeadTree': 'dark', 'Leaves_NormalTree': 'leaf', 'Leaves_Pine': 'pine', 'Leaves_TwistedTree': 'twist', 'Leaves': 'herbs', 'Rocks': 'rock', 'Flowers': 'flowers', 'PathRocks': 'path', 'Mushrooms': 'mush',
             'MI_Trim_Furniture': 'chestwood', 'MI_Trim_Metal': 'chestmetal', 'MI_Trim_Metal_Vertex': 'chestmetal', 'MI_Trim_Props': 'chesttrim', 'MI_Trim_Props_Vertex': 'chesttrim'}
LEAVES = {'leaf', 'pine', 'twist'}


def spot(tile):
    """Left, top and size (0..1) of a tile without its border."""
    if tile in SUB:
        host, x, y = SUB[tile]
        X, Y, _ = WORLD[host]
        return (X + x + 8) / ATLAS, (Y + y + 8) / ATLAS, 240 / ATLAS
    X, Y, _ = WORLD[tile]
    return (X + 16) / ATLAS, (Y + 16) / ATLAS, 480 / ATLAS


def chop(p, n, uv, c, index):
    """Cuts triangles along whole numbers of uv, so that a repeating picture fits into one tile."""
    tris = [[np.r_[p[i], n[i], uv[i], c[i]] for i in t] for t in index.reshape(-1, 3)]
    for axis in (6, 7):
        out = []
        for t in tris:
            v = np.array([q[axis] for q in t])
            lo, hi = math.floor(v.min() + 1e-4), math.ceil(v.max() - 1e-4)
            if hi - lo <= 1:
                out.append(t); continue
            if hi - lo > 40:
                continue
            for k in range(lo, hi):
                poly = t
                for limit, sign in ((k, 1), (k + 1, -1)):
                    cut = []
                    for a, b in zip(poly, poly[1:] + poly[:1]):
                        da, db = (a[axis] - limit) * sign, (b[axis] - limit) * sign
                        if da >= -1e-9:
                            cut.append(a)
                        if (da > 1e-9 and db < -1e-9) or (da < -1e-9 and db > 1e-9):
                            cut.append(a + (b - a) * (da / (da - db)))
                    poly = cut
                    if len(poly) < 3:
                        break
                for j in range(1, len(poly) - 1):
                    out.append([poly[0], poly[j], poly[j + 1]])
        tris = out
    a = np.array(tris).reshape(-1, 11)
    for axis in (6, 7):
        v = a[:, axis].reshape(-1, 3)
        a[:, axis] = np.clip(v - np.floor(v.min(1, keepdims=True) + 1e-4), 0, 1).ravel()
    return a[:, :3], a[:, 3:6], a[:, 6:8], a[:, 8:], np.arange(len(a))


def piece(path, turn=0, at=(0, 0, 0), size=1.0, less=None, thin=None, tint=None, paint=None):
    """One model as a single mesh on the common picture. less = triangles to keep, thin = share of the leaf cards to keep."""
    kit, out = load(path), []
    ca, sa = math.cos(turn), math.sin(turn)
    R = np.array([[ca, 0, sa], [0, 1, 0], [-sa, 0, ca]]) * size
    for i, x in enumerate(kit.nodes):
        if 'mesh' not in x:
            continue
        m = kit.world[i]
        for q in kit.j['meshes'][x['mesh']]['primitives']:
            name = kit.j['materials'][q['material']]['name']
            tile = MATERIALS.get(name)
            if tile is None:
                print('no tile for', name, path.name); continue
            a = q['attributes']
            p, n = kit.read(a['POSITION']).astype(float) @ m[:3, :3].T + m[:3, 3], kit.read(a['NORMAL']).astype(float) @ m[:3, :3].T
            uv, index = kit.read(a['TEXCOORD_0']).astype(float), kit.read(q['indices']).ravel().astype(int)
            c = np.ones((len(p), 3))
            if tile in LEAVES:
                p, n, uv, c, index = leaves(p, n, uv, index, thin or 1)
            elif less:
                share = max(24, less * len(index) / 3 / max(1, faces(kit)))
                if len(index) / 3 > share * 1.1:
                    p, n, uv, c, index = simplify([(p, n, uv, c, index)], [share], 0.12)[0]
            if tint is not None and tile not in ('chestmetal',):
                c = c * tint
            if paint:
                c = c * paint(tile, p)
            p, n, uv, c, index = chop(p, n, uv, c, index)
            x0, y0, s = spot(tile)
            out.append((p @ R.T + at, n @ R.T / size, np.c_[x0 + uv[:, 0] * s, y0 + uv[:, 1] * s], c, index))
    return join(out)


def faces(kit): return sum(kit.j['accessors'][q['indices']]['count'] // 3 for m in kit.j['meshes'] for q in m['primitives'] if MATERIALS.get(kit.j['materials'][q['material']]['name']) not in LEAVES)


def leaves(p, n, uv, index, keep):
    """Fewer but larger leaf cards; light on top and outside, deep shade inside."""
    parent = list(range(len(p)))
    def find(a):
        while parent[a] != a:
            parent[a] = parent[parent[a]]; a = parent[a]
        return a
    for a, b, c in index.reshape(-1, 3):
        parent[find(a)] = find(b); parent[find(b)] = find(c)
    roots = np.array([find(i) for i in range(len(p))])
    ids = np.unique(roots)
    rng = np.random.default_rng(3)
    chosen = set(rng.permutation(ids)[:max(6, int(len(ids) * keep))].tolist())
    grow = min(2.1, keep ** -0.5)
    p = p.copy()
    for r in chosen:
        m = roots == r
        mid = p[m].mean(0)
        p[m] = mid + (p[m] - mid) * grow
    t = index.reshape(-1, 3)
    t = t[np.isin(roots[t[:, 0]], list(chosen))]
    middle, high = p.mean(0), p[:, 1]
    k = np.clip((high - high.min()) / max(1e-6, np.ptp(high)), 0, 1)
    out = np.linalg.norm((p - middle) / np.maximum(p.std(0), 1e-6), axis=1)
    c = (0.34 + 0.5 * k + 0.2 * np.clip(out / 2.2, 0, 1))[:, None] * np.ones(3)
    away = (p - middle) / np.maximum(p.std(0), 1e-6)
    away = away / np.maximum(np.linalg.norm(away, axis=1, keepdims=True), 1e-9)
    n = away * 0.8 + np.array([0, 0.5, 0])
    return p, n / np.linalg.norm(n, axis=1, keepdims=True), uv, c, t.ravel()


def village(name): return SOURCE / 'Village' / (name + '.gltf')
def nature(name): return SOURCE / 'Nature' / (name + '.gltf')


def house(wide, deep, walls, front, roof, up=3.0, less=700, stories=1, base='Wall_UnevenBrick_Straight', tint=None, roof_tint=None):
    """Walls of two-metre pieces round a floor of wide x deep pieces, with a roof on top."""
    out = []
    for s in range(stories):
        kind = [base] * 9 if s < stories - 1 else walls
        def wall(k, x, z, turn):
            name = front if k == 'front' else kind[(int(abs(x) * 3 + abs(z) * 5) + s) % len(kind)]
            out.append(piece(village(name), turn, (x, s * up, z), 1, 80, tint=tint))
        for i in range(wide):
            x = (i - (wide - 1) / 2) * 2
            wall('front' if i == wide // 2 and s == 0 else '', x, deep, 0)
            wall('', x, -deep, math.pi)
        for i in range(deep):
            z = (i - (deep - 1) / 2) * 2
            wall('', wide, z, math.pi / 2)
            wall('', -wide, z, -math.pi / 2)
    # A lit room inside: the light shows in the windows and in the doorway.
    x0, y0, _ = spot('plain')
    bp, bn, bc, bi = box((wide * 2 - 0.7, stories * up - 0.3, deep * 2 - 0.7), (1.0, 0.52, 0.16), (0, stories * up / 2, 0))
    bc = bc * np.where(bp[:, 1:2] > 1, 0.9, 0.45)
    out.append((bp, bn, np.tile([x0 + 60 / ATLAS, y0 + 60 / ATLAS], (len(bp), 1)), bc * 1.0, bi))
    out.append(piece(village(roof), 0, (0, stories * up, 0), 1, less, tint=roof_tint))
    return join(out)


def scenery(put, picture_of):
    # Trees: 1000-1500 triangles each instead of 4000-10000.
    for k, (src, less, thin) in {'oak_a': ('CommonTree_1', 260, 0.2), 'oak_b': ('CommonTree_3', 240, 0.4), 'oak_c': ('CommonTree_5', 260, 0.25), 'pine_a': ('Pine_1', 200, 0.28), 'pine_b': ('Pine_3', 200, 0.28), 'pine_c': ('Pine_5', 200, 0.28),
                                 'twist_a': ('TwistedTree_1', 420, 0.12), 'twist_b': ('TwistedTree_3', 420, 0.12), 'dead_a': ('DeadTree_1', 520, None), 'dead_b': ('DeadTree_3', 520, None)}.items():
        m = piece(nature(src), less=less, thin=thin)
        h = m[0][:, 1].max()
        put(k, (m[0] / h,) + m[1:])
        print('  ', k, len(m[-1]) // 3, round(h, 1))
    def plain(name, m):
        put(name, m); print('  ', name, len(m[-1]) // 3, m[0].min(0).round(2), m[0].max(0).round(2))
    for k, src, less in (('rock_a', 'Rock_Medium_1', None), ('rock_b', 'Rock_Medium_2', None), ('rock_c', 'Rock_Medium_3', None), ('pebble_a', 'Pebble_Round_1', None), ('pebble_b', 'Pebble_Round_3', None), ('fern', 'Fern_1', None), ('plant_a', 'Plant_1_Big', 200), ('plant_b', 'Plant_7_Big', None), ('flower_a', 'Flower_3_Group', 260), ('flower_b', 'Flower_4_Group', 260), ('bush', 'Bush_Common', None), ('mushroom', 'Mushroom_Common', 200)):
        plain(k, piece(nature(src), less=less, thin=0.45 if k == 'bush' else None))
    for k, src, less in (('crate', 'Prop_Crate', None), ('vine_a', 'Prop_Vine1', None), ('vine_b', 'Prop_Vine2', None), ('vine_c', 'Prop_Vine4', None), ('fence', 'Prop_WoodenFence_Single', None), ('iron', 'Prop_MetalFence_Simple', 260), ('wagon', 'Prop_Wagon', 600), ('arch', 'Wall_Arch', None)):
        plain(k, piece(village(src), less=less))
    plain('chest', piece(SOURCE / 'Props/Chest_Wood.gltf', less=620))
    walls = ['Wall_Plaster_WoodGrid', 'Wall_Plaster_Window_Wide_Flat', 'Wall_Plaster_Straight', 'Wall_Plaster_Window_Thin_Round']
    plain('home_a', house(2, 2, walls, 'Wall_Plaster_Door_Flat', 'Roof_RoundTiles_4x4'))
    plain('home_b', house(2, 3, walls, 'Wall_UnevenBrick_Door_Round', 'Roof_RoundTiles_4x6', stories=2))
    plain('home_c', house(2, 2, walls[::-1], 'Wall_UnevenBrick_Door_Flat', 'Roof_RoundTiles_4x4', stories=2, roof_tint=(0.45, 0.6, 1.1)))
    plain('tower', house(2, 2, ['Wall_UnevenBrick_Straight', 'Wall_UnevenBrick_Window_Thin_Round'], 'Wall_UnevenBrick_Door_Round', 'Roof_Tower_RoundTiles', stories=3, less=900, roof_tint=(0.4, 0.55, 1.15)))
    world, flag, turf = atlas()
    picture_of('world', world, 84)
    picture_of('flag', flag, 84)
    picture_of('turf', turf, 82)


def tile_picture(color, normal=None, orm=None, light=0.6, dark=0.5, gain=1.0):
    a = baked(np.clip(color * gain, 0, 1), normal, orm, light=light)
    a[..., 3] = 0.5 + 0.5 * a[..., 3]
    return a


def atlas():
    out = np.zeros((ATLAS, ATLAS, 4))
    out[..., 3] = 0.5
    v, t = SOURCE / 'Village', SOURCE / 'Nature'
    def put(tile, a, wrap=True):
        big = tile not in SUB
        X, Y, _ = WORLD[tile if big else SUB[tile][0]]
        if not big:
            X, Y = X + SUB[tile][1], Y + SUB[tile][2]
        n, b = (480, 16) if big else (240, 8)
        assert a.shape[0] == n, (tile, a.shape)
        out[Y:Y + n + 2 * b, X:X + n + 2 * b] = np.pad(a, ((b, b), (b, b), (0, 0)), 'wrap' if wrap else 'edge')
    def built(name, gain=1.0):
        q = lambda k: picture(v / ('T_%s_%s.png' % (name, k)), 480) if (v / ('T_%s_%s.png' % (name, k))).exists() else None
        return tile_picture(q('BaseColor'), q('Normal'), q('ORM') if q('ORM') is not None else None, gain=gain)
    for tile, name, gain in (('brick', 'Brick', 1.05), ('flag', 'UnevenBrick', 1.05), ('trim', 'RockTrim', 1.0), ('wood', 'WoodTrim', 1.0), ('plaster', 'Plaster', 1.1), ('tiles', 'RoundTiles', 1.0), ('metal', 'MetalOrnaments', 0.8)):
        put(tile, built(name, gain))
    put('bark', tile_picture(picture(t / 'Bark_NormalTree.png', 480), picture(t / 'Bark_NormalTree_Normal.png', 480), gain=0.62))
    put('dark', tile_picture(picture(t / 'Bark_TwistedTree.png', 480), picture(t / 'Bark_TwistedTree_Normal.png', 480), gain=1.0))
    put('rock', tile_picture(picture(t / 'Rocks_Diffuse.png', 480), gain=1.15))
    def cut(path, n, white=False, gain=1.0):
        im = Image.open(path).convert('RGBA')
        a = np.asarray(im.resize((n, n), Image.LANCZOS)).astype(float) / 255
        # Colour spreads under the edge, so that small copies of the picture get no dark seam.
        rgb, w = a[..., :3] * a[..., 3:], a[..., 3:].copy()
        for _ in range(24):
            rgb = rgb + 0.25 * (np.roll(rgb, 1, 0) + np.roll(rgb, -1, 0) + np.roll(rgb, 1, 1) + np.roll(rgb, -1, 1)) * (w < 0.5)
            w = w + 0.25 * (np.roll(w, 1, 0) + np.roll(w, -1, 0) + np.roll(w, 1, 1) + np.roll(w, -1, 1)) * (w < 0.5)
        c = np.clip(rgb / np.maximum(w, 1e-6), 0, 1)
        if white:
            c = np.ones_like(c)
        # 0 = hole, from one half on = there; the upper half carries the shine.
        return np.dstack([np.clip(c * gain, 0, 1), np.clip(a[..., 3], 0, 1) * 0.55])
    put('leaf', cut(t / 'Leaves_NormalTree.png', 480, True), False)
    put('pine', cut(t / 'Leaf_Pine.png', 480, True), False)
    put('twist', cut(t / 'Leaves_TwistedTree.png', 480, True), False)
    put('herbs', cut(t / 'Leaves.png', 480), False)
    put('vine', cut(v / 'T_VineLeaf_png.png', 240, True), False)
    put('flowers', cut(t / 'Flowers.png', 240), False)
    put('path', tile_picture(picture(t / 'PathRocks_Diffuse.png', 240)))
    put('mush', tile_picture(picture(t / 'Mushrooms.png', 240)))
    d = SOURCE / 'Props'
    for tile, k in (('chestwood', 'Furniture'), ('chestmetal', 'Metal'), ('chesttrim', 'Props')):
        put(tile, tile_picture(picture(d / ('T_Trim_%s_BaseColor.png' % k), 240), picture(d / ('T_Trim_%s_Normal.png' % k), 240), picture(d / ('T_Trim_%s_ORM.png' % k), 240)))
    put('plain', np.dstack([np.ones((240, 240, 3)), np.full((240, 240), 0.6)]))
    image_of = lambda a: Image.fromarray((np.clip(a, 0, 1) * 255).round().astype(np.uint8), 'RGBA')
    flag = tile_picture(picture(v / 'T_UnevenBrick_BaseColor.png', 512), picture(v / 'T_UnevenBrick_Normal.png', 512), light=0.8)
    return image_of(out), image_of(flag).convert('RGB'), turf()


def turf(size=512, count=9000):
    """Painted grass seen from above, repeats: short strokes from dark to light. Grey, the place gives the colour."""
    from PIL import ImageDraw
    rng, k = np.random.default_rng(11), 2
    im = Image.new('L', (size * k, size * k), 84)
    d = ImageDraw.Draw(im)
    for i in range(count):
        x, y = rng.random(2) * size * k
        a, n = -math.pi / 2 + rng.normal(0, 0.75), rng.uniform(16, 40) * k * 0.8
        tone = 62 + 120 * (i / count) ** 0.9 + rng.normal(0, 16)
        w = rng.uniform(1.6, 3.4) * k
        dx, dy = math.cos(a), math.sin(a)
        for ox in (-size * k, 0, size * k):
            for oy in (-size * k, 0, size * k):
                X, Y = x + ox, y + oy
                if -80 < X < size * k + 80 and -80 < Y < size * k + 80:
                    bend = rng.normal(0, 0.001)
                    d.polygon([(X - dy * w, Y + dx * w), (X + dy * w, Y - dx * w), (X + dx * n, Y + dy * n)], fill=int(np.clip(tone, 20, 235)))
    return im.resize((size, size), Image.LANCZOS).convert('RGB')
