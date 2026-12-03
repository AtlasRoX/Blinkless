// Prepares the Poly Haven props (scripts/fetch-polyhaven.mjs) for the chapel:
//
//   - the longcase clock is stopped at 3:17, the minute the chapel's clocks
//     stopped on 17 April 1889 (STORY.md); the hands turn about their pivots
//     at the dial centre, in the dial plane (local XY, front facing +Z);
//   - the Gothic cabinet's doors are closed;
//   - the spare candelabra lose their modelled flames (they stand unlit);
//   - glass exported as rough metal becomes clear glass, and brass loses a
//     transmission extension that would cost the renderer an extra pass.
//
//   node scripts/prep-props.mjs
//
// Writes assets/source/props/<name>.glb for scripts/optimize-models.mjs.
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { prune } from '@gltf-transform/functions';
import fs from 'node:fs/promises';

const HOURS = 3, MINUTES = 17;
const PROPS = {
  'grandfather-clock': 'vintage_grandfather_clock_01',
  'gothic-cabinet': 'GothicCabinet_01',
  'gothic-commode': 'GothicCommode_01',
  'gothic-chair': 'WoodenChair_01',
  lantern: 'Lantern_01',
  candleholders: 'brass_candleholders',
  encyclopedias: 'book_encyclopedia_set_01',
  'candle-lantern': 'wooden_lantern_01',
};
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
await fs.mkdir('assets/source/props', { recursive: true });

for (const [name, id] of Object.entries(PROPS)) {
  const doc = await io.read(`assets/source/polyhaven/${id}.glb`);
  const root = doc.getRoot();
  for (const node of root.listNodes()) {
    const n = node.getName();
    // Clock hands: clockwise angle from twelve o'clock, as seen from the front.
    const hand = n.endsWith('MinuteHand') ? MINUTES / 60 : n.endsWith('HourHand') ? (HOURS + MINUTES / 60) / 12 : null;
    if (hand !== null) {
      let tip = [0, 1], far = 0;
      for (const p of node.getMesh().listPrimitives()) {
        const a = p.getAttribute('POSITION').getArray();
        for (let i = 0; i < a.length; i += 3) { const d = Math.hypot(a[i], a[i + 1]); if (d > far) { far = d; tip = [a[i], a[i + 1]]; } }
      }
      const turn = -(hand * 2 * Math.PI - Math.atan2(tip[0], tip[1])); // clockwise is negative about +Z
      node.setRotation([0, 0, Math.sin(turn / 2), Math.cos(turn / 2)]);
    }
    if (/_door\d+$/.test(n)) node.setRotation([0, 0, 0, 1]);
  }
  for (const mesh of root.listMeshes()) for (const prim of mesh.listPrimitives()) {
    if (/flame/i.test(prim.getMaterial()?.getName() ?? '')) { mesh.removePrimitive(prim); prim.dispose(); }
  }
  for (const material of root.listMaterials()) {
    if (/glass/i.test(material.getName())) material.setMetallicFactor(0).setRoughnessFactor(0.06).setBaseColorFactor([1, 1, 1, 0.22]).setAlphaMode('BLEND');
    else material.listExtensions().filter((e) => e.extensionName === 'KHR_materials_transmission').forEach((e) => e.dispose());
  }
  await doc.transform(prune());
  await io.write(`assets/source/props/${name}.glb`, doc);
  console.log(`props/${name}: ${root.listMeshes().length} meshes, ${root.listMaterials().length} materials`);
}
