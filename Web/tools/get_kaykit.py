#!/usr/bin/env python3
"""Fetches the KayKit models that kaykit.py uses (CC0) from the author's own GitHub repositories into Art/Source/3D/KayKit.

The models are not stored here: the packed result is Web/site/assets.bin. Run once before pack_assets.py: python3 Web/tools/get_kaykit.py
"""
import json, os, pathlib, shutil, subprocess, tempfile
import kaykit

PACKS = {
    'Adventurers': ('kaykit-character-pack-adventures-1.0', '672074b73ba276876a19e8816ecdc5241817ab47'),
    'Skeletons': ('KayKit-Character-Pack-Skeletons-1.0', '15b62b9bad122f72926c10fb14d622c73819fa54'),
    'Dungeon': ('KayKit-Dungeon-Remastered-1.0', 'b0ca9bd96a8072ab36a3a5464f00ed1e06a16d07'),
    'MedievalHexagon': ('KayKit-Medieval-Hexagon-Pack-1.0', '84fa4e91af6a88989be7c99e0891cede11f2ca38'),
    'Halloween': ('KayKit-Halloween-Bits-1.0', '6dc69bf6b2fa766a985754f35ec6a0324090e6c6'),
}


def main():
    wanted = {part[0] for parts in kaykit.HEROES.values() for part in parts} | {source for source, _ in kaykit.ENV.values()} | {'Adventurers/Knight'}
    for pack, (repo, commit) in PACKS.items():
        with tempfile.TemporaryDirectory() as tmp:
            git = lambda *a: subprocess.run(['git', '-C', tmp, *a], check=True, env={**os.environ, 'GIT_LFS_SKIP_SMUDGE': '1'})
            git('init', '-q')
            git('fetch', '-q', '--depth', '1', 'https://github.com/KayKit-Game-Assets/' + repo, commit)
            git('checkout', '-q', 'FETCH_HEAD')
            out = kaykit.KIT / pack
            out.mkdir(parents=True, exist_ok=True)
            root = pathlib.Path(tmp)
            shutil.copy(next(root.glob('LICENSE*')), out / 'LICENSE.txt')
            files = {f.name.split('.')[0]: f for f in root.rglob('*.gl*') if f.suffix in ('.glb', '.gltf')}
            for name in sorted(n.split('/')[1] for n in wanted if n.startswith(pack + '/')):
                f = files[name]
                shutil.copy(f, out / (name + f.suffix))
                if f.suffix == '.gltf':
                    j = json.loads(f.read_text())
                    for part in j['buffers'] + j['images']:
                        shutil.copy(f.parent / part['uri'], out)
            print('KAYKIT: OK', pack)


if __name__ == '__main__':
    main()
