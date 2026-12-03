import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { textureCompress,dedup,prune,weld,simplify,meshopt } from '@gltf-transform/functions';
import { MeshoptSimplifier,MeshoptEncoder,MeshoptDecoder } from 'meshoptimizer';
import sharp from 'sharp';
import fs from 'node:fs/promises';
await MeshoptEncoder.ready;await MeshoptDecoder.ready;
const io=new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({'meshopt.encoder':MeshoptEncoder,'meshopt.decoder':MeshoptDecoder});
// Cherubs and the veiled niche figure are fitted scans (scripts/fetch-sketchfab.mjs, scripts/fit-scan.mjs).
// Props are Poly Haven models prepared by scripts/fetch-polyhaven.mjs and scripts/prep-props.mjs.
// The fourth value caps texture size: small props seen from a metre or more do not need 2K maps.
const props=[['grandfather-clock'],['gothic-cabinet'],['gothic-commode'],['gothic-chair',1024],['lantern',1024],['candleholders',512],['encyclopedias',1024],['candle-lantern',1024]].map(([name,size=2048])=>[`props/${name}`,`prop-${name}`,1,size]);
const models=[['angel-poses','angel-game',1],['pew','pew-game',.35],['scans/cherub-mourning','cherub-mourning',1],['scans/cherub-silence','cherub-silence',1],['scans/veiled','veiled',1],['scans/arms','hands',1,1024],['ambrose','ambrose',1],['oilcan','oilcan',1],...props];
const selected=process.argv.slice(2);
if(selected.some(name=>!models.some(([source])=>source===name)))throw new Error(`Choose from ${models.map(([source])=>source).join(', ')}, or omit arguments to optimize all.`);
for(const [source,target,ratio,size=2048]of models.filter(([source])=>!selected.length||selected.includes(source))){
  const doc=await io.read(`assets/source/${source}.glb`);
  const count=()=>doc.getRoot().listMeshes().reduce((a,m)=>a+m.listPrimitives().reduce((b,p)=>b+(p.getIndices()?.getCount()??p.getAttribute('POSITION').getCount())/3,0),0);
  const before=count();
  await doc.transform(dedup(),weld());
  if(ratio<1)await doc.transform(simplify({simplifier:MeshoptSimplifier,ratio,error:.0015}));
  await doc.transform(textureCompress({encoder:sharp,targetFormat:'webp',resize:[size,size],quality:94,effort:70}),prune(),meshopt({encoder:MeshoptEncoder,level:'high'}));
  await io.write(`public/assets/${target}.glb`,doc);
  console.log(source,{trianglesBefore:before,trianglesAfter:count(),bytes:(await fs.stat(`public/assets/${target}.glb`)).size});
}
