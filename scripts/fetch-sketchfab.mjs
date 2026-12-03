// Downloads the chosen Sketchfab scans with your own free Sketchfab API token.
//
//   node --env-file=.env scripts/fetch-sketchfab.mjs [--dry] [name ...]
//
// Only CC0 and CC BY models are accepted (no NonCommercial or NoDerivatives).
// Each original archive is kept untouched in assets/source/sketchfab/raw/<name>/
// (large, not committed). A single-file GLB copy is written to
// assets/source/sketchfab/<name>.glb with <name>.json holding title, author,
// licence and link for ASSET_CREDITS.md and the in-game credits.
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';

export const SCANS = {
  'cherub-statue': { uid: '786df646b174422599a6c9ab3f2198ce', use: 'Mourning cherub' },
  'seated-cupid': { uid: '921f91e7667b44759c5a92d27622c904', use: 'Silence cherub' },
  'putti-gruppe': { uid: '49342e3b3c7d4e3c92bb5525ffeb397f', use: 'Heap of putti' },
  'lucan-putti': { uid: '413ba962ea4f45859d9920d7d92cb1d1', use: 'Tomb relief' },
  'veiled-woman': { uid: '775547c0010f42da8e9ba431916fc56f', use: 'Veiled figure' },
  'hooded-figure': { uid: '6cc9263833224554836561a2b268572b', use: 'Veiled figure' },
  // First-person hands (candidates).
  'arms-sleeve': { uid: 'c23ecebd0bb947059dc2448c8d3148e9', use: 'First-person arms with a coat sleeve' },
  'glove-leather': { uid: '20cd135432134121ac6e9c73164460c2', use: 'First-person leather glove' },
  'hands-rigged': { uid: '547a45535f0c4fe787948f7a7a6a88db', use: 'First-person rigged hands' },
  'hooded-figure-small': { uid: '8e81aab2beaf413fbb33442d5418e549', use: 'Veiled figure (light)' },
};
const ALLOWED = ['CC0 Public Domain', 'CC Attribution'];
const OUT = 'assets/source/sketchfab';

const args = process.argv.slice(2);
const dry = args.includes('--dry');
const names = args.filter((a) => !a.startsWith('--'));
const chosen = names.length ? names : Object.keys(SCANS);
if (chosen.some((n) => !SCANS[n])) throw new Error(`Choose from: ${Object.keys(SCANS).join(', ')}`);
const token = process.env.SKETCHFAB_TOKEN?.trim();
if (!token) throw new Error('Add SKETCHFAB_TOKEN=... to .env and save it, then run with node --env-file=.env');

const api = async (url, auth) => {
  const r = await fetch(url, auth ? { headers: { Authorization: `Token ${token}` } } : {});
  if (r.status === 401 || r.status === 403) throw new Error(`Sketchfab refused the request (${r.status}); check SKETCHFAB_TOKEN`);
  if (!r.ok) throw new Error(`Sketchfab ${r.status} for ${url.replace(/\?.*/, '')}`);
  return r.json();
};
const exists = (p) => fs.stat(p).then(() => true, () => false);
const mb = (bytes) => `${(bytes / 1048576).toFixed(1)} MB`;

const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
for (const name of chosen) {
  const { uid, use } = SCANS[name];
  const info = await api(`https://api.sketchfab.com/v3/models/${uid}`);
  const licence = info.license?.label;
  if (!ALLOWED.includes(licence)) { console.log(`[${name}] skipped: licence ${licence}`); continue; }
  const download = await api(`https://api.sketchfab.com/v3/models/${uid}/download`, true);
  const format = download.glb ? 'glb' : 'gltf';
  const file = download[format];
  console.log(`[${name}] ${info.name} by ${info.user?.displayName} (${licence}), ${info.faceCount} faces, ${format} ${mb(file.size)}`);
  if (dry) continue;

  const raw = path.join(OUT, 'raw', name);
  await fs.mkdir(raw, { recursive: true });
  const archive = path.join(raw, `${name}.${format === 'glb' ? 'glb' : 'zip'}`);
  if (!(await exists(archive))) {
    const r = await fetch(file.url); // Signed link: no token is sent with it.
    if (!r.ok) throw new Error(`[${name}] download failed ${r.status}`);
    await fs.writeFile(archive, Buffer.from(await r.arrayBuffer()));
  }
  let scene = archive;
  if (format === 'gltf') {
    const unpacked = path.join(raw, 'gltf');
    if (!(await exists(unpacked))) execFileSync('unzip', ['-q', '-o', archive, '-d', unpacked]);
    const found = (await fs.readdir(unpacked, { recursive: true })).find((f) => f.endsWith('.gltf'));
    if (!found) throw new Error(`[${name}] no .gltf inside the archive`);
    scene = path.join(unpacked, found);
  }
  const doc = await io.read(scene);
  await io.write(path.join(OUT, `${name}.glb`), doc);
  const root = doc.getRoot();
  const faces = root.listMeshes().reduce((a, m) => a + m.listPrimitives().reduce((b, p) => b + (p.getIndices()?.getCount() ?? p.getAttribute('POSITION').getCount()) / 3, 0), 0);
  const textures = root.listTextures().map((t) => `${t.getMimeType()} ${t.getSize()?.join('x') ?? '?'}`);
  const materials = root.listMaterials().map((m) => {
    const slots = ['BaseColor', 'Normal', 'MetallicRoughness', 'Occlusion', 'Emissive'].filter((s) => m[`get${s}Texture`]?.());
    return `${m.getName() || '(unnamed)'} [${slots.join(', ') || 'no maps'}]`;
  });
  const credit = { title: info.name, author: info.user?.displayName, username: info.user?.username, licence, url: info.viewerUrl, uid, use, faces, downloaded: new Date().toISOString().slice(0, 10) };
  await fs.writeFile(path.join(OUT, `${name}.json`), JSON.stringify(credit, null, 2));
  console.log(`  -> ${OUT}/${name}.glb: ${faces} faces, ${root.listMeshes().length} meshes, materials ${materials.join('; ')}, textures ${textures.join(', ') || 'none'}`);
}
