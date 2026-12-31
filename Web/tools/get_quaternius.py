#!/usr/bin/env python3
"""Fetches the Quaternius models (CC0) and the two fonts (OFL) that legends.py uses.

The author gives the packs out on itch.io only, so the files come from public GitHub copies at pinned commits; the licence was checked on
the author's own pages (Docs/AssetLicenses.md). Nothing is stored here: the packed result is Web/site/legends.bin.
Run once before pack_legends.py: python3 Web/tools/get_quaternius.py
"""
import hashlib, os, pathlib, shutil, subprocess, tempfile
import legends

FONTS = pathlib.Path(__file__).resolve().parents[2] / 'Art/Source/Fonts'
OUTFITS = 'CC0-packs/Quaternius/Modular Character Outfits - Fantasy[Standard]/'
KIRBY = 'assets/universal_base_characters/'
# repository, commit, [(folder there, what, folder here)]
SOURCES = [
    ('Mesh2Motion/mesh2motion-assets', '5f5b23426cca0de00093cd6ac81797cf95644278', [(OUTFITS + 'Exports/glTF (Godot-Unreal)/Outfits', '*', 'Outfits'), (OUTFITS, 'License*.txt', 'Outfits')]),
    ('kirbycope/godot-3d-player-controller-v2', '133933697eb8d966462a13a14a4219de6987fdc2', [(KIRBY + 'Base Characters', '*', 'Base'), (KIRBY, 'License*.txt', 'Base'), (KIRBY + 'Hairstyles/Rigged', '*', 'Hair'), ('assets/fantasty_props_megakit', '*', 'Props')]),
    ('Seb-Simpson/Claude-Hunger-Games', 'ff8838db153b57287ecc1c6093f5580b7d35dacf', [('public/assets/chars/q/anim', 'UAL?_Standard.glb', 'Motion')]),
    ('J-Ponzo/gltf-medieval-village-megakit', '21104b4045261c28fc312360841ed1a7b0ac8782', [('glTF', '*', 'Village')]),
    ('bdero/dashsurfers', '05c7aae411a5d6c256253ef2accde3fe99cd50a6', [('assets_src/quaternius_nature', '*', 'Nature')]),
]
FONT_COMMIT = 'd50d12f162efc7bde4ce60f64b03949c56c9f317'
FONT_FILES = [('ofl/philosopher', 'Philosopher-Bold.ttf'), ('ofl/russoone', 'RussoOne-Regular.ttf')]
CHECK = {'Motion/UAL1_Standard.glb': '69591853d817488edaa8fd9bf8fc1d821eaeaf789f8627b3cd23b41c4ed67997', 'Motion/UAL2_Standard.glb': '8cee20ab1bc55130092447e810e26df22dd2803eccc54f52137a7d54d7ab88a8'}


def fetch(repo, commit, folders, copy):
    with tempfile.TemporaryDirectory() as tmp:
        git = lambda *a: subprocess.run(['git', '-C', tmp, *a], check=True, env={**os.environ, 'GIT_LFS_SKIP_SMUDGE': '1'})
        git('init', '-q')
        git('remote', 'add', 'origin', 'https://github.com/' + repo)
        git('sparse-checkout', 'set', '--no-cone', *['/' + f.rstrip('/').replace('[', '\\[') + '/*' for f in folders])
        git('fetch', '-q', '--depth', '1', '--filter=blob:none', 'origin', commit)
        git('checkout', '-q', 'FETCH_HEAD')
        copy(pathlib.Path(tmp))
    print('FETCH: OK', repo)


def main():
    for repo, commit, parts in SOURCES:
        def copy(root):
            for there, what, here in parts:
                out = legends.SOURCE / here
                out.mkdir(parents=True, exist_ok=True)
                for f in (root / there).glob(what):
                    if f.is_file() and f.suffix in ('.gltf', '.glb', '.bin', '.png', '.txt'):
                        if f.read_bytes()[:40].startswith(b'version https://git-lfs'):
                            raise SystemExit('%s: %s is only a pointer' % (repo, f.name))
                        shutil.copy(f, out)
        fetch(repo, commit, [there for there, _, _ in parts], copy)
    for name, digest in CHECK.items():
        if hashlib.sha256((legends.SOURCE / name).read_bytes()).hexdigest() != digest:
            raise SystemExit('changed: ' + name)
    def fonts(root):
        FONTS.mkdir(parents=True, exist_ok=True)
        for folder, name in FONT_FILES:
            shutil.copy(root / folder / name, FONTS)
            shutil.copy(root / folder / 'OFL.txt', FONTS / (name.split('-')[0] + '-OFL.txt'))
    fetch('google/fonts', FONT_COMMIT, [f for f, _ in FONT_FILES], fonts)


if __name__ == '__main__':
    main()
