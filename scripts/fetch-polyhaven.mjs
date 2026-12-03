// Downloads CC0 props from Poly Haven (no account or key needed).
//
//   node scripts/fetch-polyhaven.mjs [id ...]
//
// The original glTF (with its textures) is kept in assets/source/polyhaven/<id>/,
// a single-file copy is written to assets/source/polyhaven/<id>.glb, and
// <id>.json records the title, authors, licence and link for ASSET_CREDITS.md.
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import fs from 'node:fs/promises';
import path from 'node:path';

export const PROPS = {
  vintage_grandfather_clock_01: '2k', // the archive clock, stopped at 3:17
  GothicCabinet_01: '2k',             // sacristy vestment press
  GothicCommode_01: '2k',             // sacristy chest of drawers
  WoodenChair_01: '2k',               // sacristy chair
  Lantern_01: '1k',                   // hurricane lantern
  brass_candleholders: '1k',          // spare altar brass
  book_encyclopedia_set_01: '1k',     // archive shelves
  wooden_lantern_01: '1k',            // the Sepulchre light behind the altar (Chapter IV)
};
const OUT = 'assets/source/polyhaven';
const headers = { 'User-Agent': 'asset-fetch/1.0' };
const ids = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(PROPS);
if (ids.some((id) => !PROPS[id])) throw new Error(`Choose from: ${Object.keys(PROPS).join(', ')}`);

const json = async (url) => { const r = await fetch(url, { headers }); if (!r.ok) throw new Error(`Poly Haven ${r.status} for ${url}`); return r.json(); };
const save = async (url, file) => {
  if (await fs.stat(file).then(() => true, () => false)) return;
  const r = await fetch(url, { headers }); if (!r.ok) throw new Error(`Download ${r.status} for ${url}`);
  await fs.mkdir(path.dirname(file), { recursive: true });
  await fs.writeFile(file, Buffer.from(await r.arrayBuffer()));
};
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
for (const id of ids) {
  const res = PROPS[id];
  const [info, files] = await Promise.all([json(`https://api.polyhaven.com/info/${id}`), json(`https://api.polyhaven.com/files/${id}`)]);
  const entry = files.gltf?.[res]?.gltf;
  if (!entry) throw new Error(`${id}: no ${res} glTF`);
  const dir = path.join(OUT, id);
  const main = path.join(dir, path.basename(new URL(entry.url).pathname));
  await save(entry.url, main);
  for (const [rel, file] of Object.entries(entry.include ?? {})) {
    const target = path.resolve(dir, rel);
    if (!target.startsWith(path.resolve(dir) + path.sep)) throw new Error(`${id}: unsafe path ${rel}`);
    await save(file.url, target);
  }
  const doc = await io.read(main);
  await io.write(path.join(OUT, `${id}.glb`), doc);
  const credit = { title: info.name, authors: Object.keys(info.authors ?? {}), licence: 'CC0', url: `https://polyhaven.com/a/${id}`, resolution: res, downloaded: new Date().toISOString().slice(0, 10) };
  await fs.writeFile(path.join(OUT, `${id}.json`), JSON.stringify(credit, null, 2));
  const root = doc.getRoot();
  const faces = root.listMeshes().reduce((a, m) => a + m.listPrimitives().reduce((b, p) => b + (p.getIndices()?.getCount() ?? p.getAttribute('POSITION').getCount()) / 3, 0), 0);
  console.log(`${id}: ${info.name} by ${credit.authors.join(', ')} (CC0), ${faces} faces, nodes: ${root.listNodes().map((n) => n.getName()).join(', ')}`);
}
