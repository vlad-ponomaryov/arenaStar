// Fewer triangles for legends.py: node simplify.mjs in.json out.json (positions, normals, uvs, colours, target). Needs the npm package meshoptimizer.
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
const home = process.env.MESHOPT || process.cwd();
const { MeshoptSimplifier: S } = await import(pathToFileURL(createRequire(path.join(home, 'x.js')).resolve('meshoptimizer')).href);
await S.ready;
const j = JSON.parse(fs.readFileSync(process.argv[2]));
const out = j.map(({ p, n, u, i, target, error }) => {
  const P = new Float32Array(p), at = new Float32Array((p.length / 3) * 5);
  for (let k = 0; k < p.length / 3; k++) at.set([n[k * 3], n[k * 3 + 1], n[k * 3 + 2], u[k * 2], u[k * 2 + 1]], k * 5);
  const [r, e] = S.simplifyWithAttributes(new Uint32Array(i), P, 3, at, 5, [0.35, 0.35, 0.35, 0.6, 0.6], null, Math.floor(target) * 3, error || 0.05, ['Prune']);
  return { i: Array.from(r), e };
});
fs.writeFileSync(process.argv[3], JSON.stringify(out));
