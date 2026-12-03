// Fits a downloaded scan (scripts/fetch-sketchfab.mjs) for the game without
// throwing away its materials: bakes the node hierarchy, drops stray scan
// fragments, joins parts, decimates to a face budget, stands it on the floor
// at a real-world height and turns its front to +X (the game's forward).
//
//   node scripts/fit-scan.mjs <scan> <target> --height 0.75 [--faces 60000] [--front 315] [--min-share 0]
//
//   --front   the scan's front, in degrees: the turntable angle (tools/preview, view aNN)
//             at which it faces the camera, with 0 on +X and 90 on -Z.
//   --min-share  drop primitives with fewer vertices than this share of the largest.
//   --cavity  for a scan with baked occlusion but no colour map, derive a grey
//             cavity colour map from the occlusion (red channel) so direct light
//             also finds the carving.
//
// Reads assets/source/sketchfab/<scan>.glb and writes assets/source/scans/<target>.glb,
// which scripts/optimize-models.mjs compresses into public/assets.
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { weld, simplify, prune, dedup, join, flatten, transformMesh } from '@gltf-transform/functions';
import { MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';
import fs from 'node:fs/promises';

const args = process.argv.slice(2);
const [scan, target] = args;
const opt = (flag, fallback) => { const i = args.indexOf(flag); return i >= 0 ? Number(args[i + 1]) : fallback; };
const height = opt('--height', 1), faces = opt('--faces', Infinity), front = opt('--front', 0), minShare = opt('--min-share', 0);
if (!scan || !target) throw new Error('Usage: fit-scan.mjs <scan> <target> --height H [--faces N] [--front DEG] [--min-share S]');
await MeshoptSimplifier.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const doc = await io.read(`assets/source/sketchfab/${scan}.glb`);
const root = doc.getRoot();
const count = () => root.listMeshes().reduce((a, m) => a + m.listPrimitives().reduce((b, p) => b + (p.getIndices()?.getCount() ?? p.getAttribute('POSITION').getCount()) / 3, 0), 0);
const before = count();

// Bake world transforms into the vertices, then clear every node transform.
for (const node of root.listNodes()) {
  const mesh = node.getMesh(); if (!mesh) continue;
  if (mesh.listParents().filter((p) => p.propertyType === 'Node').length > 1) node.setMesh(mesh.clone());
  transformMesh(node.getMesh(), node.getWorldMatrix());
}
for (const node of root.listNodes()) node.setTranslation([0, 0, 0]).setRotation([0, 0, 0, 1]).setScale([1, 1, 1]);
await doc.transform(flatten(), join({ keepNamed: false }), dedup(), weld());

// Drop stray fragments some scans carry far from the subject.
if (minShare > 0) {
  const prims = root.listMeshes().flatMap((m) => m.listPrimitives().map((p) => [m, p]));
  const largest = Math.max(...prims.map(([, p]) => p.getAttribute('POSITION').getCount()));
  for (const [m, p] of prims) if (p.getAttribute('POSITION').getCount() < largest * minShare) { m.removePrimitive(p); p.dispose(); }
}
if (count() > faces) await doc.transform(simplify({ simplifier: MeshoptSimplifier, ratio: faces / count(), error: 0.01, lockBorder: false }));
await doc.transform(prune());

// Floor, centre, scale and face +X.
const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
for (const mesh of root.listMeshes()) for (const p of mesh.listPrimitives()) {
  const a = p.getAttribute('POSITION').getArray();
  for (let i = 0; i < a.length; i += 3) for (let k = 0; k < 3; k++) { min[k] = Math.min(min[k], a[i + k]); max[k] = Math.max(max[k], a[i + k]); }
}
const k = height / (max[1] - min[1]), cx = (min[0] + max[0]) / 2, cz = (min[2] + max[2]) / 2;
const yaw = -front * Math.PI / 180, c = Math.cos(yaw), s = Math.sin(yaw);
// Column-major: p' = Ry(yaw) * k * (p - [cx, min.y, cz]).
const matrix = [k * c, 0, -k * s, 0, 0, k, 0, 0, k * s, 0, k * c, 0, -k * (c * cx + s * cz), -k * min[1], -k * (-s * cx + c * cz), 1];
for (const mesh of root.listMeshes()) transformMesh(mesh, matrix);

if (args.includes('--cavity')) {
  for (const material of root.listMaterials()) {
    const ao = material.getOcclusionTexture();
    if (!ao || material.getBaseColorTexture()) continue;
    const { data, info } = await sharp(Buffer.from(ao.getImage())).extractChannel(0).raw().toBuffer({ resolveWithObject: true });
    // Linear albedo 0.3 in the deepest hollows to 1.0 on open surfaces, stored as sRGB.
    for (let i = 0; i < data.length; i++) data[i] = Math.round(255 * Math.pow(0.3 + 0.7 * data[i] / 255, 1 / 2.2));
    const png = await sharp(data, { raw: { width: info.width, height: info.height, channels: 1 } }).png().toBuffer();
    material.setBaseColorTexture(doc.createTexture('cavity').setImage(new Uint8Array(png)).setMimeType('image/png'));
    material.getBaseColorTextureInfo().setTexCoord(material.getOcclusionTextureInfo().getTexCoord());
  }
}

await fs.mkdir('assets/source/scans', { recursive: true });
await io.write(`assets/source/scans/${target}.glb`, doc);
const size = [(max[0] - min[0]) * k, height, (max[2] - min[2]) * k].map((v) => v.toFixed(3));
console.log(`${scan} -> scans/${target}: ${before} -> ${count()} faces, ${root.listMeshes().length} meshes, ${root.listMaterials().length} materials, source extent ${size.join(' x ')} m, front ${front} deg`);
