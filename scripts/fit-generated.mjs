// Fits a generated mesh (Hunyuan3D-2 output) for the game:
// welds and decimates it, stands it on the floor at a real-world height,
// and turns it to face +X (the game's forward for the figure).
//
//   node scripts/fit-generated.mjs ambrose --height 1.32 --faces 70000 [--forward auto|+x|-x|+z|-z]
//
// Reads assets/source/hf/<name>.glb, writes assets/source/<name>.glb, which
// scripts/optimize-models.mjs then compresses into public/assets.
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { weld, simplify, prune, dedup } from '@gltf-transform/functions';
import { MeshoptSimplifier } from 'meshoptimizer';

const args = process.argv.slice(2);
const name = args[0];
const opt = (flag, fallback) => { const i = args.indexOf(flag); return i >= 0 ? args[i + 1] : fallback; };
const height = Number(opt('--height', '1')), faces = Number(opt('--faces', '60000')), forward = opt('--forward', 'auto');
await MeshoptSimplifier.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const doc = await io.read(`assets/source/hf/${name}.glb`);
const count = () => doc.getRoot().listMeshes().reduce((a, m) => a + m.listPrimitives().reduce((b, p) => b + (p.getIndices()?.getCount() ?? p.getAttribute('POSITION').getCount()) / 3, 0), 0);
const before = count();
await doc.transform(dedup(), weld({ tolerance: 0.0001 }));
await doc.transform(simplify({ simplifier: MeshoptSimplifier, ratio: Math.min(1, faces / count()), error: 0.002, lockBorder: false }), prune());

// Bake every node transform into the vertices, then fit.
const prims = [];
for (const node of doc.getRoot().listNodes()) {
  const mesh = node.getMesh(); if (!mesh) continue;
  const m = node.getWorldMatrix();
  for (const p of mesh.listPrimitives()) {
    const pos = p.getAttribute('POSITION'), a = pos.getArray();
    for (let i = 0; i < a.length; i += 3) {
      const x = a[i], y = a[i + 1], z = a[i + 2];
      a[i] = m[0] * x + m[4] * y + m[8] * z + m[12]; a[i + 1] = m[1] * x + m[5] * y + m[9] * z + m[13]; a[i + 2] = m[2] * x + m[6] * y + m[10] * z + m[14];
    }
    pos.setArray(a); prims.push(p);
  }
  node.setMatrix([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
}
const all = prims.flatMap((p) => Array.from(p.getAttribute('POSITION').getArray()));
const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
for (let i = 0; i < all.length; i += 3) for (let k = 0; k < 3; k++) { min[k] = Math.min(min[k], all[i + k]); max[k] = Math.max(max[k], all[i + k]); }
const h = max[1] - min[1], scale = height / h, cx = (min[0] + max[0]) / 2, cz = (min[2] + max[2]) / 2;

// Facing: the hands and forearms sit forward of the body at 55-80% of the
// height. Point that way along +X.
let yaw = 0;
if (forward === 'auto') {
  let sx = 0, sz = 0, n = 0, bx = 0, bz = 0, bn = 0;
  for (let i = 0; i < all.length; i += 3) {
    const t = (all[i + 1] - min[1]) / h; bx += all[i]; bz += all[i + 2]; bn++;
    if (t > 0.55 && t < 0.8) { sx += all[i]; sz += all[i + 2]; n++; }
  }
  const dx = sx / n - bx / bn, dz = sz / n - bz / bn;
  yaw = Math.atan2(dz, dx); // rotate so (dx, dz) lands on +X
  console.log(`forward detected toward (${dx.toFixed(3)}, ${dz.toFixed(3)})`);
} else yaw = { '+x': 0, '-x': Math.PI, '+z': Math.PI / 2, '-z': -Math.PI / 2 }[forward];
const c = Math.cos(yaw), s = Math.sin(yaw);
for (const p of prims) {
  const pos = p.getAttribute('POSITION'), a = pos.getArray();
  for (let i = 0; i < a.length; i += 3) {
    const x = (a[i] - cx) * scale, y = (a[i + 1] - min[1]) * scale, z = (a[i + 2] - cz) * scale;
    a[i] = x * c + z * s; a[i + 1] = y; a[i + 2] = -x * s + z * c;
  }
  pos.setArray(a);
  const normal = p.getAttribute('NORMAL');
  if (normal) {
    const nrm = normal.getArray();
    for (let i = 0; i < nrm.length; i += 3) { const x = nrm[i], z = nrm[i + 2]; nrm[i] = x * c + z * s; nrm[i + 2] = -x * s + z * c; }
    normal.setArray(nrm);
  }
}
for (const material of doc.getRoot().listMaterials()) material.setName(`${name}_generated`);
await io.write(`assets/source/${name}.glb`, doc);
console.log(`${name}: ${before} → ${count()} faces, height ${height} m (source ${h.toFixed(3)} units), yaw ${(yaw * 180 / Math.PI).toFixed(1)}°`);
