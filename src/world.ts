import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { mergeTracked } from './merge';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { createPowerCabinet } from './power-cabinet';
import { nameMaterials } from './tuning';
import { candleStrength,relightStrength } from './horror';
import { weather, softDot } from './cinematic';
import { onFloors,CRYPT_DOOR,TOWER_DOOR } from './levels';
import { buildAnnex,inscribe } from './annex';

/** A solid footprint, from y0 (default the nave floor) up to h. */
export type Obstacle = { x:number; z:number; w:number; d:number; h:number; y0?:number };
export type Station = { id:'power'|'key'|'gate'|'note'|'oil'|'book'|'light'|'windlass'|'lamp'|'rail'|'sign'|'photo'|'cards'|'jar'|'letter'|'cylinder'|'bell'|'movement'|'portrait'; position:THREE.Vector3; object:THREE.Object3D; label:string };
export const obstacles:Obstacle[]=[];
// Opaque inner volumes, separate from the generous navigation colliders.
export const sightBlockers:THREE.Box3[]=[];
/** How far the windlass lowers the sanctuary lamp, in metres. */
export const LAMP_DROP=1.85;
export function insideFloor(x:number,z:number,r=0){
  return (Math.abs(x)<7.65-r && Math.abs(z)<15.6-r)||
    (x>7-r && x<13.6-r && z>-10.6+r && z<-3.4-r)||
    (x< -7+r && x> -13.6+r && z>3.4+r && z<10.6-r)||
    // The watch-house, opposite the sacristy.
    (x< -7+r && x> -13.6+r && z>-10.6+r && z<-3.4-r)||
    // The crypt and the tower (src/levels.ts).
    onFloors(x,z,r);
}
export function canStand(x:number,z:number,r=.25){
  if(!insideFloor(x,z,r))return false;
  return !obstacles.some(b=>Math.abs(x-b.x)<b.w/2+r&&Math.abs(z-b.z)<b.d/2+r);
}
export function segmentBlocked(a:THREE.Vector3,b:THREE.Vector3){
  const dx=b.x-a.x,dy=b.y-a.y,dz=b.z-a.z;
  for(const o of obstacles){
    let lo=0,hi=1;
    const p=[a.x,a.y,a.z],d=[dx,dy,dz],min=[o.x-o.w/2,o.y0??0,o.z-o.d/2],max=[o.x+o.w/2,o.h,o.z+o.d/2];
    for(let k=0;k<3;k++){
      if(Math.abs(d[k])<1e-8){if(p[k]<min[k]||p[k]>max[k]){hi=-1;break;}}
      else{let t1=(min[k]-p[k])/d[k],t2=(max[k]-p[k])/d[k];if(t1>t2)[t1,t2]=[t2,t1];lo=Math.max(lo,t1);hi=Math.min(hi,t2);}
    }
    if(hi>=lo&&hi>.002&&lo<.98)return true;
  }
  return false;
}
export function random(seed=813){return ()=>{seed|=0;seed=seed+0x6D2B79F5|0;let t=Math.imul(seed^seed>>>15,1|seed);t=t+Math.imul(t^t>>>7,61|t)^t;return ((t^t>>>14)>>>0)/4294967296;};}

export async function makeWorld(scene:THREE.Scene,onProgress:(label:string)=>void){
  sightBlockers.length=0;
  const rng=random(),loader=new THREE.TextureLoader();
  async function material(name:string,color:number,roughness:number,scale:number){
    const [map,normalMap,roughnessMap]=await Promise.all(['basecolor','normal','roughness'].map(type=>loader.loadAsync(`/assets/${name}-${type}.webp`).catch(()=>null)));
    for(const t of [map,normalMap,roughnessMap])if(t){t.wrapS=t.wrapT=THREE.RepeatWrapping;t.repeat.set(scale,scale);t.anisotropy=8;}
    if(map)map.colorSpace=THREE.SRGBColorSpace;
    return new THREE.MeshStandardMaterial({color,map,normalMap,roughnessMap,roughness,normalScale:new THREE.Vector2(.55,.55)});
  }
  onProgress('Dressing the chapel');
  // The veiled figure in the reredos niches is a photogrammetry scan (CC BY, see ASSET_CREDITS.md).
  const veiledScan=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync('/assets/veiled.glb').then(g=>g.scene,()=>null);
  const [stone,floor,wood]=await Promise.all([material('limestone',0x99978b,.93,.35),material('floor',0x737c7b,.7,.35),material('wood',0x666057,.88,.4)]);
  const trim=stone.clone();trim.color.set(0xaaa799);trim.normalScale.set(.25,.25);
  const darkStone=stone.clone();darkStone.color.set(0x646f71);
  // Weathering: grime breaks texture tiling, damp rises from the flagstones,
  // and water pools in the floor so candlelight has something to catch.
  stone.normalScale.set(.85,.85);darkStone.normalScale.set(.85,.85);
  weather(stone,{grime:.45,dampHeight:1.15,moss:.55});weather(darkStone,{grime:.5,dampHeight:1.15,moss:.55});weather(trim,{grime:.32,dampHeight:.8,moss:.3});
  weather(floor,{grime:.38,puddles:1});weather(wood,{grime:.3});
  const metal=new THREE.MeshStandardMaterial({color:0x252a27,metalness:.8,roughness:.46});
  const brass=new THREE.MeshStandardMaterial({color:0x80704d,metalness:.8,roughness:.48});
  const black=new THREE.MeshStandardMaterial({color:0x141918,roughness:1});
  const wax=new THREE.MeshStandardMaterial({color:0xbcb18c,roughness:.94});
  const ceiling=new THREE.MeshStandardMaterial({color:0x222e31,roughness:1,map:stone.map,normalMap:stone.normalMap});
  nameMaterials('world',{stone,floor,wood,trim,darkStone,metal,brass,black,wax,ceiling});
  const batches=new Map<THREE.Material,THREE.BufferGeometry[]>();
  // While set, add() collects into this batch instead (for detail that must move, like the lamp).
  let into:Map<THREE.Material,THREE.BufferGeometry[]>|null=null;
  const temp=new THREE.Object3D();
  function add(g:THREE.BufferGeometry,m:THREE.Material,x=0,y=0,z=0,rx=0,ry=0,rz=0){temp.position.set(x,y,z);temp.rotation.set(rx,ry,rz);temp.scale.set(1,1,1);temp.updateMatrix();g.applyMatrix4(temp.matrix);const target=into??batches;if(!target.has(m))target.set(m,[]);target.get(m)!.push(g);}
  /** Merge a collected batch into one mesh per material inside a group. */
  function groupFrom(parts:Map<THREE.Material,THREE.BufferGeometry[]>,group=new THREE.Group()){
    for(const [m,geoms]of parts){const geometry=mergeTracked(geoms);if(!geometry)continue;const mesh=new THREE.Mesh(geometry,m);mesh.castShadow=true;mesh.receiveShadow=true;group.add(mesh);geoms.forEach(g=>g.dispose());}
    return group;
  }
  function box(w:number,h:number,d:number,x:number,y:number,z:number,m:THREE.Material=stone,solid=false,ry=0){
    const g=new THREE.BoxGeometry(w,h,d);const uv=g.attributes.uv,p=g.attributes.position,n=g.attributes.normal;
    for(let i=0;i<uv.count;i++){const nx=Math.abs(n.getX(i)),ny=Math.abs(n.getY(i));uv.setXY(i,nx>.5?p.getZ(i):p.getX(i),ny>.5?p.getZ(i):p.getY(i));}
    add(g,m,x,y,z,0,ry);if(solid){
      // Below the nave floor (the crypt) a wall's footprint starts where the wall does.
      obstacles.push({x,z,w,d,h:y+h/2,...(y-h/2< -.5?{y0:y-h/2}:{})});
      if(ry===0)sightBlockers.push(new THREE.Box3(new THREE.Vector3(x-w/2,y-h/2,z-d/2),new THREE.Vector3(x+w/2,y+h/2,z+d/2)).expandByScalar(-.005));
    }
  }
  function cylinder(r:number,rt:number,h:number,x:number,y:number,z:number,m=trim,segments=12){add(new THREE.CylinderGeometry(rt,r,h,segments),m,x,y,z);}
  function line(points:THREE.Vector3[],radius:number,m:THREE.Material=trim){add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points),Math.max(12,points.length*3),radius,6,false),m);}
  function archPoints(cx:number,z:number,w:number,spring:number,rise:number,axis='x'){
    const pts:THREE.Vector3[]=[];
    for(let i=0;i<=32;i++){const t=i/32,x=-w/2+w*t;const y=spring+rise*Math.sin(Math.PI*t)**.73;pts.push(axis==='x'?new THREE.Vector3(cx+x,y,z):new THREE.Vector3(cx,y,z+x));}return pts;
  }
  function arch(cx:number,z:number,w:number,spring:number,rise:number,axis='x',thickness=.12){line(archPoints(cx,z,w,spring,rise,axis),thickness);}
  function plaque(text:string,w:number,h:number,x:number,y:number,z:number,rotation=0){
    const c=document.createElement('canvas');c.width=1024;c.height=512;const ctx=c.getContext('2d')!;
    ctx.fillStyle='#262d2c';ctx.fillRect(0,0,1024,512);ctx.strokeStyle='#a49774';ctx.lineWidth=3;ctx.strokeRect(25,25,974,462);ctx.textAlign='center';ctx.fillStyle='#b5ae98';ctx.font='42px Georgia';
    text.split('\n').forEach((l,i,a)=>ctx.fillText(l,512,256+(i-(a.length-1)/2)*65));
    const tex=new THREE.CanvasTexture(c);tex.colorSpace=THREE.SRGBColorSpace;
    const mesh=new THREE.Mesh(new THREE.PlaneGeometry(w,h),new THREE.MeshStandardMaterial({name:'world.plaque',map:tex,roughness:.7,metalness:.2}));mesh.position.set(x,y,z);mesh.rotation.y=rotation;scene.add(mesh);return mesh;
  }
  // Continuous floor and stepped sanctuary.
  box(15.5,.25,31.5,0,-.14,0,floor);
  box(6,.25,7.3,10.6,-.14,-7,floor);box(6,.25,7.3,-10.6,-.14,7,floor);box(6,.25,7.3,-10.6,-.14,-7,floor);
  // Nave outer walls, leaving actual doorways to the side rooms: the sacristy to the
  // south, the archive and the watch-house to the north.
  for(const side of [-1,1]){
    const doors=side===1?[-7]:[-7,7];
    const edges=[-16,...doors.flatMap(d=>[d-1.5,d+1.5]),16];
    for(let i=0;i<edges.length;i+=2)box(.5,10,edges[i+1]-edges[i],side*7.9,5,(edges[i]+edges[i+1])/2,stone,true);
    for(const doorZ of doors){
      box(.5,7,3,side*7.9,6.5,doorZ,stone);
      arch(side*7.58,doorZ,3,2.1,1.8,'z',.15);
      for(const zz of [doorZ-1.6,doorZ+1.6]){box(.3,3,.3,side*7.55,1.5,zz,trim);}
    }
    // Low wall courses stop at the jambs instead of bridging the walkways.
    for(const y of [.2,.65,4.2,6.8,9.5]){
      const trimSpans:[number,number][]=[];
      if(y<3)for(let i=0;i<edges.length;i+=2)trimSpans.push([Math.max(-15.75,edges[i]),Math.min(15.75,edges[i+1])]);else trimSpans.push([-15.75,15.75]);
      for(const [a,b]of trimSpans)box(.3,.13,b-a,side*7.56,y,(a+b)/2,trim);
    }
  }
  // The east wall keeps a low door at its north end: the crypt stair (src/levels.ts).
  {const {x0,x1}=CRYPT_DOOR;box(x0+8,11,.6,(x0-8)/2,5.5,-16,stone,true);box(8-x1,11,.6,(x1+8)/2,5.5,-16,stone,true);box(x1-x0,11-2.5,.6,(x0+x1)/2,2.5+(11-2.5)/2,-16,stone);}
  // The west wall: the tower door at its north end, and above the gate an opening
  // from the ringing gallery that looks down the whole nave.
  {const {x0,x1}=TOWER_DOOR;box(x0+8.15,10,.5,(x0-8.15)/2,5,16,stone,true);box(-1.65-x1,10,.5,(x1-1.65)/2,5,16,stone,true);box(x1-x0,10-2.5,.5,(x0+x1)/2,2.5+(10-2.5)/2,16,stone);}
  box(6.5,10,.5,4.9,5,16,stone,true);box(3.4,2.45,.5,0,4+2.45/2,16,stone);box(3.4,1.4,.5,0,9.3,16,stone);
  // Side rooms: coherent closed envelopes.
  for(const [s,z] of [[1,-7],[-1,7],[-1,-7]]){
    box(.4,4.8,7.6,s*13.8,2.4,z,stone,true);
    box(6.2,4.8,.4,s*10.8,2.4,z-3.8,stone,true);box(6.2,4.8,.4,s*10.8,2.4,z+3.8,stone,true);
    box(6.2,.3,7.6,s*10.8,4.8,z,ceiling);
    for(const zz of [z-3.5,z+3.5])box(6,.16,.15,s*10.8,3.8,zz,trim);
  }
  // Bundled Gothic columns, plinths, capitals and longitudinal arcades.
  const bays=[-12,-6,0,6,12];
  for(const x of [-4.7,4.7])for(const z of bays){
    box(1.0,.2,1.0,x,.1,z,trim,true);box(.8,.18,.8,x,.29,z,trim);
    cylinder(.32,.29,5.6,x,3.1,z,trim,16);
    for(let i=0;i<8;i++){const a=i*Math.PI/4;cylinder(.085,.08,5.45,x+Math.cos(a)*.29,3.1,z+Math.sin(a)*.29);}
    for(const [y,r,h] of [[.45,.39,.12],[5.65,.38,.13],[5.8,.48,.18],[6,.52,.16]] as number[][])cylinder(r,r,h,x,y,z);
    obstacles.push({x,z,w:.85,d:.85,h:6.1});
    // This square stays inside the narrowest part of the round stone shaft.
    sightBlockers.push(new THREE.Box3(new THREE.Vector3(x-.2,.3,z-.2),new THREE.Vector3(x+.2,5.9,z+.2)));
    arch(0,z,9.4,5.9,4.3,'x',.14);arch(0,z+.21,9.4,5.9,4.3,'x',.07);
    for(const s of [-1,1])line([new THREE.Vector3(x,5.9,z),new THREE.Vector3(x+s*.12,7.1,z+1),new THREE.Vector3(0,10.1,z+3)],.08,trim);
  }
  for(const x of [-4.7,4.7])for(let i=0;i<bays.length-1;i++){
    const z=(bays[i]+bays[i+1])/2;arch(x,z,6,5.85,2.4,'z',.15);
    box(.35,1.25,6,x,8.95,z,darkStone);
    for(let k=0;k<5;k++){const zz=z-2.4+k*1.2;arch(x,zz,.86,8.2,.55,'z',.06);cylinder(.05,.05,.8,x,7.85,zz-.48);}
  }
  // Barrel vault, ridged cross sections, lateral aisle roofs.
  const positions:number[]=[],uvs:number[]=[],indices:number[]=[];
  for(let j=0;j<2;j++)for(let i=0;i<=48;i++){const t=i/48;positions.push(-4.7+9.4*t,5.95+4.3*Math.sin(Math.PI*t)**.73,-15.8+j*31.6);uvs.push(t*4,j*12);}
  for(let i=0;i<48;i++){indices.push(i,i+49,i+1,i+1,i+49,i+50);}
  const vault=new THREE.BufferGeometry();vault.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));vault.setAttribute('uv',new THREE.Float32BufferAttribute(uvs,2));vault.setIndex(indices);vault.computeVertexNormals();ceiling.side=THREE.DoubleSide;add(vault,ceiling);
  for(const x of [-6.3,6.3])box(3.2,.2,32,x,6.5,0,ceiling);
  line([new THREE.Vector3(0,10.18,-16),new THREE.Vector3(0,10.18,0),new THREE.Vector3(0,10.18,16)],.09);
  // Deep pointed window recesses and tracery.
  const paneCanvas=document.createElement('canvas');paneCanvas.width=256;paneCanvas.height=512;const pc=paneCanvas.getContext('2d')!;pc.fillStyle='#536b76';pc.fillRect(0,0,256,512);
  for(let row=-1;row<17;row++)for(let col=-1;col<7;col++){
    const x=col*48+(row%2)*24,y=row*36;pc.beginPath();pc.moveTo(x,y-36);pc.lineTo(x+24,y);pc.lineTo(x,y+36);pc.lineTo(x-24,y);pc.closePath();pc.fillStyle=['#556c78','#66797c','#465d69','#797d70'][Math.floor(rng()*4)];pc.fill();pc.strokeStyle='#1b292e';pc.lineWidth=2;pc.stroke();
  }
  for(let i=0;i<2500;i++){pc.fillStyle=`rgba(15,25,28,${rng()*.15})`;pc.fillRect(rng()*256,rng()*512,1+rng()*3,1+rng()*4);}
  const paneTex=new THREE.CanvasTexture(paneCanvas);paneTex.colorSpace=THREE.SRGBColorSpace;
  const windowMat=new THREE.MeshStandardMaterial({name:'world.window',map:paneTex,emissiveMap:paneTex,emissive:0x8ca6bb,emissiveIntensity:.6,roughness:.35,metalness:.2,side:THREE.DoubleSide});
  for(const side of [-1,1])for(const z of [-12,-1,11]){
    box(.07,3.4,1.9,side*7.61,3.6,z,black);
    const shape=new THREE.Shape();shape.moveTo(-.8,-1.4);shape.lineTo(.8,-1.4);shape.lineTo(.8,1.1);shape.quadraticCurveTo(.7,1.8,0,2.4);shape.quadraticCurveTo(-.7,1.8,-.8,1.1);shape.closePath();const wg=new THREE.ShapeGeometry(shape,16);const wuv=wg.attributes.uv,wp=wg.attributes.position;for(let i=0;i<wuv.count;i++)wuv.setXY(i,(wp.getX(i)+.8)/1.6,(wp.getY(i)+1.4)/3.8);add(wg,windowMat,side*7.55,3.35,z,0,-side*Math.PI/2);
    for(const offset of [-.82,0,.82])box(.12,3.2,.07,side*7.47,3.55,z+offset,trim);
    arch(side*7.45,z,1.8,4.45,1.3,'z',.11);
    box(.36,.2,2.2,side*7.5,1.95,z,trim);
    for(const y of [2.6,3.5,4.4])box(.06,.065,1.8,side*7.44,y,z,metal);
  }
  // Rose window: actual glass, leadwork, petal tracery and surrounding stone rings.
  const rose=new THREE.Group();rose.position.set(0,7.3,-15.64);scene.add(rose);
  const glassCanvas=document.createElement('canvas');glassCanvas.width=glassCanvas.height=1024;const ctx=glassCanvas.getContext('2d')!;
  ctx.fillStyle='#142b39';ctx.fillRect(0,0,1024,1024);
  const colors=['#405c6b','#9b7850','#708489','#5c697b','#9f8758','#3d5558'];
  for(let ring=0;ring<5;ring++)for(let i=0;i<36;i++){
    const a=i*Math.PI*2/36,r=ring*100;
    ctx.beginPath();ctx.arc(512,512,r+98,a,a+.168);ctx.arc(512,512,r+5,a+.168,a,true);ctx.closePath();ctx.fillStyle=colors[(i+ring*2)%colors.length];ctx.fill();ctx.strokeStyle='#172226';ctx.lineWidth=7;ctx.stroke();
  }
  const glassTex=new THREE.CanvasTexture(glassCanvas);glassTex.colorSpace=THREE.SRGBColorSpace;
  const gm=new THREE.MeshStandardMaterial({name:'world.stainedGlass',map:glassTex,emissiveMap:glassTex,emissive:0xffffff,emissiveIntensity:1.4,roughness:.4,side:THREE.DoubleSide});
  rose.add(new THREE.Mesh(new THREE.CircleGeometry(2.15,80),gm));
  for(const r of [2.17,2.28,2.42,.52]){const t=new THREE.Mesh(new THREE.TorusGeometry(r,r===2.42?.1:.065,8,80),trim);t.position.z=.035;rose.add(t);}
  for(let i=0;i<12;i++){
    const a=i*Math.PI/6;const petal=new THREE.Mesh(new THREE.TorusGeometry(.57,.05,6,40),trim);petal.scale.set(.7,1.8,1);petal.position.set(Math.sin(a)*1.28,Math.cos(a)*1.28,.04);petal.rotation.z=-a;rose.add(petal);
    const spoke=new THREE.Mesh(new THREE.BoxGeometry(.045,1.65,.08),trim);spoke.position.set(Math.sin(a)*1.3,Math.cos(a)*1.3,.07);spoke.rotation.z=-a;rose.add(spoke);
  }
  // ---- Sanctuary --------------------------------------------------------
  // A Gothic high altar: stepped marble dais, carved and gilded reredos with
  // starry niches, veiled statues and a crucifix in glory, altar frontal,
  // six candlesticks, tabernacle, communion rail, Tenebrae hearses and a red
  // sanctuary lamp. Crimson is the single accent; everything else is stone,
  // gold and moonlight. Built after `candle()` so its flames share the batch.
  function buildSanctuary(){
    const canvasTexture=(w:number,h:number,draw:(c:CanvasRenderingContext2D)=>void,repeat=false)=>{
      const c=document.createElement('canvas');c.width=w;c.height=h;draw(c.getContext('2d')!);
      const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=8;if(repeat)t.wrapS=t.wrapT=THREE.RepeatWrapping;return t;
    };
    const speckle=(c:CanvasRenderingContext2D,w:number,h:number,n:number,dark:string,light:string)=>{for(let i=0;i<n;i++){c.fillStyle=rng()>.5?dark:light;c.fillRect(rng()*w,rng()*h,1+rng()*3,1+rng()*3);}};
    const gilt=new THREE.MeshStandardMaterial({color:0xc39a55,metalness:1,roughness:.34,emissive:0x1d1307});
    const marble=new THREE.MeshStandardMaterial({color:0xc2baa9,roughness:.42,map:stone.map,normalMap:stone.normalMap,normalScale:new THREE.Vector2(.18,.18)});
    const linen=new THREE.MeshStandardMaterial({color:0xcfc8b6,roughness:.96});
    const shroud=new THREE.MeshStandardMaterial({color:0x58564f,roughness:.97});
    const bronze=new THREE.MeshStandardMaterial({color:0x5e4a2e,metalness:.85,roughness:.52});
    const iron=new THREE.MeshStandardMaterial({color:0x1e2220,metalness:.75,roughness:.55});
    const nicheSky=new THREE.MeshStandardMaterial({roughness:.85,map:canvasTexture(256,256,c=>{
      const g=c.createLinearGradient(0,0,0,256);g.addColorStop(0,'#141c33');g.addColorStop(1,'#0d1322');c.fillStyle=g;c.fillRect(0,0,256,256);
      speckle(c,256,256,1400,'rgba(5,8,14,.25)','rgba(60,70,95,.08)');
      c.fillStyle='#b28c4c';for(const [x,y] of [[40,46],[170,28],[110,120],[220,150],[52,196],[160,226]]){c.save();c.translate(x,y);for(let i=0;i<8;i++){c.rotate(Math.PI/4);c.fillRect(-1,0,2,i%2?6:11);}c.restore();}
    },true)});
    const frontal=new THREE.MeshStandardMaterial({roughness:.9,map:canvasTexture(1024,384,c=>{
      const g=c.createLinearGradient(0,0,0,384);g.addColorStop(0,'#4a0c0e');g.addColorStop(.5,'#5e1215');g.addColorStop(1,'#3a0a0c');c.fillStyle=g;c.fillRect(0,0,1024,384);
      speckle(c,1024,384,9000,'rgba(20,0,2,.18)','rgba(140,40,40,.06)');
      const gold='#b8914f';c.fillStyle=gold;
      for(const x of [190,834]){c.fillRect(x-38,0,76,384);c.fillStyle='#5e1215';for(let y=12;y<384;y+=40){c.beginPath();c.moveTo(x,y);c.lineTo(x+22,y+18);c.lineTo(x,y+36);c.lineTo(x-22,y+18);c.fill();}c.fillStyle=gold;}
      c.fillRect(0,10,1024,10);c.fillRect(0,330,1024,8);
      for(let x=0;x<1024;x+=9)c.fillRect(x,342,4,30+rng()*10);
      c.strokeStyle=gold;c.lineWidth=7;c.beginPath();for(let i=0;i<4;i++){const a=i*Math.PI/2;c.arc(512+Math.cos(a)*44,172+Math.sin(a)*44,52,a-1.9,a+1.9);}c.stroke();
      c.fillRect(500,92,24,160);c.fillRect(452,148,120,24);
      for(let i=0;i<40;i++){c.fillStyle=`rgba(15,3,3,${.2+rng()*.3})`;c.beginPath();c.arc(rng()*1024,rng()*384,2+rng()*7,0,7);c.fill();}
    })});
    const inscription=new THREE.MeshStandardMaterial({roughness:.6,metalness:.3,map:canvasTexture(2048,128,c=>{
      c.fillStyle='#1c2120';c.fillRect(0,0,2048,128);speckle(c,2048,128,6000,'rgba(0,0,0,.25)','rgba(120,120,110,.05)');
      c.strokeStyle='#9c7f4a';c.lineWidth=4;c.strokeRect(10,10,2028,108);
      c.fillStyle='#c09a58';c.font='600 76px "Cormorant Garamond", Georgia, serif';c.textAlign='center';c.textBaseline='middle';
      c.fillText('✠  I N   S I L E N T I O   V I G I L A M U S  ✠',1024,68);
    })});
    const carpet=new THREE.MeshStandardMaterial({roughness:1,map:canvasTexture(256,2048,c=>{
      c.fillStyle='#3d0b0d';c.fillRect(0,0,256,2048);
      const wear=c.createLinearGradient(0,0,256,0);wear.addColorStop(0,'rgba(0,0,0,0)');wear.addColorStop(.5,'rgba(90,60,50,.28)');wear.addColorStop(1,'rgba(0,0,0,0)');c.fillStyle=wear;c.fillRect(0,0,256,2048);
      c.fillStyle='#7d6233';c.fillRect(8,0,10,2048);c.fillRect(238,0,10,2048);c.fillStyle='#5a1417';c.fillRect(24,0,6,2048);c.fillRect(226,0,6,2048);
      c.fillStyle='rgba(125,98,51,.55)';for(let y=60;y<2048;y+=180){c.beginPath();c.moveTo(128,y);c.lineTo(160,y+40);c.lineTo(128,y+80);c.lineTo(96,y+40);c.closePath();c.fill();}
      speckle(c,256,2048,16000,'rgba(10,2,2,.3)','rgba(150,110,90,.07)');
    })});
    carpet.map!.wrapT=THREE.RepeatWrapping;carpet.map!.repeat.set(1,2.4);
    const redGlass=new THREE.MeshStandardMaterial({color:0x3a0503,emissive:0xc4140a,emissiveIntensity:1.6,roughness:.18,transparent:true,opacity:.92});
    nameMaterials('sanctuary',{gilt,marble,linen,shroud,bronze,iron,nicheSky,frontal,inscription,carpet,redGlass});
    weather(marble,{grime:.42,dampHeight:.5});weather(gilt,{grime:.22});weather(shroud,{grime:.35,dampHeight:.9,moss:.25});

    const v=(x:number,y:number,z:number)=>new THREE.Vector3(x,y,z);
    /** Equilateral pointed arch from springer to springer, in local 2D (x across, y up). */
    const pointed=(w:number,rise=1,steps=10)=>{const r=w/2,pts:THREE.Vector2[]=[];
      for(let i=0;i<=steps;i++){const a=Math.PI-Math.PI/3*i/steps;pts.push(new THREE.Vector2(r+w*Math.cos(a),w*Math.sin(a)*rise));}
      for(let i=1;i<=steps;i++){const a=Math.PI/3-Math.PI/3*i/steps;pts.push(new THREE.Vector2(-r+w*Math.cos(a),w*Math.sin(a)*rise));}
      return pts;};
    const archTube=(cx:number,spring:number,z:number,w:number,rise:number,radius:number,m:THREE.Material)=>line(pointed(w,rise).map(p=>v(cx+p.x,spring+p.y,z)),radius,m);
    const shapeFrom=(pts:THREE.Vector2[])=>new THREE.Shape(pts);
    const extrude=(shape:THREE.Shape,depth:number)=>mergeVertices(new THREE.ExtrudeGeometry(shape,{depth,bevelEnabled:false,curveSegments:8}));
    const coneAt=(r:number,h:number,x:number,y:number,z:number,m:THREE.Material,sides=4)=>add(new THREE.ConeGeometry(r,h,sides),m,x,y,z,0,sides===4?Math.PI/4:0);
    const ball=(r:number,x:number,y:number,z:number,m:THREE.Material=gilt)=>add(new THREE.SphereGeometry(r,10,8),m,x,y,z);
    const finial=(x:number,y:number,z:number,s=1)=>{coneAt(.05*s,.16*s,x,y+.08*s,z,gilt,8);ball(.045*s,x,y+.2*s,z);for(const a of [0,Math.PI/2,Math.PI,Math.PI*1.5])ball(.025*s,x+Math.cos(a)*.05*s,y+.25*s,z+Math.sin(a)*.05*s);ball(.03*s,x,y+.3*s,z);};
    const crockets=(a:THREE.Vector3,b:THREE.Vector3,count:number,r=.03)=>{for(let i=1;i<count;i++){const p=a.clone().lerp(b,i/count);ball(r,p.x,p.y+r*.6,p.z+.02);}};

    // Dais: three marble steps with stone nosings.
    for(const [w,d,y,zc] of [[7.6,3.9,.07,-13.75],[6.4,3.3,.23,-14.05],[4.6,2.6,.39,-14.4]] as number[][]){
      box(w,.16,d,0,y,zc,marble);box(w+.04,.045,.07,0,y+.06,zc+d/2,trim);
    }
    const foot=.47;
    // Inscription cut into the riser of the first step, read on the approach.
    add(new THREE.PlaneGeometry(1.9,.12),inscription,0,.06,-11.797);

    // Altar: carved stone body with blind tracery, crimson frontal, marble mensa and linen.
    const az=-14.5;
    box(2.6,.92,.95,0,foot+.46,az,stone,true);
    add(new THREE.PlaneGeometry(2.36,.8),frontal,0,foot+.47,az+.478);
    for(const x of [-1.22,1.22])box(.08,.92,.08,x,foot+.46,az+.47,gilt);
    box(2.5,.05,.05,0,foot+.07,az+.49,gilt);box(2.5,.05,.05,0,foot+.88,az+.49,gilt);
    box(2.95,.1,1.22,0,foot+.97,az,marble);box(3.02,.05,1.28,0,foot+.93,az,trim);
    box(2.9,.012,1.12,0,foot+1.026,az,linen);
    for(const x of [-1.455,1.455])box(.012,.5,1.12,x,foot+.78,az,linen);
    box(2.9,.09,.012,0,foot+.98,az+.566,linen);

    // Gradine with tabernacle and six graded candlesticks.
    const gz=-14.98,gy=foot+1.02;
    box(2.7,.13,.3,0,gy+.065,gz,marble);box(2.2,.12,.2,0,gy+.19,gz-.04,marble);
    box(.46,.56,.34,0,gy+.41,gz+.02,bronze);box(.32,.4,.01,0,gy+.4,gz+.195,nicheSky);box(.5,.04,.38,0,gy+.7,gz+.02,gilt);
    archTube(0,gy+.45,gz+.2,.3,1,.012,gilt);
    coneAt(.36,.34,0,gy+.86,gz+.02,gilt);finial(0,gy+1.03,gz+.02,.8);
    for(const s of [-1,1])for(const [x,h] of [[.48,.62],[.8,.52],[1.1,.42]]){
      const cx=s*x,base=gy+.13;
      cylinder(.075,.05,.05,cx,base+.025,gz,gilt,10);cylinder(.016,.016,h,cx,base+h/2,gz,gilt,8);
      ball(.035,cx,base+h*.35,gz);ball(.028,cx,base+h*.7,gz);cylinder(.06,.03,.03,cx,base+h,gz,gilt,10);
      candle(cx,base+h+.015,gz,.3);
    }

    // Reredos: predella with inscription, three starry niches between pinnacled buttresses,
    // crocketed gables rising against the rose window.
    const rz=-15.45,front=-15.19,base=gy+.33;
    box(5.3,.62,.5,0,gy+.02,rz,stone);
    box(5.4,.07,.56,0,base,rz,trim);
    obstacles.push({x:0,z:rz,w:5.4,d:.55,h:6});
    // The closing prayer of Compline, cut along the predella.
    inscribe(scene,'ILLUMINA, QUAESUMUS, DOMINE, TENEBRAS NOSTRAS',4.9,.2,0,gy+.05,rz+.252,0,150);
    const niches=[{x:0,w:1.5,spring:base+1.75},{x:-1.57,w:1,spring:base+1.4},{x:1.57,w:1,spring:base+1.4}];
    for(const n of niches){
      const r=n.w/2,apex=n.spring+.866*n.w,top=apex+.16;
      const back=pointed(n.w);const outline=[new THREE.Vector2(-r,0),...back.map(p=>new THREE.Vector2(p.x,p.y+n.spring-base)),new THREE.Vector2(r,0)];
      add(new THREE.ShapeGeometry(shapeFrom(outline),12),nicheSky,n.x,base,-15.66);
      // Stone face above the arch, cut to the arch line.
      const face=[...back,new THREE.Vector2(r,top-n.spring),new THREE.Vector2(-r,top-n.spring)];
      add(extrude(shapeFrom(face),.1),stone,n.x,n.spring,front-.1);
      archTube(n.x,n.spring,front+.01,n.w,1,.04,gilt);archTube(n.x,n.spring,front-.05,n.w*.86,1.04,.018,gilt);
      // Gable with quatrefoil and crockets.
      const gh=n.w*.75,gw=n.w+.22;
      add(extrude(shapeFrom([new THREE.Vector2(-gw/2,0),new THREE.Vector2(gw/2,0),new THREE.Vector2(0,gh)]),.12),stone,n.x,top,front-.1);
      const l=v(n.x-gw/2,top,front+.03),t=v(n.x,top+gh,front+.03),rr=v(n.x+gw/2,top,front+.03);
      line([l,t],.022,gilt);line([t,rr],.022,gilt);crockets(l,t,5);crockets(t,rr,5);finial(n.x,top+gh,front-.04,n.w>1.2?1.3:1);
      const qy=top+gh*.38,qr=gh*.11;for(let i=0;i<4;i++){const a=i*Math.PI/2+Math.PI/4;add(new THREE.TorusGeometry(qr,.012,6,20),gilt,n.x+Math.cos(a)*qr*.9,qy+Math.sin(a)*qr*.9,front+.025);}
      box(n.w,.06,.36,n.x,base+.03,rz+.03,trim);
    }
    // Buttresses between niches, each ending in a crocketed pinnacle.
    for(const [x,h] of [[-.91,2.95],[.91,2.95],[-2.23,2.35],[2.23,2.35]]){
      box(.32,h,.52,x,base+h/2,rz+.02,stone);box(.36,.06,.56,x,base+h,rz+.02,trim);
      archTube(x,base+h*.45,front+.02,.18,1.6,.012,gilt);box(.003,h*.4,.01,x,base+h*.25,front+.02,gilt);
      const py=base+h+.03,ph=.85;coneAt(.2,ph,x,py+ph/2,rz+.02,stone);
      for(const s of [-1,1])crockets(v(x+s*.13,py,front+.06),v(x,py+ph,rz+.1),4,.024);
      finial(x,py+ph,rz+.02,.9);
    }
    // Crucifix in glory in the central niche.
    const cy=base+1.6,cz=-15.42;
    for(let i=0;i<28;i++){const a=i/28*Math.PI*2,L=i%2?.42:.7,r0=.26;add(new THREE.BoxGeometry(.022,L,.012),gilt,Math.cos(a)*(r0+L/2),cy+Math.sin(a)*(r0+L/2),cz-.12,0,0,a-Math.PI/2);}
    add(new THREE.TorusGeometry(.27,.02,8,48),gilt,0,cy,cz-.1);
    box(.09,1.7,.07,0,cy-.3,cz,gilt);box(.86,.09,.07,0,cy,cz,gilt);
    for(const [x,y,ax,ay] of [[0,cy+.55,0,1],[0,cy-1.15,0,-1],[.43,cy,1,0],[-.43,cy,-1,0]]){
      ball(.05,x+ax*.03,y+ay*.03,cz);ball(.038,x+ay*.05,y+ax*.05,cz);ball(.038,x-ay*.05,y-ax*.05,cz);
    }
    box(.5,.08,.2,0,base+.04,cz,gilt);
    // Veiled statues in the side niches: a scanned marble figure, its face lost
    // under the veil, mirrored so the pair turns in toward the altar. Without
    // the scan, shrouded lathe mourners with bowed heads stand in their place.
    let veiledMesh:THREE.Mesh|undefined;
    veiled?.traverse(o=>{if(!veiledMesh&&(o as THREE.Mesh).isMesh)veiledMesh=o as THREE.Mesh;});
    const veiledStone=veiledMesh?weather(new THREE.MeshStandardMaterial({name:'sanctuary.veiled',map:(veiledMesh.material as THREE.MeshStandardMaterial).map,color:0xbab3a4,roughness:.6}),{grime:.4,dampHeight:.6,moss:.2}):null;
    const profile=[[0,0],[.3,0],[.31,.05],[.27,.45],[.22,.85],[.21,1.1],[.13,1.2],[.11,1.24],[.15,1.32],[.14,1.42],[.08,1.5],[0,1.53]].map(([r,y])=>new THREE.Vector2(r,y));
    const figures:THREE.Mesh[]=[];
    for(const s of [-1,1]){
      if(veiledMesh&&veiledStone){
        // The scan faces +X; turn it to the nave, a little toward the centre line.
        const figure=new THREE.Mesh(veiledMesh.geometry,veiledStone);figure.name='Veiled figure';
        figure.position.set(s*1.57,base+.08,-15.46);figure.rotation.y=-Math.PI/2-s*.25;figure.scale.set(1.12,1.12,1.12*s);
        figure.castShadow=figure.receiveShadow=true;scene.add(figure);figures.push(figure);
      }else{
        const g=new THREE.LatheGeometry(profile,28),p=g.attributes.position;
        for(let i=0;i<p.count;i++){
          const x=p.getX(i),y=p.getY(i),z=p.getZ(i),a=Math.atan2(z,x),fold=1+.07*Math.sin(a*9+y*2)*(1-y/1.6);
          p.setXYZ(i,x*fold*.78,y,z*fold*.78+(y>1.12?(y-1.12)*.42:0));
        }
        g.computeVertexNormals();
        add(g,shroud,s*1.57,base+.08,-15.4,0,-s*.25);
      }
      box(.5,.08,.34,s*1.57,base+.04,-15.42,trim);
    }

    // Blind arcade and stone bench along the east wall either side of the reredos.
    for(const s of [-1,1]){
      // On the north side the crypt door takes the place of two arches and part of the bench.
      const benches:[number,number][]=s===1?[[2.9,7.5]]:[[-7.5,CRYPT_DOOR.x0-.1],[CRYPT_DOOR.x1+.1,-2.9]];
      for(const [a,b] of benches){box(b-a,.45,.4,(a+b)/2,.225,-15.5,trim);obstacles.push({x:(a+b)/2,z:-15.5,w:b-a,d:.4,h:.45});}
      for(let i=0;i<5;i++){
        const cx=s*(3.3+i*.9);
        if(cx>CRYPT_DOOR.x0-.4&&cx<CRYPT_DOOR.x1+.4)continue;
        box(.82,2.25,.04,cx,1.6,-15.68,darkStone);
        archTube(cx,2.0,-15.6,.84,1,.035,trim);
        cylinder(.045,.045,1.55,cx-.42,1.23,-15.6,trim,8);cylinder(.045,.045,1.55,cx+.42,1.23,-15.6,trim,8);
      }
    }

    // Communion rail with turned oak balusters and a central gate gap.
    const railZ=-11.75,bal=[[0,0],[.05,0],[.05,.06],[.03,.1],[.022,.3],[.042,.45],[.022,.6],[.03,.74],[.045,.79],[0,.8]].map(([r,y])=>new THREE.Vector2(r,y));
    for(const s of [-1,1]){
      const cx=s*2.35;
      box(2.7,.1,.26,cx,.05,railZ,trim);box(2.8,.08,.2,cx,.94,railZ,wood);box(2.7,.03,.12,cx,.995,railZ,wood);
      for(let i=0;i<14;i++)add(new THREE.LatheGeometry(bal,8),wood,cx-1.3+i*.2,.1,railZ);
      for(const x of [cx-1.38,cx+1.38])box(.16,1.0,.24,x,.5,railZ,wood);
      obstacles.push({x:cx,z:railZ,w:2.8,d:.3,h:1});
    }

    // Tenebrae hearses: triangular iron candelabra, fifteen candles each.
    for(const s of [-1,1]){
      const x=s*3.05,z=-13.05,top=.155;
      obstacles.push({x,z,w:.7,d:.6,h:2.6});
      for(let i=0;i<3;i++){const a=i*Math.PI*2/3+.5;line([v(x,top+.55,z),v(x+Math.cos(a)*.18,top+.2,z+Math.sin(a)*.18),v(x+Math.cos(a)*.3,top,z+Math.sin(a)*.3)],.018,iron);}
      cylinder(.026,.022,1.6,x,top+.8,z,iron,8);ball(.045,x,top+.6,z,iron);ball(.04,x,top+1.2,z,iron);
      const bl=v(x-.62,top+1.62,z),br=v(x+.62,top+1.62,z),ap=v(x,top+2.42,z);
      line([bl,br],.02,iron);line([bl,ap],.02,iron);line([ap,br],.02,iron);line([v(x,top+1.6,z),v(x,top+2.4,z)],.012,iron);
      for(let i=0;i<7;i++)for(const [a,b] of [[bl,ap],[br,ap]]){const p=a.clone().lerp(b,i/7);candle(p.x,p.y+.02,z,.12+i*.008);}
      candle(ap.x,ap.y+.02,z,.18);
      const l=new THREE.PointLight(0xffb469,5.5,6,2);l.userData.base=5.5;l.position.set(x,top+2.1,z+.25);scene.add(l);candleLights.push(l);
    }

    // Sanctuary lamp: a gilded Gothic lamp of ruby glass, caged in gold ribs,
    // crowned with a spiked gallery and hung from scrolled arms on real chain
    // links. A small flame burns inside; its halo and red light carry the scene.
    const lx=1.9,ly=3.3,lz=-12.7;
    const chain=(a:THREE.Vector3,b:THREE.Vector3,link=.05)=>{
      const n=Math.max(2,Math.round(a.distanceTo(b)/link)),dir=b.clone().sub(a).normalize(),q=new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,1,0),dir),m=new THREE.Matrix4();
      for(let i=0;i<n;i++){const g=new THREE.TorusGeometry(.014,.0038,4,10);g.scale(1,1.7,1);if(i%2)g.rotateY(Math.PI/2);const p=a.clone().lerp(b,(i+.5)/n);g.applyMatrix4(m.compose(p,q,new THREE.Vector3(1,1,1)));add(g,gilt);}
    };
    // The whole lamp, its arms and its chains form one group, so the windlass
    // can lower it (Chapter IV). The top chain runs on above the vault by the
    // full drop, so lowering never opens a gap at the ceiling.
    const lampParts=new Map<THREE.Material,THREE.BufferGeometry[]>();into=lampParts;
    add(new THREE.LatheGeometry([[0,-.2],[.05,-.19],[.09,-.1],[.12,.05],[.13,.2],[.14,.26],[.12,.26],[.11,.2],[0,.18]].map(([r,y])=>new THREE.Vector2(r,y)),32),redGlass,lx,ly,lz);
    // Gold cage over the glass.
    const rib=[[.055,-.2],[.098,-.1],[.128,.05],[.141,.2],[.152,.27]];
    for(let i=0;i<8;i++){const a=i*Math.PI/4;line(rib.map(([r,y])=>v(lx+Math.cos(a)*(r+.006),ly+y,lz+Math.sin(a)*(r+.006))),.0065,gilt);}
    for(const [r,y,t] of [[.135,.05,.011],[.158,.27,.016],[.07,-.19,.012]])add(new THREE.TorusGeometry(r,t,8,40),gilt,lx,ly+y,lz,Math.PI/2);
    // Crown gallery: ring, alternating spikes and pearls, pierced arches.
    add(new THREE.TorusGeometry(.2,.014,8,48),gilt,lx,ly+.33,lz,Math.PI/2);
    add(new THREE.CylinderGeometry(.2,.158,.06,32,1,true),gilt,lx,ly+.3,lz);
    for(let i=0;i<16;i++){const a=i*Math.PI/8,x=lx+Math.cos(a)*.2,z=lz+Math.sin(a)*.2;
      if(i%2)ball(.012,x,ly+.355,z);else{add(new THREE.ConeGeometry(.016,.09,6),gilt,x,ly+.38,z);ball(.009,x,ly+.43,z);}}
    // Scrolled arms carry three chains up to a canopy.
    const canopyY=ly+1.45;
    for(let i=0;i<3;i++){
      const a=i*Math.PI*2/3+Math.PI/6,c=Math.cos(a),sn=Math.sin(a),P=(r:number,y:number)=>v(lx+c*r,ly+y,lz+sn*r);
      line([P(.19,.32),P(.3,.36),P(.36,.48),P(.31,.58),P(.25,.54),P(.27,.48)],.01,gilt);
      ball(.016,lx+c*.36,ly+.48,lz+sn*.36);
      chain(P(.33,.58),v(lx+c*.05,canopyY-.06,lz+sn*.05));
    }
    add(new THREE.ConeGeometry(.11,.16,16),gilt,lx,canopyY,lz);ball(.03,lx,canopyY+.1,lz);
    add(new THREE.TorusGeometry(.11,.01,6,32),gilt,lx,canopyY-.08,lz,Math.PI/2);
    chain(v(lx,canopyY+.12,lz),v(lx,9.6+LAMP_DROP,lz),.055);
    // Pendant below: drops, a tapered spindle and a tassel ball.
    add(new THREE.ConeGeometry(.06,.18,16),gilt,lx,ly-.29,lz,Math.PI);ball(.032,lx,ly-.39,lz);
    add(new THREE.ConeGeometry(.022,.14,10),gilt,lx,ly-.47,lz,Math.PI);ball(.02,lx,ly-.55,lz);
    for(let i=0;i<6;i++){const a=i*Math.PI/3;ball(.011,lx+Math.cos(a)*.07,ly-.215,lz+Math.sin(a)*.07);}
    into=null;
    const lampGroup=groupFrom(lampParts);lampGroup.name='Sanctuary lamp';scene.add(lampGroup);
    // Flame inside the glass: the candle flame material, in its own mesh so it travels with the lamp.
    const lampFlame=new THREE.Mesh(mergeGeometries([0,Math.PI/2].map(ry=>{const g=new THREE.PlaneGeometry(.08,.15);g.rotateY(ry);g.translate(lx,ly+.12,lz);return g;})),flameMaterial);
    lampFlame.frustumCulled=false;lampGroup.add(lampFlame);
    const lamp=new THREE.PointLight(0xff2a14,4,9,2);lamp.userData.base=4;lamp.position.set(lx,ly+.05,lz);scene.add(lamp);candleLights.push(lamp);

    // Worn crimson runner up the central aisle to the rail.
    add(new THREE.PlaneGeometry(1.3,23.2),carpet,0,.012,-.1,-Math.PI/2);
    return {redGlass,lampZ:lz,lampPosition:v(lx,ly+.06,lz),lampLight:lamp,lampGroup,canopyTop:v(lx,9.6,lz),figures};
  }

  // Pew rows. Open central aisle and side aisles are fully navigable.
  let pewModel:THREE.Group|null=null;
  try{pewModel=(await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync('/assets/pew-game.glb')).scene;}catch{/* Asset production preview uses the measured blockout. */}
  if(pewModel){
    pewModel.updateMatrixWorld(true);const bounds=new THREE.Box3().setFromObject(pewModel),size=bounds.getSize(new THREE.Vector3()),center=bounds.getCenter(new THREE.Vector3()),scale=2.8/size.x;
    const coords=[-1,1].flatMap(side=>[-7,-3.5,0,3.5,7].map(z=>({x:side*2.65,z})));
    pewModel.traverse(o=>{if(!(o as THREE.Mesh).isMesh)return;const m=o as THREE.Mesh;for(const pm of Array.isArray(m.material)?m.material:[m.material])if(!pm.name.startsWith('pew.'))pm.name=`pew.${pm.name||'oak'}`;const inst=new THREE.InstancedMesh(m.geometry,m.material,coords.length);
      coords.forEach(({x,z},i)=>{const matrix=new THREE.Matrix4().makeTranslation(x,0,z).multiply(new THREE.Matrix4().makeRotationY(Math.PI)).multiply(new THREE.Matrix4().makeScale(scale,scale,scale)).multiply(new THREE.Matrix4().makeTranslation(-center.x,-bounds.min.y,-center.z)).multiply(m.matrixWorld);inst.setMatrixAt(i,matrix);});inst.castShadow=true;inst.receiveShadow=true;scene.add(inst);
    });
  }
  for(const side of [-1,1])for(const z of [-7,-3.5,0,3.5,7]){
    const x=side*2.65;
    if(pewModel){
      obstacles.push({x,z,w:2.8,d:.95,h:1.3});continue;
    }
    box(2.8,.13,.6,x,.57,z,wood,true);box(2.8,.8,.14,x,.9,z+.34,wood);
    for(const xx of [x-1.38,x+1.38]){box(.15,.95,.8,xx,.5,z,wood);cylinder(.1,.1,.18,xx,1.06,z+.22,wood);box(.24,.11,.83,xx,1.02,z,wood);}
    for(const xx of [x-1,x+1])box(.13,.52,.42,xx,.26,z,wood);
    box(2.5,.12,.2,x,.17,z-.6,wood);
  }
  // Wrought iron entrance gate on a hinge at its west post. It starts swung
  // open into the rain; Chapter I slams it shut behind the player.
  const gateHinge=new THREE.Group();gateHinge.position.set(-1.55,0,15.55);scene.add(gateHinge);
  const gate=new THREE.Group();gate.position.set(1.55,0,0);gateHinge.add(gate);
  const GATE_OPEN=-1.22;gateHinge.rotation.y=GATE_OPEN;
  // Outside: wet ground under the rain, beyond the gate.
  const meshBox=(w:number,h:number,d:number,x:number,y:number,z:number,m:THREE.Material,parent:THREE.Group)=>{const mesh=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),m);mesh.position.set(x,y,z);mesh.castShadow=true;mesh.receiveShadow=true;parent.add(mesh);return mesh;};
  for(let i=-7;i<=7;i++){meshBox(.035,3.7,.045,i*.2,1.85,0,metal,gate);const tip=new THREE.Mesh(new THREE.ConeGeometry(.065,.21,4),brass);tip.position.set(i*.2,3.75,0);gate.add(tip);}
  for(const y of [.25,1.4,3.3])meshBox(3.1,.07,.065,0,y,0,metal,gate);
  arch(0,15.45,3.3,3.4,1.7,'x',.14);plaque('SAINT ORISON\nMDCCCLXXXIX',2.1,.6,0,5.65,15.68,Math.PI);
  // Over the gate, inside: let no one go out before the light.
  inscribe(scene,'NEMO EXEAT ANTE LUCEM',2.6,.24,0,4.62,15.735,Math.PI,150);
  // Rooms: electrical switch cabinet and archive shelves.
  const cabinet=createPowerCabinet();const power=cabinet.group;
  power.position.set(13.45,0,-7);power.rotation.y=-Math.PI/2;scene.add(power);
  // Old leather bindings: oxblood, brown, bottle green, black, tan and navy (sRGB).
  // Two draws per binding keep the rest of the chapel's seeded layout unchanged.
  const bookMaterials=[0x4a1f17,0x4b3322,0x233026,0x221b17,0x6b4a2e,0x1f2433].map(hex=>{rng();const shade=.75+rng()*.4;return new THREE.MeshStandardMaterial({name:'world.books',color:new THREE.Color(hex).multiplyScalar(shade),roughness:.82});});
  // Both bookcases open toward the middle of the room.
  for(const z of [4,10]){
    const f=z<7?1:-1;
    box(4.1,2.7,.45,-11,1.35,z,wood,true);
    for(const y of [.12,.8,1.5,2.2,2.8])box(4.3,.08,.6,-11,y,z+f*.08,wood);
    for(let row=0;row<3;row++)for(let j=0;j<22;j++){const m=bookMaterials[Math.floor(rng()*bookMaterials.length)];box(.1+rng()*.06,.4+rng()*.2,.3,-12.9+j*.175,.4+row*.7,z+f*.23,m);}
  }
  const key=new THREE.Group();key.position.set(-12.52,.948,7.38);scene.add(key);
  box(1.2,.12,1.5,-12.7,.88,7,wood,true);for(const z of [6.4,7.6])box(.1,.85,.1,-12.7,.42,z,wood);
  // Two iron keys on one ring: the great key of the gate, and a small one stamped with a lamp.
  {
    const iron=metal;
    const ring=new THREE.Mesh(new THREE.TorusGeometry(.055,.008,8,28),iron);ring.rotation.x=-Math.PI/2;key.add(ring);
    const keyMesh=(length:number,bow:number,x:number,z:number,angle:number,lampStamp:boolean)=>{
      const k=new THREE.Group();k.position.set(x,.006,z);k.rotation.y=angle;key.add(k);
      const b=new THREE.Mesh(new THREE.TorusGeometry(bow,bow*.24,8,24),iron);b.rotation.x=-Math.PI/2;k.add(b);
      const shaft=new THREE.Mesh(new THREE.BoxGeometry(length,.012,.014),iron);shaft.position.x=bow+length/2;k.add(shaft);
      for(const [w,d,o] of [[.012,.03,.0],[.012,.022,.024]] as number[][]){const bit=new THREE.Mesh(new THREE.BoxGeometry(w,.012,d),iron);bit.position.set(bow+length-o-.006,0,d/2);k.add(bit);}
      if(lampStamp){const stamp=new THREE.Mesh(new THREE.CylinderGeometry(bow*.45,bow*.45,.004,16),brass);stamp.position.y=.004;k.add(stamp);}
    };
    keyMesh(.2,.04,.05,-.02,.4,false);keyMesh(.1,.022,.04,.03,-.5,true);
  }
  // The Book of the Watch, lying open on the desk.
  const book=new THREE.Group();book.position.set(-12.8,.94,6.7);book.rotation.y=Math.PI/2;scene.add(book);
  {
    const pageCanvas=document.createElement('canvas');pageCanvas.width=512;pageCanvas.height=360;const pg=pageCanvas.getContext('2d')!;
    const pgrad=pg.createLinearGradient(0,0,512,0);pgrad.addColorStop(0,'#cdbb92');pgrad.addColorStop(.47,'#e3d6b4');pgrad.addColorStop(.5,'#a8946a');pgrad.addColorStop(.53,'#e3d6b4');pgrad.addColorStop(1,'#cdbb92');
    pg.fillStyle=pgrad;pg.fillRect(0,0,512,360);
    pg.strokeStyle='rgba(40,28,16,.55)';pg.lineWidth=1.4;
    for(const side of [0,1])for(let line=0;line<17;line++){let x=24+side*268;const y=34+line*18,end=side?488:232;pg.beginPath();pg.moveTo(x,y);while(x<end-8){x+=3+rng()*5;pg.lineTo(x,y+Math.sin(x*.9)*1.6);if(rng()<.08)x+=6;pg.moveTo(x,y);}pg.stroke();}
    const pageTex=new THREE.CanvasTexture(pageCanvas);pageTex.colorSpace=THREE.SRGBColorSpace;pageTex.anisotropy=8;
    const leather=new THREE.MeshStandardMaterial({name:'world.bookLeather',color:0x3a1c14,roughness:.75});
    const cover=new THREE.Mesh(new THREE.BoxGeometry(.62,.016,.42),leather);cover.position.y=.008;book.add(cover);
    const block=new THREE.Mesh(new THREE.BoxGeometry(.58,.03,.38),new THREE.MeshStandardMaterial({name:'world.bookEdges',color:0xcbbb93,roughness:.95}));block.position.y=.03;book.add(block);
    const pages=new THREE.Mesh(new THREE.PlaneGeometry(.58,.38,24,1),new THREE.MeshStandardMaterial({name:'world.bookPages',map:pageTex,roughness:.92}));
    const pp=pages.geometry.attributes.position;for(let i=0;i<pp.count;i++){const x=pp.getX(i);pp.setZ(i,.012*Math.sin(Math.abs(x)/.29*Math.PI)*(Math.abs(x)<.02?-.8:1));}pages.geometry.computeVertexNormals();
    pages.rotation.x=-Math.PI/2;pages.position.y=.047;book.add(pages);
  }
  // Ashcombe's phonograph on a small table inside the door, its horn turned to the room.
  const phonograph=new THREE.Group();phonograph.position.set(-9.05,0,8.95);phonograph.rotation.y=-.9;scene.add(phonograph);
  {
    box(.62,.05,.5,-9.05,.8,8.95,wood);for(const [dx,dz] of [[-.27,-.21],[.27,-.21],[-.27,.21],[.27,.21]])box(.05,.78,.05,-9.05+dx,.39,8.95+dz,wood);
    const caseMat=new THREE.MeshStandardMaterial({name:'world.phonographCase',color:0x2e1a10,roughness:.55});
    const base=new THREE.Mesh(new THREE.BoxGeometry(.36,.16,.24),caseMat);base.position.y=.905;phonograph.add(base);
    const mandrel=new THREE.Mesh(new THREE.CylinderGeometry(.03,.03,.2,24),brass);mandrel.rotation.z=Math.PI/2;mandrel.position.set(0,1.02,.02);phonograph.add(mandrel);
    const wax=new THREE.Mesh(new THREE.CylinderGeometry(.032,.032,.15,24),new THREE.MeshStandardMaterial({name:'world.waxCylinder',color:0x5a3a1a,roughness:.35}));wax.rotation.z=Math.PI/2;wax.position.copy(mandrel.position);phonograph.add(wax);
    const arm=new THREE.Mesh(new THREE.BoxGeometry(.03,.03,.09),brass);arm.position.set(.02,1.06,.0);phonograph.add(arm);
    const horn=new THREE.Mesh(new THREE.LatheGeometry(Array.from({length:18},(_,i)=>{const t=i/17;return new THREE.Vector2(.012+Math.pow(t,2.6)*.2,t*.46);}),36),new THREE.MeshStandardMaterial({name:'world.phonographHorn',color:0x9a7a3c,metalness:.85,roughness:.32,side:THREE.DoubleSide}));
    horn.position.set(.02,1.07,-.02);horn.rotation.x=-1.05;phonograph.add(horn);
  }
  const PHONOGRAPH_POSITION=new THREE.Vector3(-9.05,1.25,8.95);
  // At first light the Book of the Watch lies open on the rail with Ambrose's pen (Chapter V).
  const railBook=book.clone();railBook.position.set(1.12,1.012,-11.74);railBook.rotation.set(0,Math.PI+.06,0);railBook.scale.setScalar(.78);railBook.visible=false;scene.add(railBook);
  {const pen=new THREE.Mesh(new THREE.CylinderGeometry(.0045,.0055,.14,10),black);pen.rotation.set(0,0,Math.PI/2);pen.position.set(.25,.012,.06);railBook.add(pen);
   const nib=new THREE.Mesh(new THREE.ConeGeometry(.0045,.022,8),brass);nib.rotation.set(0,0,Math.PI/2);nib.position.set(.168,.012,.06);railBook.add(nib);}
  // Constance's plinth: the name is on it; the cherub is not.
  box(.42,.56,.42,-11.7,.28,5.35,trim,true);box(.48,.05,.48,-11.7,.585,5.35,trim);
  plaque('CONSTANCE ASHCOMBE\nAGED 9 · 1889',.36,.15,-11.485,.36,5.35,Math.PI/2);

  // Keep this light outside the collectible: hiding a light's parent changes
  // the shader light count and recompiles the room at the moment of pickup.
  const keyGlow=new THREE.PointLight(0xdcc494,1.2,2,2);keyGlow.name='Gate key glow';keyGlow.position.copy(key.position).y+=.4;scene.add(keyGlow);
  const note=new THREE.Group();note.position.set(1.7,1.06,-11.83);scene.add(note);
  box(.9,.12,.8,6.8,.9,10.7,wood,true);box(.1,.9,.1,6.8,.45,10.7,wood);
  // The note itself is in Ambrose's hands (see the kneeling figure below).
  plaque('THE ARCHIVE',1.2,.28,-7.52,3.1,7,Math.PI/2);plaque('SACRISTY',1.15,.28,7.52,3.1,-7,-Math.PI/2);
  // Ashcombe's electric master clock above the sacristy door, stopped at 3:17
  // since the night of 17 April 1889. Restoring the power starts it again.
  const clock=new THREE.Group();clock.position.set(7.6,4.62,-7);clock.rotation.y=-Math.PI/2;scene.add(clock);
  const dialCanvas=document.createElement('canvas');dialCanvas.width=dialCanvas.height=512;const dc=dialCanvas.getContext('2d')!;
  {
    const grad=dc.createRadialGradient(256,240,40,256,256,256);grad.addColorStop(0,'#e4d9bd');grad.addColorStop(.75,'#cdbd96');grad.addColorStop(1,'#9c8a62');
    dc.fillStyle=grad;dc.fillRect(0,0,512,512);
    for(let i=0;i<900;i++){dc.fillStyle=`rgba(70,50,20,${rng()*.06})`;dc.beginPath();dc.arc(rng()*512,rng()*512,1+rng()*5,0,7);dc.fill();}
    dc.strokeStyle='#2a2117';dc.lineWidth=3;dc.beginPath();dc.arc(256,256,236,0,7);dc.stroke();dc.beginPath();dc.arc(256,256,196,0,7);dc.lineWidth=1.5;dc.stroke();
    for(let i=0;i<60;i++){const a=i/60*Math.PI*2,r0=i%5?222:212;dc.lineWidth=i%5?2:5;dc.beginPath();dc.moveTo(256+Math.sin(a)*r0,256-Math.cos(a)*r0);dc.lineTo(256+Math.sin(a)*234,256-Math.cos(a)*234);dc.stroke();}
    dc.fillStyle='#22190f';dc.font='600 42px "Cormorant Garamond", Georgia, serif';dc.textAlign='center';dc.textBaseline='middle';
    ['XII','I','II','III','IIII','V','VI','VII','VIII','IX','X','XI'].forEach((n,i)=>{const a=i/12*Math.PI*2;dc.save();dc.translate(256+Math.sin(a)*168,256-Math.cos(a)*168);dc.rotate(a);dc.fillText(n,0,0);dc.restore();});
    dc.font='italic 500 20px "Cormorant Garamond", Georgia, serif';dc.fillText('Ashcombe Electric',256,330);dc.font='500 15px "Cormorant Garamond", Georgia, serif';dc.fillText('HOLLOWCOMBE · MDCCCLXXXIX',256,356);
  }
  const dialTex=new THREE.CanvasTexture(dialCanvas);dialTex.colorSpace=THREE.SRGBColorSpace;dialTex.anisotropy=8;
  const dial=new THREE.Mesh(new THREE.CircleGeometry(.4,64),new THREE.MeshStandardMaterial({name:'world.clockDial',map:dialTex,roughness:.6}));dial.position.z=.065;clock.add(dial);
  const clockCase=new THREE.Mesh(new THREE.CylinderGeometry(.47,.47,.12,48),wood);clockCase.rotation.x=Math.PI/2;clock.add(clockCase);
  const bezel=new THREE.Mesh(new THREE.TorusGeometry(.42,.03,10,64),brass);bezel.position.z=.07;clock.add(bezel);
  const hand=(length:number,width:number,z:number)=>{const pivot=new THREE.Group();pivot.position.z=z;const m=new THREE.Mesh(new THREE.BoxGeometry(width,length,.008),black);m.position.y=length*.38;pivot.add(m);const tip=new THREE.Mesh(new THREE.ConeGeometry(width*1.6,length*.16,4),black);tip.position.y=length*.86;pivot.add(tip);clock.add(pivot);return pivot;};
  const hourHand=hand(.22,.026,.078),minuteHand=hand(.34,.016,.086);
  const boss=new THREE.Mesh(new THREE.CylinderGeometry(.024,.024,.03,16),brass);boss.rotation.x=Math.PI/2;boss.position.z=.09;clock.add(boss);
  const CLOCK_POSITION=new THREE.Vector3(7.5,4.62,-7);
  /** Set the dial in minutes past midnight. */
  function setClock(minutes:number){const m=minutes%60,h=(minutes/60)%12;minuteHand.rotation.z=-m/60*Math.PI*2;hourHand.rotation.z=-h/12*Math.PI*2;}
  setClock(3*60+17);
  // The lamp-oil tin, upright on a shelf beside the switch cabinet.
  box(.36,.04,.62,13.42,1.1,-8.95,wood);for(const z of [-9.18,-8.72])box(.04,.16,.04,13.55,1.02,z,metal);
  const oil=new THREE.Group();oil.position.set(13.44,1.12,-8.95);scene.add(oil);
  // Period furniture and props from Poly Haven (CC0; see ASSET_CREDITS.md). The
  // archive's longcase clock stopped at 3:17 with the rest; the sacristy keeps a
  // Gothic vestment press, a chest with spare altar brass and a hurricane lantern.
  // The candle lantern is the Sepulchre light behind the altar (Chapter IV).
  const SEPULCHRE=new THREE.Vector3(1.75,.47,-15.46);
  let candleLantern:THREE.Group|null=null;
  {
    const propLoader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
    const names=['grandfather-clock','gothic-cabinet','gothic-commode','gothic-chair','lantern','candleholders','encyclopedias','candle-lantern'] as const;
    const loaded=await Promise.all(names.map(n=>propLoader.loadAsync(`/assets/prop-${n}.glb`).then(g=>g.scene,()=>null)));
    const model=Object.fromEntries(names.map((n,i)=>[n,loaded[i]])) as Record<typeof names[number],THREE.Group|null>;
    // Poly Haven models face +Z; `solid` is the footprint [x, z, height] players and statues walk around.
    // One clear glass for every prop: each extra material is another shader to compile at load.
    const glass=new THREE.MeshStandardMaterial({name:'prop.glass',color:0xe8ecea,roughness:.06,metalness:0,transparent:true,opacity:.2,depthWrite:false});
    const put=(object:THREE.Object3D|null|undefined,x:number,y:number,z:number,ry:number,solid?:[number,number,number])=>{
      if(!object)return;
      object.position.set(x,y,z);object.rotation.set(0,ry,0);
      object.traverse(o=>{const m=o as THREE.Mesh;if(!m.isMesh)return;
        if(!Array.isArray(m.material)&&/glass/i.test(m.material.name))m.material=glass;
        for(const mat of [m.material].flat()){if(!mat.name.startsWith('prop.'))mat.name=`prop.${mat.name}`;}
        m.castShadow=m.receiveShadow=![m.material].flat().some(mat=>mat.transparent);});
      scene.add(object);
      if(solid)obstacles.push({x,z,w:solid[0],d:solid[1],h:solid[2]});
    };
    put(model['grandfather-clock'],-13.33,0,8.95,Math.PI/2,[.45,.65,2.2]);
    // Encyclopaedias on the empty top shelves, spines to the room. Their gilt
    // reflects the room environment, which glows in a dark corner; dull it.
    const dulled=new Set<THREE.Material>();
    model.encyclopedias?.traverse(o=>{for(const m of [(o as THREE.Mesh).material].flat())if(m&&!dulled.has(m)){dulled.add(m);const s=m as THREE.MeshStandardMaterial;s.color.multiplyScalar(.7);s.envMapIntensity=.3;}});
    if(model.encyclopedias)for(const [i,[x,z,ry]] of ([[-11.9,9.726,Math.PI],[-10.75,9.726,Math.PI],[-11.3,4.274,0]] as const).entries())put(i?model.encyclopedias.clone():model.encyclopedias,x,2.24,z,ry);
    put(model['gothic-cabinet'],11.4,0,-3.88,Math.PI,[1.75,1.02,2.4]);
    put(model['gothic-commode'],9.6,0,-10.29,0,[1.22,.6,1.22]);
    put(model['gothic-chair'],8.3,0,-9.85,Math.PI/4,[.7,.7,1.1]);
    put(model.lantern,9.08,1.212,-10.2,.5);
    if(model.candleholders)for(const [name,x] of [['brass_candleholder_03',10.0],['brass_candleholder_02',9.47]] as const){
      const holder=model.candleholders.getObjectByName(name);if(holder){holder.removeFromParent();put(holder,x,1.212,-10.3,0);}
    }
    candleLantern=model['candle-lantern'];put(candleLantern,SEPULCHRE.x,SEPULCHRE.y,SEPULCHRE.z,0);
  }
  // Wall tombs, inscriptions, reliefs, broken masonry and scattered leaves.
  for(const side of [-1,1])for(const bayZ of [-9,3,13]){
    if(side===-1&&bayZ===3)continue;
    // Keep the sacristy tomb clear of the jamb, including its projecting cap.
    // Its old end face was coplanar with the jamb and flickered in depth.
    const z=bayZ===-9?-9.55:bayZ;
    box(.45,1.7,1.1,side*7.48,1.0,z,darkStone);box(.55,.16,1.35,side*7.4,1.91,z,trim);
    arch(side*7.2,z,1.05,1.3,.7,'z',.045);box(.03,.65,.08,side*7.22,1.1,z,brass);box(.03,.06,.36,side*7.21,1.25,z,brass);
  }
  const debris=new THREE.MeshStandardMaterial({name:'world.debris',color:0x595c53,roughness:1});
  for(let i=0;i<110;i++){
    const side=rng()>.5?1:-1;const x=side*(5.9+rng()*1.7),z=-15+rng()*30;
    const g=new THREE.DodecahedronGeometry(.035+rng()*.11,0);g.scale(1,.45+rng()*.4,1);add(g,debris,x,.04,z,rng(),rng()*6,rng());
  }
  for(let i=0;i<26;i++){const z=-14+rng()*28,x=(rng()-.5)*14;if(Math.abs(x)<1.3)continue;box(.15+rng()*.2,.004,.2+rng()*.2,x,.01,z,rng()>.5?wood:darkStone,false,rng()*6);}
  // Candles: shared flame geometry with animated shader; a few lights do the illumination.
  const flameMaterial=new THREE.ShaderMaterial({transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,side:THREE.DoubleSide,uniforms:{time:{value:0},blackout:{value:0},relight:{value:0},lampLit:{value:0},lampLife:{value:1},lampPos:{value:new THREE.Vector3(1e4,0,0)}},vertexShader:`varying vec2 vUv; varying float vZ; varying float vLamp; uniform float time; uniform vec3 lampPos; void main(){vUv=uv;vZ=position.z;vLamp=step(distance(position,lampPos),.3);vec3 p=position;p.x+=sin(time*8.+position.y*18.)*.009*uv.y;gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);}`,fragmentShader:`varying vec2 vUv; varying float vZ; varying float vLamp; uniform float blackout; uniform float relight; uniform float lampLit; uniform float lampLife; void main(){vec2 p=(vUv-.5)*2.;float a=pow(max(0.,1.-length(vec2(p.x*1.8,p.y))),2.);vec3 c=mix(vec3(1.,.15,.01),vec3(1.,.85,.4),a);float threshold=.08+clamp((vZ+14.)/26.,0.,1.)*.68;
    // Out in Tenebrae order as blackout rises; back in the same order as relight rises. A relit lamp ignores both.
    float s=max(1.-smoothstep(threshold,threshold+.16,blackout),smoothstep(threshold,threshold+.16,relight));s=mix(s,max(s,lampLit),vLamp);
    gl_FragColor=vec4(c*2.,a*s*mix(1.,lampLife,vLamp));}`});
  const fireGeometries:THREE.BufferGeometry[]=[];const candleLights:THREE.PointLight[]=[];const candleLocations:THREE.Vector3[]=[];
  function candle(x:number,y:number,z:number,height=.22){
    candleLocations.push(new THREE.Vector3(x,y+height+.035,z));
    cylinder(.038,.034,height,x,y+height/2,z,wax,8);cylinder(.007,.007,.025,x,y+height+.012,z,black,6);
    const g=new THREE.PlaneGeometry(.13,.23);g.translate(x,y+height+.09,z);fireGeometries.push(g);const g2=g.clone();g2.translate(-x,-y-height-.09,-z);g2.rotateY(Math.PI/2);g2.translate(x,y+height+.09,z);fireGeometries.push(g2);
  }
  for(const x of [-6.1,6.1])for(const z of [-11,-4,4,11]){
    // The stem, tray and arms occupy real floor space for players and pursuers.
    obstacles.push({x,z,w:.5,d:.4,h:2.35});
    cylinder(.19,.09,.12,x,.06,z,brass);cylinder(.04,.035,1.7,x,.95,z,brass);cylinder(.2,.2,.055,x,1.8,z,brass);
    for(let i=-1;i<=1;i++){candle(x+i*.19,1.83,z,.18+(1-Math.abs(i))*.1);if(i)line([new THREE.Vector3(x,1.4,z),new THREE.Vector3(x+i*.19,1.55,z),new THREE.Vector3(x+i*.19,1.82,z)],.018,brass);}
    const l=new THREE.PointLight(0xffbd73,10,7,2);l.position.set(x,2.15,z);scene.add(l);candleLights.push(l);
  }
  const altarLight=new THREE.PointLight(0xffce88,15,9,2);altarLight.position.set(0,2,-13);scene.add(altarLight);candleLights.push(altarLight);
  const veiled=await veiledScan;
  const sanctuary=buildSanctuary();

  // ---- Chapter IV: the Sepulchre light, the windlass and the lowering lamp ----
  // An Easter sepulchre under the reredos shelf, just past the altar's south end:
  // a pointed recess where a candle has burned in its lantern since Anselm's night.
  const sepulchreArch:THREE.Vector2[]=[];
  {
    const span=.44,spring=.42,rise=.19,cx=SEPULCHRE.x,k=rise/(span*Math.sin(Math.PI/3));
    for(let i=0;i<=8;i++){const a=Math.PI-i/8*Math.PI/3;sepulchreArch.push(new THREE.Vector2(cx+span/2+span*Math.cos(a),spring+span*Math.sin(a)*k));}
    for(let i=1;i<=8;i++){const a=Math.PI/3-i/8*Math.PI/3;sepulchreArch.push(new THREE.Vector2(cx-span/2+span*Math.cos(a),spring+span*Math.sin(a)*k));}
    const panel=new THREE.Shape([new THREE.Vector2(-2.65,0),new THREE.Vector2(2.65,0),new THREE.Vector2(2.65,.73),new THREE.Vector2(-2.65,.73)]);
    panel.holes.push(new THREE.Path([new THREE.Vector2(cx-span/2,.015),...sepulchreArch,new THREE.Vector2(cx+span/2,.015)]));
    // The panel closes the space under the reredos shelf, its face flush with the shelf.
    add(mergeVertices(new THREE.ExtrudeGeometry(panel,{depth:.06,bevelEnabled:false,curveSegments:4})),stone,0,.47,-15.26);
    box(.04,.62,.44,cx-.24,.78,-15.47,darkStone);box(.04,.62,.44,cx+.24,.78,-15.47,darkStone);box(.52,.04,.44,cx,1.1,-15.47,darkStone);
    line(sepulchreArch.map(p=>new THREE.Vector3(p.x,.47+p.y,-15.195)),.011,brass);
  }
  const lantern=candleLantern??new THREE.Group();
  if(!candleLantern){lantern.position.copy(SEPULCHRE);scene.add(lantern);}
  // Old horn panes glow warm from the candle; unlit, so the light inside never burns them white.
  const horn=new THREE.MeshBasicMaterial({name:'prop.horn',color:0xffb15e,transparent:true,opacity:.3,depthWrite:false});
  lantern.traverse(o=>{const m=o as THREE.Mesh;if(m.isMesh&&!Array.isArray(m.material)&&/glass/.test(m.material.name))m.material=horn;});
  // Its own flame material: this flame ignores Tenebrae, the relight and the lamp.
  const sepulchreFlame=flameMaterial.clone();
  {const flame=new THREE.Mesh(mergeGeometries([0,Math.PI/2].map(ry=>{const g=new THREE.PlaneGeometry(.06,.1);g.rotateY(ry);g.translate(0,.238,0);return g;})),sepulchreFlame);flame.frustumCulled=false;lantern.add(flame);}
  const sepulchreLight=new THREE.PointLight(0xffa65c,3.2,6.5,2);sepulchreLight.name='Sepulchre light';sepulchreLight.position.set(0,.27,0);lantern.add(sepulchreLight);

  // The lamp's windlass, on the nearest pillar, locked with the small key. Cranking
  // it faces the pillar and the sanctuary: the player's back is to the nave.
  const WINDLASS=new THREE.Vector3(4.7,1.35,-11.44);
  const windlass=new THREE.Group();windlass.name='Lamp windlass';windlass.position.copy(WINDLASS);scene.add(windlass);
  const crank=new THREE.Group(),padlock=new THREE.Group();
  let crankHandle:THREE.Object3D=crank;
  {
    const part=(g:THREE.BufferGeometry,m:THREE.Material,x:number,y:number,z:number,parent:THREE.Object3D=windlass)=>{const mesh=new THREE.Mesh(g,m);mesh.position.set(x,y,z);mesh.castShadow=mesh.receiveShadow=true;parent.add(mesh);return mesh;};
    part(new THREE.BoxGeometry(.34,.6,.03),metal,0,.04,-.17);
    for(const s of [-1,1])part(new THREE.BoxGeometry(.025,.2,.17),metal,s*.14,0,-.07);
    part(new THREE.CylinderGeometry(.055,.055,.26,16),metal,0,0,-.04).rotation.z=Math.PI/2;
    for(let i=0;i<7;i++)part(new THREE.TorusGeometry(.062,.008,6,18),metal,-.09+i*.03,0,-.04).rotation.y=Math.PI/2;
    part(new THREE.CylinderGeometry(.085,.085,.02,24),metal,.165,0,-.04).rotation.z=Math.PI/2;
    for(let i=0;i<14;i++){const a=i/14*Math.PI*2;part(new THREE.BoxGeometry(.02,.022,.016),metal,.165,Math.sin(a)*.094,-.04+Math.cos(a)*.094).rotation.x=-a;}
    part(new THREE.BoxGeometry(.012,.09,.018),metal,.165,.12,-.075);
    crank.position.set(-.16,0,-.04);windlass.add(crank);
    part(new THREE.BoxGeometry(.035,.035,.035),metal,-.01,0,0,crank);
    part(new THREE.BoxGeometry(.022,.17,.03),metal,-.025,-.085,0,crank);
    crankHandle=part(new THREE.CylinderGeometry(.016,.016,.11,10),wood,-.08,-.17,0,crank);crankHandle.rotation.z=Math.PI/2;
    padlock.position.set(.165,-.12,.0);windlass.add(padlock);
    part(new THREE.BoxGeometry(.05,.055,.022),brass,0,0,0,padlock);
    part(new THREE.TorusGeometry(.018,.005,6,16,Math.PI),brass,0,.027,0,padlock);
  }
  // Its chain climbs the pillar and crosses the vault to the lamp's hook.
  line([WINDLASS.clone().add(new THREE.Vector3(0,.06,-.04)),new THREE.Vector3(4.7,5.7,-11.48)],.011,metal);
  line([new THREE.Vector3(4.7,5.7,-11.48),sanctuary.canopyTop.clone()],.011,metal);
  // A lowered lamp is solid; while it hangs high the obstacle is parked out of the world.
  const lampObstacle={x:1e6,z:sanctuary.lampPosition.z,w:.42,d:.42,h:1.7};obstacles.push(lampObstacle);
  // The veiled figures can leave their niches (the Strepitus). Parked obstacles follow them.
  const veiledHome=sanctuary.figures.map(f=>({position:f.position.clone(),yaw:f.rotation.y}));
  const veiledObstacles=sanctuary.figures.map(()=>{const o={x:1e6,z:0,w:.5,d:.5,h:1.8};obstacles.push(o);return o;});
  let lampDrop=0,lampLit=false,dawn=0,lanternCarried=false;
  const nightMoon=new THREE.Color(0xadc5df),dawnMoon=new THREE.Color(0xffc49c),nightShaft=new THREE.Color(0x9ac0de),dawnShaft=new THREE.Color(0xffd2a6);
  const nightBeam=new THREE.Color(.29,.43,.52),dawnBeam=new THREE.Color(.62,.42,.3),nightWindow=new THREE.Color(0x8ca6bb),dawnWindow=new THREE.Color(0xe2c4a6);
  const nightSky=new THREE.Color(0x8ca5bf),dawnSky=new THREE.Color(0xe0c2a8),dawnFog=new THREE.Color(0x3a312d);
  // The sacristy candle sits in a wall-mounted iron sconce and drip tray.
  box(.16,.34,.065,12,1.3,-10.56,metal);
  for(const y of [1.18,1.42])add(new THREE.SphereGeometry(.018,8,6),brass,12,y,-10.515);
  line([new THREE.Vector3(12,1.22,-10.51),new THREE.Vector3(12,1.18,-10.37),new THREE.Vector3(12,1.32,-10.27)],.025,metal);
  cylinder(.125,.145,.055,12,1.3475,-10.27,brass,24);
  add(new THREE.TorusGeometry(.133,.013,8,32),brass,12,1.378,-10.27,Math.PI/2);
  cylinder(.045,.045,.055,12,1.3975,-10.27,metal,16);
  // The archive desk (top .94) and the side table (top .96) each hold a candle on a brass saucer.
  for(const [x,y,z] of [[-12.28,.94,7],[6.8,.96,10.7]])cylinder(.075,.065,.012,x,y+.006,z,brass,20);
  for(const [x,y,z] of [[12,1.415,-10.27],[-12.28,.952,7],[6.8,.972,10.7]]){candle(x,y,z,.32);const l=new THREE.PointLight(0xffc07e,9,6,2);l.position.set(x,y+.5,z);scene.add(l);candleLights.push(l);}
  const fire=new THREE.Mesh(mergeGeometries(fireGeometries),flameMaterial);scene.add(fire);
  flameMaterial.uniforms.lampPos.value.copy(sanctuary.lampPosition).y+=.06;
  // Ambrose Hale, the last watchman, dead at the rail under the red lamp.
  // The figure loads from /assets/ambrose.glb when that asset exists; the
  // spot, his oil can and the spilled oil are staged either way.
  const ambrose=new THREE.Group();ambrose.name='Ambrose';scene.add(ambrose);
  const AMBROSE_SPOTS={rail:{x:1.7,z:-11.33,yaw:Math.PI/2},gate:{x:.62,z:14.8,yaw:-Math.PI/2},beside:{x:.42,z:-11.33,yaw:Math.PI/2}} as const;
  const ambroseObstacle:Obstacle={x:1.72,z:-11.15,w:.8,d:.95,h:1.3};obstacles.push(ambroseObstacle);
  function placeAmbrose(spot:keyof typeof AMBROSE_SPOTS){
    const s=AMBROSE_SPOTS[spot];ambrose.position.set(s.x,0,s.z);ambrose.rotation.y=s.yaw;ambrose.updateMatrixWorld(true);
    ambroseObstacle.x=s.x+Math.cos(s.yaw)*.17;ambroseObstacle.z=s.z-Math.sin(s.yaw)*.17;
  }
  placeAmbrose('rail');
  try{
    const figure=(await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync('/assets/ambrose.glb')).scene;
    // A generated figure arrives as untextured sculpture: dress it in heavy wool.
    const cloak=new THREE.MeshPhysicalMaterial({name:'ambrose.cloak',color:0x3a3734,roughness:.9,sheen:1,sheenRoughness:.62,sheenColor:new THREE.Color(0x77716a)});
    let generated=false;
    figure.traverse(o=>{const m=o as THREE.Mesh;if(!m.isMesh)return;m.castShadow=m.receiveShadow=true;
      const materialName=(m.material as THREE.Material).name;
      if(!materialName||materialName.endsWith('_generated')){generated=true;m.material=cloak;if(!m.geometry.attributes.normal)m.geometry.computeVertexNormals();}});
    ambrose.add(figure);
    if(generated){
      // Bring his hands to the rail, then put the note between them. Measure in
      // the figure's own frame: park the group at the origin while measuring.
      const keepPosition=ambrose.position.clone(),keepYaw=ambrose.rotation.y;ambrose.position.set(0,0,0);ambrose.rotation.set(0,0,0);ambrose.updateMatrixWorld(true);
      figure.updateMatrixWorld(true);const box=new THREE.Box3().setFromObject(figure);figure.position.x+=.5-box.max.x;figure.updateMatrixWorld(true);
      let hand=new THREE.Vector3(-1e9,0,0);const v=new THREE.Vector3();
      figure.traverse(o=>{const m=o as THREE.Mesh;if(!m.isMesh)return;const p=m.geometry.attributes.position;for(let i=0;i<p.count;i+=7){v.fromBufferAttribute(p,i).applyMatrix4(m.matrixWorld);if(v.y>box.max.y*.55&&v.y<box.max.y*.85&&v.x>hand.x)hand.copy(v);}});
      const paper=new THREE.MeshStandardMaterial({name:'ambrose.note',color:0xe2d6bd,roughness:.9,side:THREE.DoubleSide});
      const sheet=new THREE.Mesh(new THREE.PlaneGeometry(.075,.1),paper);sheet.position.copy(hand).add(new THREE.Vector3(-.02,-.07,.0));sheet.rotation.set(.2,Math.PI/2,-.25);ambrose.add(sheet);
      ambrose.position.copy(keepPosition);ambrose.rotation.y=keepYaw;ambrose.updateMatrixWorld(true);
    }
  }catch{/* The figure is optional until its production asset exists. */}
  try{
    const can=(await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync('/assets/oilcan.glb')).scene;
    can.traverse(o=>{const m=o as THREE.Mesh;if(m.isMesh){m.castShadow=m.receiveShadow=true;}});can.position.set(2.34,0,-10.9);can.rotation.y=.75;scene.add(can);
  }catch{/* Prop only. */}
  try{
    const tin=(await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync('/assets/oilcan.glb')).scene;
    tin.traverse(o=>{const m=o as THREE.Mesh;if(m.isMesh){m.castShadow=m.receiveShadow=true;}});
    // The model lies on its side along +X; stand it up, spout to the ceiling.
    tin.rotation.set(0,1.1,Math.PI/2);tin.position.set(.062,.055,0);oil.add(tin);
  }catch{/* Prop only. */}
  const oilMaterial=new THREE.MeshStandardMaterial({name:'world.oil',color:0x150e05,roughness:.05,metalness:.1,transparent:true,opacity:.88,polygonOffset:true,polygonOffsetFactor:-2});
  const oilPool=new THREE.Mesh(new THREE.CircleGeometry(.5,40),oilMaterial);oilPool.scale.set(1,.6,1);oilPool.rotation.x=-Math.PI/2;oilPool.position.set(2.12,.008,-10.98);scene.add(oilPool);
  // Rain beyond the gate. Each streak keeps its own base height so the
  // wrap-around never stretches a line across the whole fall.
  const rainCount=1600,rainPos=new Float32Array(rainCount*6),rainBase=new Float32Array(rainCount*2);
  for(let i=0;i<rainCount;i++){const x=(rng()-.5)*24,z=22.8+rng()*14,b=rng()*10,len=.22+rng()*.18;rainPos.set([x,0,z,x-.025,-len,z+.015],i*6);rainBase[i*2]=rainBase[i*2+1]=b;}
  const rainGeo=new THREE.BufferGeometry();rainGeo.setAttribute('position',new THREE.BufferAttribute(rainPos,3));rainGeo.setAttribute('base',new THREE.BufferAttribute(rainBase,1));
  const rainMaterial=new THREE.ShaderMaterial({transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,uniforms:{time:{value:0},light:{value:.2}},
    vertexShader:`attribute float base;uniform float time;varying float vFade;void main(){vec3 p=position;float y=mod(base*10.-time*(10.+base*4.),10.);p.y+=y;vFade=smoothstep(0.,.8,y)*smoothstep(10.,8.5,y);gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);}`,
    fragmentShader:`uniform float light;varying float vFade;void main(){gl_FragColor=vec4(vec3(.6,.7,.8)*light,.35*vFade*min(light,1.));}`});
  const rain=new THREE.LineSegments(rainGeo,rainMaterial);rain.frustumCulled=false;scene.add(rain);
  // Ground mist: three slow noise layers that hug the flagstones.
  const mistMaterial=new THREE.ShaderMaterial({transparent:true,depthWrite:false,uniforms:{time:{value:0},light:{value:1}},
    vertexShader:`varying vec3 vW;void main(){vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}`,
    fragmentShader:`uniform float time,light;varying vec3 vW;
      float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
      float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1.,0.)),f.x),mix(h(i+vec2(0.,1.)),h(i+1.),f.x),f.y);}
      // The three slow layers of floor mist drawn as one sheet: each layer's own drift
      // and offset, summed, at a third of the overdraw of three stacked planes.
      void main(){float a=0.;for(int k=0;k<3;k++){float y=.05+float(k)*.145;vec2 p=vW.xz*.3+vec2(time*.03,-time*.018)+y*3.;float m=n(p)*.6+n(p*2.3-time*.045)*.4;a+=smoothstep(.38,.92,m);}
        float edge=smoothstep(7.9,6.2,abs(vW.x))*smoothstep(15.9,13.8,abs(vW.z));gl_FragColor=vec4(vec3(.6,.66,.69)*light,min(1.,a*.11)*edge*min(light,1.));}`});
  const mists:THREE.Mesh[]=[];
  for(const y of [.19]){const mist=new THREE.Mesh(new THREE.PlaneGeometry(15.6,31.6),mistMaterial);mist.rotation.x=-Math.PI/2;mist.position.y=y;mist.renderOrder=2;scene.add(mist);mists.push(mist);}
  // Lightning: a stuttering double flash through every window and the rose.
  let flashClock=99,flashPower=0;
  const pulse=(t:number,at:number,width:number)=>Math.exp(-(((t-at)/width)**2));
  const flashEnvelope=(t:number)=>t<0?0:pulse(t,.02,.05)+.75*pulse(t,.21,.06)+.5*pulse(t,.47,.12)+.12*Math.exp(-t/.9);
  // Glow halos: one additive point per flame, plus a large ruby halo for the
  // sanctuary lamp. They die in the same altar-to-door order as the flames.
  const haloPoints=[...candleLocations.map(p=>p.clone().setY(p.y+.03)),sanctuary.lampPosition];
  const haloGeometry=new THREE.BufferGeometry();haloGeometry.setAttribute('position',new THREE.Float32BufferAttribute(haloPoints.flatMap(p=>p.toArray()),3));
  haloGeometry.setAttribute('size',new THREE.Float32BufferAttribute(haloPoints.map((_,i)=>i===candleLocations.length?1.6:.42),1));
  haloGeometry.setAttribute('tint',new THREE.Float32BufferAttribute(haloPoints.flatMap((_,i)=>i===candleLocations.length?[.95,.08,.03]:[.55,.3,.12]),3));
  const haloMaterial=new THREE.ShaderMaterial({transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,uniforms:{time:{value:0},blackout:{value:0},relight:{value:0},lampLit:{value:0},scale:{value:400},lampLife:{value:1}},
    vertexShader:`attribute float size;attribute vec3 tint;uniform float time,blackout,relight,lampLit,scale,lampLife;varying vec3 vTint;varying float vStrength;
      void main(){float threshold=.08+clamp((position.z+14.)/26.,0.,1.)*.68;float flicker=.82+.1*sin(time*7.+position.x*13.+position.z*7.)+.08*sin(time*17.+position.y*31.);
        float s=max(1.-smoothstep(threshold,threshold+.16,blackout),smoothstep(threshold,threshold+.16,relight));if(size>1.)s=max(s,lampLit);
        vStrength=s*flicker*(size>1.?lampLife:1.);vTint=tint;vec4 mv=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*mv;gl_PointSize=size*scale/-mv.z;}`,
    fragmentShader:`varying vec3 vTint;varying float vStrength;void main(){float d=length(gl_PointCoord-.5)*2.;float a=pow(max(0.,1.-d),1.8);gl_FragColor=vec4(vTint,a*vStrength);}`});
  const halos=new THREE.Points(haloGeometry,haloMaterial);halos.frustumCulled=false;
  const drawSize=new THREE.Vector2();
  halos.onBeforeRender=(r,_s,cam)=>{haloMaterial.uniforms.scale.value=r.getDrawingBufferSize(drawSize).y*.5*cam.projectionMatrix.elements[5];};
  scene.add(halos);
  const smokeGeometry=new THREE.BufferGeometry();smokeGeometry.setAttribute('position',new THREE.Float32BufferAttribute(candleLocations.flatMap(p=>p.toArray()),3));
  const extinguished=new Float32Array(candleLocations.length).fill(1e6);smokeGeometry.setAttribute('extinguished',new THREE.BufferAttribute(extinguished,1));
  const smokeMaterial=new THREE.ShaderMaterial({transparent:true,depthWrite:false,uniforms:{time:{value:0},strength:{value:1}},vertexShader:`attribute float extinguished; uniform float time; varying float vAge; void main(){vAge=time-extinguished;vec3 p=position;float age=max(0.,vAge);p.y+=age*.13;p.x+=sin(age*2.3+position.z)*age*.035;vec4 mv=modelViewMatrix*vec4(p,1.);gl_Position=projectionMatrix*mv;gl_PointSize=clamp((38.+age*24.)/-mv.z,1.,60.);}`,fragmentShader:`uniform float strength;varying float vAge;void main(){if(vAge<0.||vAge>5.)discard;vec2 p=(gl_PointCoord-.5)*2.;float shape=pow(max(0.,1.-dot(p,p)),2.);gl_FragColor=vec4(.38,.42,.43,shape*.16*strength*exp(-vAge*.8)*smoothstep(0.,.15,vAge));}`});
  const smoke=new THREE.Points(smokeGeometry,smokeMaterial);smoke.frustumCulled=false;scene.add(smoke);
  // Hanging sanctuary banners and iron chandeliers break up the repeated bays.
  const fabric=new THREE.MeshStandardMaterial({name:'world.fabric',color:0x35282a,roughness:1,side:THREE.DoubleSide});
  for(const side of [-1,1]){
    const g=new THREE.PlaneGeometry(1.0,3.6,20,30),p=g.attributes.position;
    for(let i=0;i<p.count;i++){const x=p.getX(i),y=p.getY(i);p.setZ(i,Math.sin(x*22)*.055+Math.sin(y*2+x)*.035);if(y< -1.65)p.setY(i,y+rng()*.22);}
    g.computeVertexNormals();add(g,fabric,side*3.5,4.8,-15.45);
    line([new THREE.Vector3(side*3.5-.65,6.65,-15.35),new THREE.Vector3(side*3.5+.65,6.65,-15.35)],.026,brass);
    box(.025,1.0,.04,side*3.5,5.2,-15.32,brass);box(.38,.025,.04,side*3.5,5.4,-15.31,brass);
  }
  for(const z of [-3,9]){
    add(new THREE.TorusGeometry(1.1,.035,7,48),metal,0,5.7,z,Math.PI/2);
    for(let i=0;i<6;i++){const a=i*Math.PI/3,x=Math.cos(a)*1.1,zz=z+Math.sin(a)*1.1;line([new THREE.Vector3(x,5.7,zz),new THREE.Vector3(0,7.2,z),new THREE.Vector3(0,9.6,z)],.012,metal);cylinder(.065,.065,.16,x,5.75,zz,brass);}
  }
  // Soft contact occlusion, shared as a single decal material beneath heavy objects.
  const aoCanvas=document.createElement('canvas');aoCanvas.width=aoCanvas.height=128;const ac=aoCanvas.getContext('2d')!,ag=ac.createRadialGradient(64,64,12,64,64,64);ag.addColorStop(0,'rgba(0,0,0,0.65)');ag.addColorStop(.55,'rgba(0,0,0,0.23)');ag.addColorStop(1,'rgba(0,0,0,0)');ac.fillStyle=ag;ac.fillRect(0,0,128,128);
  const aoMaterial=new THREE.MeshBasicMaterial({map:new THREE.CanvasTexture(aoCanvas),transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1});
  for(const x of [-4.7,4.7])for(const z of bays)add(new THREE.PlaneGeometry(2.1,2.1),aoMaterial,x,.003,z,-Math.PI/2);
  for(const x of [-2.65,2.65])for(const z of [-7,-3.5,0,3.5,7])add(new THREE.PlaneGeometry(3.6,1.6),aoMaterial,x,.002,z,-Math.PI/2);
  // Dust, rain glimpsed through the high windows, and soft shafts of moonlight.
  const dustPositions=new Float32Array(600*3);const shaftZ=[-11,-1,10];
  // Half the motes cluster inside the moonlight shafts; the rest drift loose.
  for(let i=0;i<600;i++){if(i%2){const s=rng();dustPositions[i*3]=3.1+(s-.5)*5.2;dustPositions[i*3+1]=Math.max(.1,3.9-(s-.5)*4.2+(rng()-.5)*1.4);dustPositions[i*3+2]=shaftZ[i%3]+(rng()-.5)*1.6;}else{dustPositions[i*3]=(rng()-.5)*15;dustPositions[i*3+1]=rng()*8;dustPositions[i*3+2]=(rng()-.5)*30;}}
  const dg=new THREE.BufferGeometry();dg.setAttribute('position',new THREE.BufferAttribute(dustPositions,3));
  const dust=new THREE.Points(dg,new THREE.PointsMaterial({color:0xb3c9cf,map:softDot(),size:.03,transparent:true,opacity:.35,depthWrite:false,blending:THREE.AdditiveBlending}));scene.add(dust);
  const beamMaterial=new THREE.ShaderMaterial({transparent:true,depthWrite:false,side:THREE.DoubleSide,blending:THREE.AdditiveBlending,uniforms:{time:{value:0},strength:{value:1},tint:{value:new THREE.Color(.29,.43,.52)}},vertexShader:`varying vec2 vUv;varying vec3 vWorld;void main(){vUv=uv;vWorld=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,fragmentShader:`varying vec2 vUv; varying vec3 vWorld; uniform float time;uniform float strength;uniform vec3 tint;void main(){float edge=pow(sin(vUv.x*3.14159),2.);float vertical=sin(vUv.y*3.14159);float dust=.8+.2*sin(vWorld.x*14.+vWorld.y*5.+time*.14);gl_FragColor=vec4(tint,edge*vertical*dust*.075*strength);}`});
  const moonShafts:THREE.SpotLight[]=[];
  for(const z of [-11,-1,10]){
    const g=new THREE.PlaneGeometry(1.8,10);const beam=new THREE.Mesh(g,beamMaterial);beam.position.set(3.1,3.9,z);beam.rotation.z=-.8;scene.add(beam);
    const l=new THREE.SpotLight(0x9ac0de,65,22,.22,.8,1.8);l.position.set(7.4,5.1,z);l.target.position.set(-2,.1,z-1.5);scene.add(l,l.target);moonShafts.push(l);
  }
  // Moonlight falling from the rose window across the reredos and onto the altar steps.
  for(const ry of [-.5,.5]){const ray=new THREE.Mesh(new THREE.PlaneGeometry(2.4,7.8),beamMaterial);ray.position.set(0,4,-13.9);ray.rotation.set(-.49,ry,0,'YXZ');scene.add(ray);}
  const moon=new THREE.SpotLight(0xadc5df,135,30,.43,.8,1.6);moon.position.set(0,8,-14.8);moon.target.position.set(0,0,-5);moon.castShadow=true;moon.shadow.mapSize.set(1024,1024);moon.shadow.bias=-.0004;moon.shadow.normalBias=.025;scene.add(moon,moon.target);
  moon.shadow.autoUpdate=false;moon.shadow.needsUpdate=true;
  const ambient=new THREE.HemisphereLight(0x8ca5bf,0x2b2a24,.39);scene.add(ambient);
  const angelRim=new THREE.SpotLight(0x91b4d2,35,15,.6,.9,1.8);angelRim.position.set(2,6,-4);angelRim.target.position.set(0,1.4,-9);scene.add(angelRim,angelRim.target);
  const emergencyLights:THREE.PointLight[]=[];
  const bulbMaterial=new THREE.MeshStandardMaterial({name:'world.bulb',color:0xaeb8ad,emissive:0xc2d6c4,emissiveIntensity:0,roughness:.35});
  for(const [x,z]of [[7.35,-7],[-7.35,7]]){
    box(.12,.27,.34,x,3.25,z,metal);box(.14,.12,.24,x-Math.sign(x)*.06,3.23,z,bulbMaterial);
    for(const zz of [-.08,0,.08])box(.17,.15,.012,x-Math.sign(x)*.07,3.23,z+zz,metal);
    const light=new THREE.PointLight(0xc4d8c9,0,7,2);light.position.set(x-Math.sign(x)*.3,3.12,z);scene.add(light);emergencyLights.push(light);
  }
  // The watch-house, the crypt, the tower and the churchyard (src/annex.ts).
  onProgress('Opening the crypt');
  const annexLoader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const annex=await buildAnnex({scene,rng,obstacles,box,cylinder,line,arch,add,mats:{stone,floor,wood,trim,darkStone,metal,brass,black,wax,ceiling},weather,
    prop:name=>annexLoader.loadAsync(`/assets/${name}.glb`).then(g=>g.scene,()=>null)});
  // Lightly reflective damp floor. Reflection is deliberately restrained, not polished marble.
  const reflection=new Reflector(new THREE.PlaneGeometry(15.4,31.4),{textureWidth:512,textureHeight:512,color:0x7d8a8c,clipBias:.003,multisample:0});
  reflection.rotation.x=-Math.PI/2;reflection.position.y=.006;
  const rm=reflection.material as THREE.ShaderMaterial;rm.transparent=true;rm.depthWrite=false;
  rm.fragmentShader=rm.fragmentShader.replace('gl_FragColor = vec4( blendOverlay( base.rgb, color ), 1.0 );',`float wet=sin(vUv.x*17.)*sin(vUv.y*21.);gl_FragColor=vec4(min(base.rgb,vec3(1.2))*.65,.12+.08*smoothstep(-.1,.6,wet));`);
  // The reflection is faint (about a tenth): refresh it every other frame and keep the last image between.
  {const mirror=reflection.onBeforeRender.bind(reflection);let frame=0;reflection.onBeforeRender=(...a)=>{if((frame++&1)===0)mirror(...a);};}
  scene.add(reflection);
  // Merge static detail by material to keep draw calls under control.
  for(const [m,geoms]of batches){const geometry=mergeTracked(geoms);if(!geometry)continue;const mesh=new THREE.Mesh(geometry,m);mesh.castShadow=true;mesh.receiveShadow=true;scene.add(mesh);geoms.forEach(g=>g.dispose());}
  const stations:Station[]=[{id:'power',position:new THREE.Vector3(12.8,1.4,-7),object:power,label:'HOLD TO RESTORE POWER'},{id:'key',position:new THREE.Vector3(-12.52,1.0,7.38),object:key,label:'TAKE THE KEYS'},{id:'book',position:new THREE.Vector3(-12.8,1.0,6.7),object:book,label:'READ THE BOOK OF THE WATCH'},{id:'gate',position:new THREE.Vector3(0,1.5,15.2),object:gate,label:'UNLOCK THE GATE'},{id:'note',position:new THREE.Vector3(1.7,1.06,-11.83),object:note,label:'READ THE NOTE IN HIS HAND'},{id:'oil',position:new THREE.Vector3(13.44,1.22,-8.95),object:oil,label:'TAKE THE LAMP OIL'},
    {id:'light',position:new THREE.Vector3(SEPULCHRE.x,.72,SEPULCHRE.z+.04),object:lantern,label:'TAKE THE HIDDEN LIGHT'},
    {id:'windlass',position:WINDLASS.clone(),object:windlass,label:'HOLD TO LOWER THE LAMP'},
    {id:'lamp',position:sanctuary.lampPosition.clone().setY(sanctuary.lampPosition.y-LAMP_DROP),object:sanctuary.lampGroup,label:'HOLD TO LIGHT THE LAMP'},
    {id:'rail',position:new THREE.Vector3(1.7,.95,-11.75),object:new THREE.Group(),label:'KNEEL AT THE RAIL'},
    {id:'sign',position:new THREE.Vector3(1.12,1.05,-11.74),object:railBook,label:'SIGN THE BOOK OF THE WATCH'},
    ...annex.stations as Station[]];
  for(const group of [rose,gate]){
    const groups=new Map<THREE.Material,THREE.BufferGeometry[]>();
    for(const o of [...group.children]){const m=o as THREE.Mesh;if(!m.isMesh||Array.isArray(m.material))continue;m.updateMatrix();if(!groups.has(m.material))groups.set(m.material,[]);groups.get(m.material)!.push(m.geometry.clone().applyMatrix4(m.matrix));group.remove(m);m.geometry.dispose();}
    for(const [mat,parts]of groups){const merged=new THREE.Mesh(mergeTracked(parts)!,mat);merged.castShadow=true;merged.receiveShadow=true;group.add(merged);parts.forEach(g=>g.dispose());}
  }
  const background=scene.background instanceof THREE.Color?scene.background.clone():null,fog=scene.fog?.color.clone();
  let emergencyLevel=0,lastTime=0,isPitchBlack=false;
  let lampLife=1,flash=0;
  return {annex,stations,reflection,moon,ambient,candleLights,emergencyLights,gateHinge,GATE_OPEN,ambrose,placeAmbrose,setClock,CLOCK_POSITION,PHONOGRAPH_POSITION,get flash(){return flash;},get isPitchBlack(){return isPitchBlack;},
    /** Start a lightning strike; power 1 is a near strike. */
    lightning(power=1){flashClock=0;flashPower=power;},
    /** 1 = the sanctuary lamp burns normally, 0 = out. */
    setLampLife(v:number){lampLife=THREE.MathUtils.clamp(v,0,1);},
    // ---- Chapter IV ----
    sepulchre:{lantern,light:sepulchreLight,home:SEPULCHRE},
    /** The Sepulchre light carried (the game hangs it from the hand each frame), or back in its recess. */
    holdLantern(parent:THREE.Object3D|null){
      lanternCarried=!!parent;
      // Carried, its light sits just ahead of the lantern and reaches further, so
      // the room shows without burning the lantern white; in its recess it glows low.
      if(parent){scene.add(lantern);sepulchreLight.position.set(0,.26,-.08);sepulchreLight.distance=10;sepulchreLight.decay=1;}
      else{scene.add(lantern);lantern.position.copy(SEPULCHRE);lantern.rotation.set(0,0,0);lantern.scale.setScalar(1);sepulchreLight.position.set(0,.27,0);sepulchreLight.distance=4.5;sepulchreLight.decay=2;}
    },
    /** 0 = the lamp hangs at its height, 1 = lowered within reach. */
    setLampDrop(f:number){
      lampDrop=THREE.MathUtils.clamp(f,0,1);const d=lampDrop*LAMP_DROP,y=sanctuary.lampPosition.y-d;
      sanctuary.lampGroup.position.y=-d;sanctuary.lampLight.position.y=y-.01;lampObstacle.x=lampDrop>.55?sanctuary.lampPosition.x:1e6;
      const halo=haloGeometry.attributes.position as THREE.BufferAttribute;halo.setY(candleLocations.length,y);halo.needsUpdate=true;
    },
    get lampDrop(){return lampDrop;},
    /** A relit lamp burns whatever the blackout says. */
    setLampLit(on:boolean){lampLit=on;},
    setCrank(angle:number){crank.rotation.x=angle;},
    /** The crank's wooden handle, where a hand takes hold. */
    get crankHandle(){return crankHandle;},
    setWindlassLocked(locked:boolean){padlock.visible=locked;},
    /** The veiled figures leave their niches for [x, z, yaw] spots on the floor, or go back. */
    releaseVeiled(spots:readonly (readonly [number,number,number])[]){
      sanctuary.figures.forEach((f,i)=>{const s=spots[i];if(!s)return;f.position.set(s[0],0,s[1]);f.rotation.y=s[2];veiledObstacles[i].x=s[0];veiledObstacles[i].z=s[1];});moon.shadow.needsUpdate=true;
    },
    restoreVeiled(){sanctuary.figures.forEach((f,i)=>{f.position.copy(veiledHome[i].position);f.rotation.y=veiledHome[i].yaw;veiledObstacles[i].x=1e6;});moon.shadow.needsUpdate=true;},
    get veiledFigures(){return sanctuary.figures;},
    /** Move one veiled figure (no shadow refresh: call this every frame if needed). */
    moveVeiled(i:number,x:number,z:number,yaw:number){const f=sanctuary.figures[i];if(!f)return;f.position.set(x,0,z);f.rotation.y=yaw;veiledObstacles[i].x=x;veiledObstacles[i].z=z;},
    /** First light through the rose window, 0 = night, 1 = Lauds. */
    setDawn(t:number){dawn=THREE.MathUtils.clamp(t,0,1);},
    get dawn(){return dawn;},
    /** The Book of the Watch and the pen on the rail. */
    showRailBook(on:boolean){railBook.visible=on;},
    /** The rain stops and the mist lifts (the morning outside, ending B). */
    clearWeather(clear:boolean){rain.visible=!clear;mists.forEach(m=>m.visible=!clear);},
    hideAmbrose(hidden:boolean){ambrose.visible=!hidden;},
    /** relight: reverse Tenebrae progress (Chapter IV), 0 = none, 1 = every candle burns again. */
    update(time:number,powered:boolean,blackout=0,relight=0){
    const frameDt=THREE.MathUtils.clamp(time-lastTime,0,.1);flashClock+=frameDt;flash=flashPower*flashEnvelope(flashClock);
    flameMaterial.uniforms.lampLife.value=lampLife;haloMaterial.uniforms.lampLife.value=lampLife;rainMaterial.uniforms.time.value=time;mistMaterial.uniforms.time.value=time;
    flameMaterial.uniforms.time.value=time;flameMaterial.uniforms.blackout.value=blackout;haloMaterial.uniforms.time.value=time;haloMaterial.uniforms.blackout.value=blackout;beamMaterial.uniforms.time.value=time;smokeMaterial.uniforms.time.value=time;
    flameMaterial.uniforms.relight.value=haloMaterial.uniforms.relight.value=relight;flameMaterial.uniforms.lampLit.value=haloMaterial.uniforms.lampLit.value=lampLit?1:0;
    sepulchreFlame.uniforms.time.value=time;sepulchreLight.intensity=(lanternCarried?4.2:1.5)*(1+Math.sin(time*9.1)*.07+Math.sin(time*23.3)*.04);
    candleLights.forEach((l,i)=>{const s=l===sanctuary.lampLight&&lampLit?1:Math.max(candleStrength(l.position.z,blackout),relightStrength(l.position.z,relight));l.intensity=s*(l.userData.base??(i===8?15:10))*(1+Math.sin(time*5+i*7)*.06+Math.sin(time*11+i)*.025);});
    sanctuary.lampLight.intensity*=lampLife;
    let smokeChanged=false;candleLocations.forEach((p,i)=>{
      if(blackout===0&&extinguished[i]!==1e6){extinguished[i]=1e6;smokeChanged=true;}
      else if(relight>0&&extinguished[i]!==1e6&&relightStrength(p.z,relight)>.5){extinguished[i]=1e6;smokeChanged=true;}
      else if(blackout>0&&extinguished[i]===1e6&&candleStrength(p.z,blackout)<.08&&relightStrength(p.z,relight)<.08){extinguished[i]=time;smokeChanged=true;}
    });if(smokeChanged)smokeGeometry.attributes.extinguished.needsUpdate=true;
    // The reverse Tenebrae gives back the moon, the windows and the air as the candles return.
    const darkness=THREE.MathUtils.smoothstep(blackout*(1-relight),0,.8);
    if(time<lastTime)emergencyLevel=powered?1:0;
    // A tripped supply cuts the entrance fixtures and their emissive bulbs together.
    emergencyLevel=powered?THREE.MathUtils.damp(emergencyLevel,1,2.5,Math.min(.05,Math.max(0,time-lastTime))):0;lastTime=time;
    ambient.intensity=.39*(1-darkness)+emergencyLevel*.025+flash*1.4;
    moon.intensity=135*(1-darkness)+flash*240;angelRim.intensity=35*(1-darkness)+flash*60;
    moonShafts.forEach(l=>l.intensity=65*(1-darkness)+flash*480);
    sanctuary.redGlass.emissiveIntensity=1.6*(lampLit?1:candleStrength(sanctuary.lampZ,blackout))*lampLife*(1+Math.sin(time*3.1)*.05);
    windowMat.emissiveIntensity=.6*(1-darkness)+flash*5;gm.emissiveIntensity=1.4*(1-darkness)+flash*3.5;
    beamMaterial.uniforms.strength.value=1-darkness+flash*3;
    rainMaterial.uniforms.light.value=.07+(1-darkness)*.05+flash*.9;mistMaterial.uniforms.light.value=.85*(1-darkness)+emergencyLevel*.25+flash*1.1;
    smokeMaterial.uniforms.strength.value=1-darkness;
    dust.material.opacity=.35*(1-darkness);keyGlow.intensity=key.visible?1.2*(1-darkness):0;
    scene.environmentIntensity=.075*(1-darkness);
    if(background&&scene.background instanceof THREE.Color)scene.background.copy(background).multiplyScalar(1-darkness);
    if(fog&&scene.fog)scene.fog.color.copy(fog).multiplyScalar(1-darkness);
    emergencyLights.forEach(l=>l.intensity=emergencyLevel*10);bulbMaterial.emissiveIntensity=emergencyLevel*1.4;
    // First light (Chapter V): the rose window, the moonlit shafts and the air warm
    // to rose and gold and brighten. At dawn 0 this restores the night exactly.
    {
      const e=dawn*dawn*(3-2*dawn);
      moon.color.lerpColors(nightMoon,dawnMoon,e);moon.intensity+=e*230;angelRim.intensity+=e*20;
      moonShafts.forEach(l=>{l.color.lerpColors(nightShaft,dawnShaft,e);l.intensity+=e*110;});
      (beamMaterial.uniforms.tint.value as THREE.Color).lerpColors(nightBeam,dawnBeam,e);beamMaterial.uniforms.strength.value+=e*1.6;
      gm.emissiveIntensity+=e*2.6;windowMat.emissive.lerpColors(nightWindow,dawnWindow,e);windowMat.emissiveIntensity+=e*1.4;
      ambient.color.lerpColors(nightSky,dawnSky,e);ambient.intensity+=e*.22;scene.environmentIntensity+=e*.06;
      if(scene.fog)scene.fog.color.lerp(dawnFog,e*.55);
      if(scene.background instanceof THREE.Color)scene.background.lerp(dawnFog,e*.4);
    }
    // Only declare darkness after the last candle and every silhouette source
    // are gone. The player torch is handled separately by the observation check.
    isPitchBlack=blackout===1&&relight===0&&!lampLit&&!powered&&emergencyLevel===0;
    dust.rotation.y=Math.sin(time*.025)*.02;dust.position.y=Math.sin(time*.06)*.08;
    cabinet.setPowered(powered);
    key.rotation.y=time*.25;
    annex.update(time,powered,frameDt,dawn,flash);
  }};
}
