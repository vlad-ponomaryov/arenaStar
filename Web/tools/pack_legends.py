#!/usr/bin/env python3
"""Packs the people and scenery of the grown-up styles into Web/site/legends.bin (loaded only when such a style is chosen).

Models: Quaternius (CC0), see legends.py and get_quaternius.py. Same container as assets.bin (pack_assets.py).
Needs python3 with numpy and Pillow, node with the package meshoptimizer (folder in MESHOPT).
"""
import io, json, struct, sys
import numpy as np

import legends
import pack_assets as pack

OUT = pack.ROOT / 'Web/site/legends.bin'


def image(img, quality):
    b = io.BytesIO()
    img.save(b, 'WEBP', quality=quality, method=6, exact=True)  # exact: colour is kept where the picture is empty
    return b.getvalue()


def parts(m, skinned):
    p, n, uv, c = (np.asarray(a, float) for a in m[:4])
    out = {'p': p.astype('<f4').tobytes(), 'n': np.c_[np.clip(np.round(n * 127), -127, 127), np.zeros(len(n))].astype(np.int8).tobytes(),
           'c': np.c_[np.round(np.sqrt(np.clip(c, 0, 1)) * 255), np.zeros(len(c))].astype(np.uint8).tobytes(), 'u': uv.astype('<f4').tobytes()}
    if skinned:
        w = np.round(m[5] * 255).astype(int)
        w[:, 0] += 255 - w.sum(1)
        out['j'], out['w'] = m[4].astype(np.uint8).tobytes(), w.astype(np.uint8).tobytes()
    assert len(p) < 65536
    out['i'] = np.asarray(m[-1]).astype('<u2').tobytes()
    return out


def main():
    for name in legends.HEROES:
        mesh, bones, picture = legends.hero(name)
        pack.add_parts('lg.' + name, parts(mesh, True), verts=len(mesh[0]), bones=bones)
        pack.add('lg.' + name + '.tex', image(picture, 84))
        print(name, len(mesh[0]), len(mesh[-1]) // 3, file=sys.stderr)
    data, meta = legends.clips()
    pack.add('lg.clips', data, clips=meta)

    def put(name, m):
        m = legends.weld(m[:4] + (m[-1],))
        pack.add_parts('lk.' + name, parts(m, False), verts=len(m[0]))
    legends.scenery(put, lambda name, img, q=80: pack.add('lt.' + name + '.tex', image(img, q)))
    for file, name in (('Philosopher-Bold.ttf', 'philosopher'), ('RussoOne-Regular.ttf', 'russo')):
        pack.add('font.' + name, (pack.ROOT / 'Art/Source/Fonts' / file).read_bytes())
    head = json.dumps(pack.index, separators=(',', ':')).encode()
    head += b' ' * (-len(head) % 4)
    OUT.write_bytes(struct.pack('<I', len(head)) + head + b''.join(pack.blobs))
    print(OUT.name, OUT.stat().st_size)


if __name__ == '__main__':
    main()
