import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { CRYPT_DOOR, CRYPT_FLOOR, TOWER_DOOR, GALLERY_FLOOR } from './levels';
import type { Obstacle } from './world';
import { softDot } from './cinematic';

/**
 * The rest of Saint Orison's (STORY.md, section 9): the watch-house, the crypt with
 * Orison's anchorhold and the 1887 chamber, the west tower with the passing bell,
 * and the churchyard beyond the gate. Built with the chapel's own helpers so its
 * static stone joins the chapel's merged batches.
 */
export type AnnexKit = {
  scene: THREE.Scene;
  rng: () => number;
  obstacles: Obstacle[];
  box: (w: number, h: number, d: number, x: number, y: number, z: number, m?: THREE.Material, solid?: boolean, ry?: number) => void;
  cylinder: (r: number, rt: number, h: number, x: number, y: number, z: number, m?: THREE.MeshStandardMaterial, segments?: number) => void;
  line: (points: THREE.Vector3[], radius: number, m?: THREE.Material) => void;
  arch: (cx: number, z: number, w: number, spring: number, rise: number, axis?: string, thickness?: number) => void;
  add: (g: THREE.BufferGeometry, m: THREE.Material, x?: number, y?: number, z?: number, rx?: number, ry?: number, rz?: number) => void;
  mats: Record<'stone' | 'floor' | 'wood' | 'trim' | 'darkStone' | 'metal' | 'brass' | 'black' | 'wax' | 'ceiling', THREE.MeshStandardMaterial>;
  weather: (m: THREE.MeshStandardMaterial, w: { grime: number; dampHeight?: number; moss?: number; puddles?: number }) => THREE.MeshStandardMaterial;
  prop: (name: string) => Promise<THREE.Group | null>;
};

/** The eighteen of the Little Mourners' plinths are buried in the churchyard (STORY.md, section 7). */
export const BURIED: readonly [string, number, number][] = [
  ['Constance Ashcombe', 9, 1889], ['Thomas Tucker', 41, 1887], ['William Tucker', 14, 1887], ['Samuel Heal', 38, 1887], ['James Heal', 12, 1887],
  ['John Coombes', 52, 1887], ['George Vowles', 27, 1887], ['Henry Vowles', 23, 1887], ['Albert Hext', 16, 1887], ['Frederick Pope', 33, 1887],
  ['Walter Gane', 45, 1887], ['Charles Gane', 13, 1887], ['Edwin Lovell', 29, 1887], ['Joseph Moxey', 61, 1887], ['Alfred Tapp', 19, 1887],
  ['Isaac Bryant', 35, 1887], ['Arthur Bryant', 12, 1887], ['Richard Plenty', 47, 1887],
];

/** Where the bell hangs in the belfry, over its hole in the gallery ceiling. */
export const BELL = new THREE.Vector3(0, 11.15, 19.6);
/** The sally of the bell rope, where a hand takes hold. */
export const BELL_ROPE = new THREE.Vector3(.18, GALLERY_FLOOR + 1.45, 19.75);
/** Prior Wakelin's sealed letter, on the ledge under the squint. */
export const LETTER = new THREE.Vector3(-5.72, CRYPT_FLOOR + 1.38, -27.42);
/** Ashcombe's last cylinder, on its machine in the chamber. */
export const LAST_CYLINDER = new THREE.Vector3(1.55, CRYPT_FLOOR + 1.05, -27.15);
/** The turret clock's movement in the ringing gallery. */
export const MOVEMENT = new THREE.Vector3(3.45, GALLERY_FLOOR + 1.05, 20.8);

/** Canvas text carved into stone: dark incised letters with a lit lower lip, on a transparent plane. */
function carved(text: string, w: number, h: number, size = 140, font = '600 {s}px "Cormorant Garamond", Georgia, serif') {
  const c = document.createElement('canvas');
  // About 700 texels a metre: crisp at reading distance without uploading megapixels per stone.
  c.width = Math.round(THREE.MathUtils.clamp(w * 700, 384, 2048)); c.height = Math.max(64, Math.round(c.width * h / w));
  const ctx = c.getContext('2d')!;
  const lines = text.split('\n');
  const s = Math.min(size * c.width / 2048, c.height / (lines.length * 1.25));
  ctx.font = font.replace('{s}', String(Math.round(s)));
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  lines.forEach((line, i) => {
    const y = c.height / 2 + (i - (lines.length - 1) / 2) * s * 1.2;
    const spaced = line.split('').join(String.fromCharCode(8202));
    ctx.fillStyle = 'rgba(235,228,210,.32)'; ctx.fillText(spaced, c.width / 2, y + s * .045);
    ctx.fillStyle = 'rgba(18,16,14,.82)'; ctx.fillText(spaced, c.width / 2, y);
  });
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  const m = new THREE.MeshStandardMaterial({ name: 'annex.carving', map: tex, transparent: true, roughness: .9, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h), m);
}

/** Text cut into a stone face, placed in the scene. */
export function inscribe(scene: THREE.Scene, text: string, w: number, h: number, x: number, y: number, z: number, ry: number, size?: number) {
  const m = carved(text, w, h, size); m.position.set(x, y, z); m.rotation.y = ry; scene.add(m); return m;
}

export async function buildAnnex(kit: AnnexKit) {
  const { scene, rng, box, cylinder, line, arch, add, mats } = kit;
  const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
  const indexed = (g: THREE.BufferGeometry) => (g.index ? g : mergeVertices(g));
  // Little indirect light reaches underground or up the tower: a constant occlusion
  // dims ambient and environment light there while lamps and torches light it fully.
  const occlusion = (k: number) => { const t = new THREE.DataTexture(new Uint8Array([k * 255, k * 255, k * 255, 255]), 1, 1); t.needsUpdate = true; return t; };
  const dim = (m: THREE.MeshStandardMaterial, k: number, name: string, w?: Parameters<AnnexKit['weather']>[1]) => {
    const c = m.clone(); c.name = name; c.aoMap = occlusion(k); c.aoMapIntensity = 1;
    if (w) kit.weather(c, w);
    return c;
  };
  const cryptStone = dim(mats.stone, .3, 'annex.cryptStone', { grime: .7, dampHeight: 1.6, moss: .35 });
  const cryptFloor = dim(mats.floor, .3, 'annex.cryptFloor', { grime: .6, puddles: .6 });
  const rock = dim(mats.darkStone, .25, 'annex.rock', { grime: .8, dampHeight: 2, moss: .2 });
  rock.normalScale.set(1.4, 1.4);
  const towerStone = dim(mats.stone, .45, 'annex.towerStone', { grime: .5 });
  const towerWood = dim(mats.wood, .45, 'annex.towerWood', { grime: .35 });
  const stations: { id: string; position: THREE.Vector3; object: THREE.Object3D; label: string }[] = [];
  const carving = (text: string, w: number, h: number, x: number, y: number, z: number, ry: number, size?: number) => {
    const m = carved(text, w, h, size); m.position.set(x, y, z); m.rotation.y = ry; scene.add(m); return m;
  };

  // ---- The watch-house ----------------------------------------------------------------
  // Where the watchmen slept between turns since 1889: Ambrose's cot and kettle.
  // Its door from the nave carries the psalm the watch was built on.
  carving('THE WATCHER SHALL NEITHER\nSLUMBER NOR SLEEP', 2.6, .5, -7.66, 3.3, -7, -Math.PI / 2, 120);
  carving('THE WATCH-HOUSE', 1.4, .22, -7.64, 3.1, -7, Math.PI / 2, 110);
  const watch = new THREE.Group(); watch.name = 'Watch-house'; scene.add(watch);
  {
    // Iron cot along the far wall: frame, sagging mattress, grey army blanket, pillow.
    const iron = mats.metal;
    const cx = -12.95, cz = -8.55, L = 1.92, W = .82, H = .42;
    for (const dz of [-L / 2, L / 2]) for (const dx of [-W / 2, W / 2]) cylinder(.016, .016, dz < 0 ? .78 : .62, cx + dx, (dz < 0 ? .78 : .62) / 2, cz + dz, iron, 8);
    for (const dx of [-W / 2, W / 2]) line([v(cx + dx, H, cz - L / 2), v(cx + dx, H, cz + L / 2)], .014, iron);
    for (const [dz, top] of [[-L / 2, .78], [L / 2, .62]] as const) {
      line([v(cx - W / 2, top, cz + dz), v(cx + W / 2, top, cz + dz)], .016, iron);
      for (let i = 1; i < 6; i++) line([v(cx - W / 2 + i * W / 6, H, cz + dz), v(cx - W / 2 + i * W / 6, top, cz + dz)], .008, iron);
    }
    const ticking = new THREE.MeshStandardMaterial({ name: 'annex.ticking', color: 0x8a8576, roughness: .95 });
    const mattress = new THREE.BoxGeometry(W - .04, .13, L - .06, 8, 2, 16), mp = mattress.attributes.position;
    for (let i = 0; i < mp.count; i++) { const x = mp.getX(i), z = mp.getZ(i), y = mp.getY(i); if (y > 0) mp.setY(i, y - .035 * Math.cos(x / W * Math.PI) * Math.cos(z / L * Math.PI)); }
    mattress.computeVertexNormals(); add(mattress, ticking, cx, H + .07, cz);
    const blanketMat = new THREE.MeshStandardMaterial({ name: 'annex.blanket', color: 0x4a4c48, roughness: 1, side: THREE.DoubleSide });
    const blanket = new THREE.PlaneGeometry(W + .22, 1.25, 16, 24), bp = blanket.attributes.position;
    for (let i = 0; i < bp.count; i++) {
      const x = bp.getX(i), y = bp.getY(i), edge = Math.max(0, Math.abs(x) - W / 2 + .02);
      bp.setZ(i, -edge * 2.2 + Math.sin(y * 9 + x * 4) * .012 + Math.sin(x * 23) * .006);
      bp.setX(i, Math.sign(x) * Math.min(Math.abs(x), W / 2 + .01));
    }
    blanket.computeVertexNormals(); add(blanket, blanketMat, cx, H + .145, cz + .28, -Math.PI / 2, 0, .015);
    const pillow = new THREE.SphereGeometry(.2, 16, 10); pillow.scale(1.35, .32, .8); add(pillow, ticking, cx, H + .19, cz - L / 2 + .3);
    kit.obstacles.push({ x: cx, z: cz, w: W + .1, d: L + .1, h: .8 });

    // A deal table under the window: primus stove and kettle, a tin mug, the 1941 jam jar.
    const tx = -9.15, tz = -3.95;
    box(1.1, .05, .62, tx, .76, tz, mats.wood, true); for (const [dx, dz] of [[-.5, -.26], [.5, -.26], [-.5, .26], [.5, .26]]) box(.05, .74, .05, tx + dx, .37, tz + dz, mats.wood);
    box(.4, .44, .05, tx - .9, .66, tz + .05, mats.wood); box(.4, .04, .4, tx - .9, .45, tz - .15, mats.wood, true);
    for (const [dx, dz] of [[-.18, -.33], [.18, -.33], [-.18, .03], [.18, .03]]) box(.035, .45, .035, tx - .9 + dx, .225, tz + dz, mats.wood);
    const tin = new THREE.MeshStandardMaterial({ name: 'annex.tin', color: 0x6d6a60, metalness: .7, roughness: .5 });
    const enamel = new THREE.MeshStandardMaterial({ name: 'annex.enamel', color: 0xd9d4c4, roughness: .35 });
    cylinder(.07, .065, .12, tx + .3, .845, tz, tin, 20); line([v(tx + .3 - .07, .91, tz), v(tx + .3 + .07, .91, tz)], .006, tin);
    const kettle = new THREE.LatheGeometry([[0, 0], [.09, 0], [.105, .03], [.1, .11], [.06, .155], [.02, .17], [0, .17]].map(([x, y]) => new THREE.Vector2(x, y)), 28);
    add(kettle, enamel, tx + .3, .905, tz);
    line([v(tx + .3, 1.075, tz - .07), v(tx + .3, 1.16, tz - .02), v(tx + .3, 1.16, tz + .02), v(tx + .3, 1.075, tz + .07)], .007, mats.black);
    line([v(tx + .39, .95, tz), v(tx + .45, 1.01, tz), v(tx + .47, 1.04, tz)], .011, enamel);
    const mug = new THREE.CylinderGeometry(.04, .036, .09, 18, 1, true); add(mug, enamel, tx - .05, .83, tz + .14);
    line([v(tx - .01, .855, tz + .14), v(tx + .02, .84, tz + .14), v(tx - .005, .81, tz + .14)], .006, enamel);
    // The jam jar Walter Hale knelt with in 1941, a candle stub still in it.
    const jarGlass = new THREE.MeshStandardMaterial({ name: 'annex.jarGlass', color: 0xdfe8e0, roughness: .08, transparent: true, opacity: .32, depthWrite: false });
    const jar = new THREE.Mesh(new THREE.LatheGeometry([[0, 0], [.04, 0], [.045, .01], [.045, .1], [.038, .115], [.038, .13]].map(([x, y]) => new THREE.Vector2(x, y)), 24), jarGlass);
    jar.position.set(tx - .3, .785, tz - .12); watch.add(jar);
    cylinder(.022, .022, .045, tx - .3, .807, tz - .12, mats.wax, 10);
    // The photograph of Ellis aged eight, in a cheap frame against the wall.
    const photo = new THREE.Group(); photo.position.set(tx + .02, .785, tz + .24); photo.rotation.set(-.2, Math.PI, 0); watch.add(photo);
    {
      const c = document.createElement('canvas'); c.width = 320; c.height = 420; const g = c.getContext('2d')!;
      // A faded summer print: sky, sea, a strip of sand, a small figure squinting into the sun.
      const sky = g.createLinearGradient(0, 0, 0, 260); sky.addColorStop(0, '#9fb4bf'); sky.addColorStop(1, '#d7d3c0'); g.fillStyle = sky; g.fillRect(0, 0, 320, 260);
      g.fillStyle = '#6f8a8c'; g.fillRect(0, 200, 320, 60); g.fillStyle = '#c9b48c'; g.fillRect(0, 255, 320, 165);
      g.filter = 'blur(2.2px)'; g.fillStyle = '#3d2f2a'; g.beginPath(); g.ellipse(168, 215, 20, 24, 0, 0, 7); g.fill();
      g.fillStyle = '#b4835f'; g.beginPath(); g.ellipse(168, 222, 15, 18, 0, 0, 7); g.fill();
      g.fillStyle = '#c4553d'; g.beginPath(); g.moveTo(140, 250); g.lineTo(196, 250); g.lineTo(204, 330); g.lineTo(132, 330); g.closePath(); g.fill();
      g.fillStyle = '#b4835f'; g.fillRect(146, 330, 14, 52); g.fillRect(176, 330, 14, 52); g.fillRect(124, 258, 12, 50); g.fillRect(200, 258, 12, 50);
      g.filter = 'none'; g.fillStyle = 'rgba(240,226,190,.22)'; g.fillRect(0, 0, 320, 420);
      for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(255,250,235,${rng() * .08})`; g.fillRect(rng() * 320, rng() * 420, 1, 1); }
      const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
      const print = new THREE.Mesh(new THREE.PlaneGeometry(.1, .13), new THREE.MeshStandardMaterial({ name: 'annex.photo', map: tex, roughness: .45 }));
      print.position.set(0, .085, .004); photo.add(print);
      const frame = new THREE.Mesh(new THREE.BoxGeometry(.13, .165, .012), new THREE.MeshStandardMaterial({ name: 'annex.frame', color: 0x2b2420, roughness: .5 }));
      frame.position.set(0, .085, -.003); photo.add(frame);
    }
    // Eleven birthday cards, stamped and addressed, never posted, tied with string.
    const cards = new THREE.Group(); cards.position.set(tx - .35, .785, tz + .16); cards.rotation.y = .5; watch.add(cards);
    {
      const c = document.createElement('canvas'); c.width = 512; c.height = 340; const g = c.getContext('2d')!;
      g.fillStyle = '#ddd2b8'; g.fillRect(0, 0, 512, 340);
      g.fillStyle = '#b84c3c'; g.fillRect(420, 22, 66, 78); g.strokeStyle = '#7d3a2d'; g.strokeRect(424, 26, 58, 70);
      g.fillStyle = '#2c2a40'; g.font = '46px "Nothing You Could Do", cursive'; g.fillText('Ellis Hale', 70, 190); g.font = '30px "Nothing You Could Do", cursive'; g.fillText('c/o the flat, Bristol', 96, 240);
      const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
      const envelope = new THREE.MeshStandardMaterial({ name: 'annex.envelope', map: tex, roughness: .92 });
      const paper = new THREE.MeshStandardMaterial({ name: 'annex.envelopeEdge', color: 0xd5c9ad, roughness: .95 });
      for (let i = 0; i < 11; i++) {
        const e = new THREE.Mesh(new THREE.BoxGeometry(.16, .004, .108), [paper, paper, envelope, paper, paper, paper]);
        e.position.set((rng() - .5) * .008, .002 + i * .0042, (rng() - .5) * .008); e.rotation.y = (rng() - .5) * .08; cards.add(e);
      }
      for (const z of [-.03, .03]) { const s = new THREE.Mesh(new THREE.BoxGeometry(.166, .05, .003), new THREE.MeshStandardMaterial({ name: 'annex.string', color: 0xb9a27a, roughness: 1 })); s.position.set(0, .023, z); cards.add(s); }
    }
    // A shelf over the cot: a wireless, tea, two paperbacks; a calendar left at April.
    box(1.4, .035, .24, -13.48, 1.55, -8.55, mats.wood);
    for (const z of [-9.1, -8.0]) box(.03, .14, .03, -13.56, 1.49, z, mats.metal);
    box(.12, .2, .27, -13.47, 1.67, -8.95, new THREE.MeshStandardMaterial({ name: 'annex.wireless', color: 0x3a2a1f, roughness: .55 }));
    cylinder(.05, .05, .13, -13.48, 1.635, -8.55, tin, 16);
    const calendar = document.createElement('canvas'); calendar.width = 256; calendar.height = 360;
    {
      const g = calendar.getContext('2d')!; g.fillStyle = '#e4ddc8'; g.fillRect(0, 0, 256, 360); g.fillStyle = '#5d6a4a'; g.fillRect(0, 0, 256, 150);
      g.fillStyle = '#26221d'; g.font = '600 30px "Cormorant Garamond", Georgia, serif'; g.textAlign = 'center'; g.fillText('APRIL 2026', 128, 182);
      g.font = '15px Georgia, serif';
      for (let d = 1; d <= 30; d++) { const col = (d + 2) % 7, row = Math.floor((d + 2) / 7); g.fillText(String(d), 22 + col * 35, 214 + row * 28); if (d < 17) { g.strokeStyle = 'rgba(60,40,30,.6)'; g.beginPath(); g.moveTo(12 + col * 35, 216 + row * 28); g.lineTo(32 + col * 35, 202 + row * 28); g.stroke(); } }
      g.strokeStyle = '#8d2a1f'; g.lineWidth = 2; g.beginPath(); g.arc(22 + ((17 + 2) % 7) * 35, 209 + Math.floor((17 + 2) / 7) * 28, 13, 0, 7); g.stroke();
    }
    const calTex = new THREE.CanvasTexture(calendar); calTex.colorSpace = THREE.SRGBColorSpace;
    const cal = new THREE.Mesh(new THREE.PlaneGeometry(.26, .36), new THREE.MeshStandardMaterial({ name: 'annex.calendar', map: calTex, roughness: .9 }));
    cal.position.set(-13.59, 1.25, -6.2); cal.rotation.y = Math.PI / 2; watch.add(cal);
    stations.push(
      { id: 'photo', position: v(tx + .02, .9, tz + .24), object: photo, label: 'A PHOTOGRAPH' },
      { id: 'cards', position: v(tx - .35, .82, tz + .16), object: cards, label: 'ELEVEN BIRTHDAY CARDS' },
      { id: 'jar', position: v(tx - .3, .85, tz - .12), object: jar, label: 'A JAM JAR' },
    );
  }
  // The stub in the jar is lit: one small flame kept by habit.
  const jarLight = new THREE.PointLight(0xffb36b, 1.1, 5.5, 2); jarLight.position.set(-9.45, 1.12, -4.07); scene.add(jarLight);

  // Constance Ashcombe's photograph in the archive: a little girl in white, her eyes
  // painted open on the plate (Ashcombe's last cylinder says why).
  const portrait = new THREE.Group(); portrait.position.set(-13.56, 1.62, 5.75); portrait.rotation.y = Math.PI / 2; scene.add(portrait);
  {
    const c = document.createElement('canvas'); c.width = 360; c.height = 520; const g = c.getContext('2d')!;
    const bg = g.createRadialGradient(180, 230, 30, 180, 260, 300); bg.addColorStop(0, '#b59a72'); bg.addColorStop(.7, '#7a6141'); bg.addColorStop(1, '#3a2c1d'); g.fillStyle = bg; g.fillRect(0, 0, 360, 520);
    g.filter = 'blur(1.4px)';
    g.fillStyle = '#5a4630'; g.fillRect(70, 300, 220, 30); g.fillRect(84, 330, 16, 120); g.fillRect(262, 330, 16, 120);
    g.fillStyle = '#e8dcc4'; g.beginPath(); g.moveTo(150, 205); g.quadraticCurveTo(105, 300, 112, 410); g.lineTo(250, 410); g.quadraticCurveTo(255, 300, 212, 205); g.closePath(); g.fill();
    g.fillStyle = '#2b2016'; g.beginPath(); g.ellipse(181, 150, 46, 54, 0, 0, 7); g.fill();
    g.fillStyle = '#d9c8aa'; g.beginPath(); g.ellipse(181, 165, 34, 43, 0, 0, 7); g.fill();
    g.fillStyle = '#e4d6bc'; g.fillRect(166, 200, 30, 18);
    g.filter = 'none';
    // The painted eyes: too dark, too round, perfectly still.
    for (const x of [167, 195]) { g.fillStyle = '#16100b'; g.beginPath(); g.ellipse(x, 160, 6.5, 5.2, 0, 0, 7); g.fill(); g.fillStyle = 'rgba(255,250,235,.85)'; g.beginPath(); g.arc(x + 1.8, 158.4, 1.3, 0, 7); g.fill(); }
    g.fillStyle = 'rgba(70,40,30,.5)'; g.fillRect(174, 184, 14, 2);
    for (let i = 0; i < 2600; i++) { g.fillStyle = `rgba(${rng() > .5 ? '255,245,220' : '30,20,10'},${rng() * .07})`; g.fillRect(rng() * 360, rng() * 520, 1 + rng() * 2, 1 + rng() * 2); }
    const vig = g.createRadialGradient(180, 260, 120, 180, 260, 320); vig.addColorStop(0, 'rgba(0,0,0,0)'); vig.addColorStop(1, 'rgba(25,15,6,.75)'); g.fillStyle = vig; g.fillRect(0, 0, 360, 520);
    g.fillStyle = '#2d2318'; g.font = 'italic 18px "Cormorant Garamond", Georgia, serif'; g.textAlign = 'center'; g.fillText('C. A.   1889', 180, 500);
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
    const plate = new THREE.Mesh(new THREE.PlaneGeometry(.27, .39), new THREE.MeshStandardMaterial({ name: 'annex.portrait', map: tex, roughness: .35 }));
    plate.position.z = .018; portrait.add(plate);
    const frame = new THREE.Mesh(new THREE.BoxGeometry(.37, .5, .03), new THREE.MeshStandardMaterial({ name: 'annex.portraitFrame', color: 0x2a1a10, roughness: .45 })); portrait.add(frame);
    const gilt = new THREE.Mesh(new THREE.BoxGeometry(.3, .42, .032), mats.brass); gilt.position.z = .002; portrait.add(gilt);
  }
  stations.push({ id: 'portrait', position: v(-13.45, 1.62, 5.75), object: portrait, label: 'A PHOTOGRAPH' });

  // ---- The crypt ----------------------------------------------------------------------
  // Down sixteen steps from the sanctuary's north corner, under the apse.
  const F = CRYPT_FLOOR, sx0 = CRYPT_DOOR.x0, sx1 = CRYPT_DOOR.x1, scx = (sx0 + sx1) / 2, sw = sx1 - sx0;
  {
    // The door: a low pointed arch in the east wall.
    arch(scx, -15.66, sw + .16, 2.0, .62, 'x', .07);
    for (const x of [sx0 - .08, sx1 + .08]) box(.16, 2.0, .2, x, 1.0, -15.68, mats.trim);
    const steps = 16, rise = -F / steps, run = 5 / steps;
    for (let i = 0; i < steps; i++) box(sw, rise, run + .02, scx, -rise * (i + .5), -16.3 - run * (i + .5), cryptStone);
    // Treads cast a step pattern down both walls: one stringer each side.
    for (const x of [sx0 - .2, sx1 + .2]) box(.4, 6, 4.75, x, -.2, -18.53, cryptStone, true);
    // The vault over the stair falls with it.
    for (let i = 0; i < 8; i++) box(sw + .4, .3, .66, scx, 2.45 - i * .4, -16.6 - i * .625, cryptStone);
  }
  // The undercroft: a low barrel vault on transverse ribs, two abbots' tomb chests.
  {
    const x0 = -7.4, x1 = .6, z0 = -26.2, z1 = -20.8, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
    box(x1 - x0 + .8, .3, z1 - z0 + .8, cx, F - .15, cz, cryptFloor);
    // Walls, with the stair's mouth, the anchorhold door and the breach of 1887.
    const north: [number, number][] = [[x0 - .4, sx0], [sx1, x1 + .4]];
    for (const [a, b] of north) box(b - a, 2.8, .4, (a + b) / 2, F + 1.4, z1 + .2, cryptStone, true);
    box(.4, 2.8, z1 - z0 + .8, x1 + .2, F + 1.4, cz, cryptStone, true);
    box(.4, 2.8, 8.4, x0 - .2, F + 1.4, -24.6, cryptStone, true);
    const south: [number, number][] = [[x0 - .4, -6.85], [-6.0, -1.5], [.1, x1 + .4]];
    for (const [a, b] of south) box(b - a, 2.8, .4, (a + b) / 2, F + 1.4, z0 - .0, cryptStone, true);
    box(.85, .75, .4, -6.425, F + 2.4, z0, cryptStone); box(1.6, .5, .4, -.7, F + 2.55, z0, cryptStone);
    // Barrel vault along the room, springing from the side walls.
    const pos: number[] = [], uv: number[] = [], idx: number[] = [];
    for (let j = 0; j < 2; j++) for (let i = 0; i <= 24; i++) { const t = i / 24; pos.push(x0 - .2 + j * (x1 - x0 + .4), F + 1.65 + 1.15 * Math.sin(Math.PI * t) ** .8, z0 + (z1 - z0) * t); uv.push(j * 3, t * 2); }
    for (let i = 0; i < 24; i++) idx.push(i, i + 1, i + 25, i + 1, i + 26, i + 25);
    const vault = new THREE.BufferGeometry(); vault.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); vault.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); vault.setIndex(idx); vault.computeVertexNormals();
    const vaultMesh = new THREE.Mesh(vault, cryptStone.clone()); (vaultMesh.material as THREE.MeshStandardMaterial).side = THREE.DoubleSide; vaultMesh.receiveShadow = true; scene.add(vaultMesh);
    for (let x = x0 + .9; x < x1; x += 1.6) line(Array.from({ length: 17 }, (_, i) => { const t = i / 16; return v(x, F + 1.65 + 1.15 * Math.sin(Math.PI * t) ** .8 - .06, z0 + (z1 - z0) * t); }), .09, cryptStone);
    // Tomb chests with worn crosses on their lids.
    for (const [x, z] of [[-3.6, -21.35], [-1.2, -21.35]]) {
      box(1.9, .72, .8, x, F + .36, z, cryptStone, true); box(2.0, .1, .9, x, F + .77, z, cryptStone);
      for (let i = 0; i < 4; i++) box(.34, .5, .02, x - .69 + i * .46, F + .38, z + .41, rock);
      line([v(x - .6, F + .83, z), v(x + .6, F + .83, z)], .022, cryptStone); line([v(x - .42, F + .83, z - .2), v(x - .42, F + .83, z + .2)], .022, cryptStone);
    }
    // A small altar at the east end.
    box(.6, .95, 1.3, .25, F + .475, -23.5, cryptStone, true); box(.7, .08, 1.4, .25, F + .99, -23.5, cryptStone);
    // Ashcombe's men shored the breach with pit props.
    for (const x of [-1.62, .22]) box(.16, 2.7, .16, x, F + 1.35, -26.0, mats.wood);
    box(2.0, .18, .2, -.7, F + 2.6, -26.0, mats.wood);
    for (let i = 0; i < 40; i++) { const g = indexed(new THREE.DodecahedronGeometry(.04 + rng() * .14, 0)); g.scale(1, .5 + rng() * .4, 1); add(g, rock, -1.6 + rng() * 2.2, F + .05, -26.1 - rng() * 1.6, rng(), rng() * 6, rng()); }
  }
  // Orison's anchorhold: a cell the width of a kneeling woman, and a squint in its east
  // wall aimed at the four. She watched them through it for forty winters.
  {
    const x0 = -7.4, x1 = -5.45, z0 = -28.6, z1 = -26.2;
    box(x1 - x0 + .4, .3, z1 - z0 + .4, (x0 + x1) / 2, F - .15, (z0 + z1) / 2, cryptFloor);
    box(x1 - x0 + .8, .4, .4, (x0 + x1) / 2, F + 1.4, z0 - .2, cryptStone, true);
    box(.4, 2.8, z1 - z0 + .4, x0 - .2, F + 1.4, (z0 + z1) / 2, cryptStone, true);
    // The east wall, solid but for the squint: a slit splayed toward the chamber.
    const sq = { z: -27.42, y: F + 1.6, h: .42, w: .14 };
    box(.3, 2.8, sq.z - sq.w / 2 - z0, x1 + .15, F + 1.4, (z0 + sq.z - sq.w / 2) / 2, cryptStone, true);
    box(.3, 2.8, z1 - (sq.z + sq.w / 2), x1 + .15, F + 1.4, (sq.z + sq.w / 2 + z1) / 2, cryptStone, true);
    box(.3, sq.y - sq.h / 2 - F, sq.w, x1 + .15, F + (sq.y - sq.h / 2 - F) / 2, sq.z, cryptStone);
    box(.3, F + 2.8 - sq.y - sq.h / 2, sq.w, x1 + .15, sq.y + sq.h / 2 + (F + 2.8 - sq.y - sq.h / 2) / 2, sq.z, cryptStone);
    box(x1 - x0 + .8, .3, z1 - z0 + .8, (x0 + x1) / 2, F + 2.25, (z0 + z1) / 2, cryptStone);
    // A worn kneeling step, a stone ledge under the squint, and forty winters scratched in fives.
    box(.7, .14, .9, x1 - .55, F + .07, sq.z, cryptStone, true);
    box(.26, .06, .5, x1 - .13, sq.y - .32, sq.z, cryptStone);
    const tally = document.createElement('canvas'); tally.width = 1024; tally.height = 512;
    {
      const g = tally.getContext('2d')!; g.strokeStyle = 'rgba(20,18,16,.75)'; g.lineCap = 'round';
      for (let i = 0; i < 8; i++) {
        const ox = 60 + (i % 4) * 230, oy = 80 + Math.floor(i / 4) * 230;
        g.lineWidth = 7; for (let k = 0; k < 4; k++) { g.beginPath(); g.moveTo(ox + k * 32 + rng() * 6, oy + rng() * 8); g.lineTo(ox + k * 32 + rng() * 8, oy + 130 + rng() * 10); g.stroke(); }
        g.lineWidth = 6; g.beginPath(); g.moveTo(ox - 14, oy + 104); g.lineTo(ox + 124, oy + 22); g.stroke();
      }
    }
    const tallyTex = new THREE.CanvasTexture(tally); tallyTex.colorSpace = THREE.SRGBColorSpace;
    const marks = new THREE.Mesh(new THREE.PlaneGeometry(.9, .45), new THREE.MeshStandardMaterial({ name: 'annex.tally', map: tallyTex, transparent: true, depthWrite: false, roughness: 1, polygonOffset: true, polygonOffsetFactor: -2 }));
    marks.position.set(x0 + .005, F + 1.35, -27.4); marks.rotation.y = Math.PI / 2; scene.add(marks);
  }
  // The letter: folded vellum under a disc of red wax, on the ledge.
  const letter = new THREE.Group(); letter.position.copy(LETTER).setY(LETTER.y - .03); letter.rotation.y = -.25; scene.add(letter);
  {
    const vellum = new THREE.Mesh(new THREE.BoxGeometry(.16, .012, .11), new THREE.MeshStandardMaterial({ name: 'annex.vellum', color: 0xc9b98e, roughness: .9 }));
    vellum.position.y = .006; letter.add(vellum);
    const seal = new THREE.Mesh(new THREE.CylinderGeometry(.022, .024, .008, 18), new THREE.MeshStandardMaterial({ name: 'annex.seal', color: 0x7a1a12, roughness: .4 }));
    seal.position.y = .015; letter.add(seal);
  }
  stations.push({ id: 'letter', position: LETTER.clone(), object: letter, label: 'A LETTER UNDER WAX' });
  // The chamber the charge opened in 1887: raw quarry rock, and four empty plinths.
  const plinths: THREE.Vector3[] = [];
  {
    const x0 = -5.15, x1 = 2.6, z0 = -31.6, z1 = -26.2, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
    box(x1 - x0 + .6, .3, z1 - z0 + .6, cx, F - .2, cz, rock);
    // Rock walls and roof: subdivided planes pushed about by layered noise, drill scars and all.
    const noise = (x: number, y: number, z: number) => Math.sin(x * 2.1 + Math.sin(z * 1.3)) * .16 + Math.sin(y * 3.7 + x) * .09 + Math.sin(z * 5.3 + y * 2.2) * .05 + (rng() - .5) * .03;
    const face = (w: number, h: number, place: (u: number, t: number) => THREE.Vector3, normal: THREE.Vector3) => {
      const g = new THREE.PlaneGeometry(w, h, Math.round(w * 6), Math.round(h * 6)), p = g.attributes.position;
      for (let i = 0; i < p.count; i++) { const q = place(p.getX(i), p.getY(i)); const n = noise(q.x, q.y, q.z); p.setXYZ(i, q.x + normal.x * n, q.y + normal.y * n, q.z + normal.z * n); }
      g.computeVertexNormals(); add(g, rock);
    };
    const top = F + 3.0;
    face(x1 - x0, top - F + .3, (u, t) => v(cx + u, F + (top - F) / 2 + t, z0), v(0, 0, 1));
    face(z1 - z0, top - F + .3, (u, t) => v(x1, F + (top - F) / 2 + t, cz + u), v(-1, 0, 0));
    face(x1 - x0, z1 - z0, (u, t) => v(cx + u, top, cz + t), v(0, -1, 0));
    kit.obstacles.push({ x: cx, z: z0 - .3, w: x1 - x0 + 1, d: .6, h: top, y0: F }, { x: x1 + .3, z: cz, w: .6, d: z1 - z0 + 1, h: top, y0: F });
    // The undercroft's south wall is the chamber's north; the anchorhold wall its west.
    for (let i = 0; i < 70; i++) { const g = indexed(new THREE.DodecahedronGeometry(.05 + rng() * .2, 0)); g.scale(1, .45 + rng() * .4, 1); const edge = rng() < .5; add(g, rock, edge ? x1 - .2 - rng() * .6 : x0 + rng() * (x1 - x0), F + .06, edge ? z0 + rng() * (z1 - z0) : z0 + .2 + rng() * .8, rng(), rng() * 6, rng()); }
    // A fissure in the quarry face lets a thread of moonlight down onto the plinths.
    const fissure = new THREE.PointLight(0x8ea9c6, 2.4, 8, 2); fissure.position.set(-.7, top - .35, -29.4); scene.add(fissure);
    const crack = new THREE.Mesh(new THREE.PlaneGeometry(.09, 1.6), new THREE.MeshBasicMaterial({ name: 'annex.fissure', color: 0x6f86a0, fog: false }));
    crack.position.set(-.7, top - .12, -29.4); crack.rotation.set(Math.PI / 2, 0, .5); scene.add(crack);
    // Four plinths in an arc facing the squint, each with its iron ring, empty.
    const squint = v(-5.3, 0, -27.42);
    [[-3.3, -29.9], [-1.55, -30.55], [.25, -30.55], [1.85, -29.75]].forEach(([x, z], i) => {
      const yaw = Math.atan2(squint.x - x, squint.z - z);
      box(.95, .7, .95, x, F + .35, z, cryptStone, true); box(1.08, .1, 1.08, x, F + .75, z, cryptStone); box(1.1, .12, 1.1, x, F + .06, z, cryptStone);
      const ring = new THREE.TorusGeometry(.07, .012, 8, 20); add(ring, mats.metal, x + Math.sin(yaw) * .49, F + .45, z + Math.cos(yaw) * .49, 0, yaw, 0);
      carving(['I', 'II', 'III', 'IV'][i], .3, .16, x + Math.sin(yaw) * .481, F + .55, z + Math.cos(yaw) * .481, yaw, 120);
      plinths.push(v(x, F + .8, z));
    });
    // Ashcombe came down here at the end with his recording machine.
    const cyl = new THREE.Group(); cyl.position.copy(LAST_CYLINDER).setY(F); cyl.rotation.y = -2.4; scene.add(cyl);
    box(.6, .5, .45, LAST_CYLINDER.x, F + .25, LAST_CYLINDER.z, mats.wood, true);
    {
      const caseMat = new THREE.MeshStandardMaterial({ name: 'annex.phonographCase', color: 0x2a170e, roughness: .5 });
      const base = new THREE.Mesh(new THREE.BoxGeometry(.32, .14, .22), caseMat); base.position.y = .57; cyl.add(base);
      const wax = new THREE.Mesh(new THREE.CylinderGeometry(.03, .03, .14, 24), new THREE.MeshStandardMaterial({ name: 'annex.waxCylinder', color: 0x1d1612, roughness: .3 }));
      wax.rotation.z = Math.PI / 2; wax.position.set(0, .67, .02); cyl.add(wax);
      const horn = new THREE.Mesh(new THREE.LatheGeometry(Array.from({ length: 16 }, (_, i) => { const t = i / 15; return new THREE.Vector2(.01 + t ** 2.6 * .15, t * .36); }), 30), new THREE.MeshStandardMaterial({ name: 'annex.horn', color: 0x2c2b28, metalness: .7, roughness: .45, side: THREE.DoubleSide }));
      horn.position.set(.03, .7, -.02); horn.rotation.x = -1.1; cyl.add(horn);
    }
    stations.push({ id: 'cylinder', position: LAST_CYLINDER.clone(), object: cyl, label: 'PLAY THE LAST CYLINDER' });
  }

  // ---- The west tower ------------------------------------------------------------------
  // Over the porch: the stair hall, the ringing gallery that looks down the nave, and
  // above it the belfry with the passing bell.
  const G = GALLERY_FLOOR, tz0 = 16.25, tz1 = 22.0, tx0 = -7.4, tx1 = 4.6, top = 13.6;
  {
    const tcx = (tx0 + tx1) / 2, tcz = (tz0 + tz1) / 2;
    // Outer walls: north (stair side), south, and the west face with the porch arch.
    box(.4, top, tz1 - tz0 + .8, tx0 - .2, top / 2, tcz, towerStone, true);
    box(.4, top, tz1 - tz0 + .8, tx1 + .2, top / 2, tcz, towerStone, true);
    box(-1.75 - (tx0 - .4), top, .4, (tx0 - .4 - 1.75) / 2, top / 2, tz1 + .2, towerStone, true);
    // South of the arch the wall keeps a lancet at gallery height (x 2.15..3.05).
    const lw = { x0: 2.15, x1: 3.05, y0: G + 1.05, y1: G + 2.95 };
    box(lw.x0 - 1.75, top, .4, (1.75 + lw.x0) / 2, top / 2, tz1 + .2, towerStone, true);
    box(tx1 + .4 - lw.x1, top, .4, (lw.x1 + tx1 + .4) / 2, top / 2, tz1 + .2, towerStone, true);
    box(lw.x1 - lw.x0, lw.y0, .4, (lw.x0 + lw.x1) / 2, lw.y0 / 2, tz1 + .2, towerStone, true);
    box(lw.x1 - lw.x0, top - lw.y1, .4, (lw.x0 + lw.x1) / 2, (lw.y1 + top) / 2, tz1 + .2, towerStone);
    for (const y of [lw.y0 + .6, lw.y0 + 1.2]) box(lw.x1 - lw.x0, .025, .025, (lw.x0 + lw.x1) / 2, y, tz1 + .05, mats.metal);
    box(.025, lw.y1 - lw.y0, .025, (lw.x0 + lw.x1) / 2, (lw.y0 + lw.y1) / 2, tz1 + .05, mats.metal);
    box(3.5, top - 4.1, .4, 0, 4.1 + (top - 4.1) / 2, tz1 + .2, towerStone);
    arch(0, tz1 + .02, 3.5, 2.9, 1.2, 'x', .12); arch(0, tz1 + .4, 3.5, 2.9, 1.2, 'x', .12);
    // A parapet and corner pinnacles against the sky.
    for (const [a, b, z] of [[tx0 - .4, tx1 + .4, tz0 - .1], [tx0 - .4, tx1 + .4, tz1 + .3]] as const) box(b - a, .9, .3, (a + b) / 2, top + .45, z, towerStone);
    for (const x of [tx0 - .25, tx1 + .25]) box(.3, .9, tz1 - tz0 + .6, x, top + .45, tcz, towerStone);
    for (const [x, z] of [[tx0 - .3, tz0 - .1], [tx1 + .3, tz0 - .1], [tx0 - .3, tz1 + .3], [tx1 + .3, tz1 + .3]]) { box(.5, 1.4, .5, x, top + .7, z, towerStone); add(new THREE.ConeGeometry(.3, .9, 4), towerStone, x, top + 1.85, z, 0, Math.PI / 4, 0); }
    box(tx1 - tx0 + .8, .3, tz1 - tz0 + .8, tcx, top - .1, tcz, towerStone);
    // Stair hall: the spine between the flights, the wall to the porch, the treads.
    box(.2, G, 3.9, -6.1, G / 2, 18.35, towerStone, true);
    box(.2, G, tz1 - tz0, -4.75, G / 2, tcz, towerStone);
    box(.2, 9.4 - G, tz1 - 17.4, -4.75, G + (9.4 - G) / 2, (17.4 + tz1) / 2, towerStone);
    kit.obstacles.push({ x: -4.75, z: (17.4 + tz1) / 2, w: .22, d: tz1 - 17.4, h: 9.4 });
    const flight = (x0: number, x1: number, zA: number, yA: number, zB: number, yB: number, n: number) => {
      const run = (zB - zA) / n, rise = (yB - yA) / n;
      for (let i = 0; i < n; i++) { const y = yA + rise * (i + 1); box(x1 - x0, Math.max(.05, y), Math.abs(run) + .015, (x0 + x1) / 2, y / 2, zA + run * (i + .5), towerStone); }
    };
    flight(tx0, -6.2, 16.4, 0, 20.8, G / 2, 14);
    box(-4.85 - tx0, G / 2, tz1 - 20.8, (tx0 - 4.85) / 2, G / 4, (20.8 + tz1) / 2, towerStone);
    flight(-6.0, -4.85, 20.8, G / 2, 17.4, G, 14);
    box(-4.85 + 6.0, G, 17.4 - tz0, -5.425, G / 2, (tz0 + 17.4) / 2, towerStone);
    // A handrail rope on iron eyes up each flight.
    line([v(tx0 + .06, 1.0, 16.6), v(tx0 + .06, G / 2 + 1.0, 20.8)], .02, new THREE.MeshStandardMaterial({ name: 'annex.rope', color: 0x8a7552, roughness: 1 }));
    // The tower door from the nave.
    arch((TOWER_DOOR.x0 + TOWER_DOOR.x1) / 2, 15.74, TOWER_DOOR.x1 - TOWER_DOOR.x0 + .14, 2.0, .5, 'x', .06);
    // Ringing gallery: boarded floor on beams over the porch, a low ceiling with the bell hole.
    box(tx1 + 4.85, .2, tz1 - tz0, (tx1 - 4.85) / 2, G - .1, tcz, towerWood);
    for (let z = tz0 + .5; z < tz1; z += 1.1) box(tx1 + 4.85, .22, .2, (tx1 - 4.85) / 2, G - .3, z, towerWood);
    const hole = { x: BELL.x, z: BELL.z, s: 1.3 };
    for (const [a, b] of [[tx0 - .2, hole.x - hole.s / 2], [hole.x + hole.s / 2, tx1 + .2]] as const) box(b - a, .25, tz1 - tz0, (a + b) / 2, 9.5, tcz, towerWood);
    box(hole.s, .25, hole.z - hole.s / 2 - tz0, hole.x, 9.5, (tz0 + hole.z - hole.s / 2) / 2, towerWood);
    box(hole.s, .25, tz1 - hole.z - hole.s / 2, hole.x, 9.5, (hole.z + hole.s / 2 + tz1) / 2, towerWood);
    // A lancet in the west wall looks out over the churchyard and the hill.
    arch(2.6, tz1 - .01, .9, G + 2.5, .4, 'x', .05);
    // Belfry openings with louvres on three faces.
    for (const x of [-2.8, 2.8]) { for (let i = 0; i < 7; i++) box(1.3, .04, .32, x, 10.6 + i * .3, tz1 + .2, towerWood, false); }
  }
  // The passing bell: a bronze bell on its headstock, with a wheel and a rope through the hole.
  const bell = new THREE.Group(); bell.name = 'Passing bell'; bell.position.copy(BELL); scene.add(bell);
  const bellSwing = new THREE.Group(); bell.add(bellSwing);
  {
    const bronze = new THREE.MeshStandardMaterial({ name: 'annex.bronze', color: 0x6d5a3a, metalness: .85, roughness: .38 });
    const profile = [[0, .62], [.12, .61], [.2, .56], [.24, .45], [.26, .25], [.31, .05], [.42, -.16], [.47, -.27], [.46, -.31], [.38, -.3], [.35, -.2], [.3, .0], [.2, .4], [.0, .48]].map(([r, y]) => new THREE.Vector2(r, y));
    const shell = new THREE.Mesh(new THREE.LatheGeometry(profile, 48), bronze); shell.castShadow = true; bellSwing.add(shell);
    const clapper = new THREE.Mesh(new THREE.SphereGeometry(.07, 16, 12), mats.metal); clapper.position.y = -.12; bellSwing.add(clapper);
    const stock = new THREE.Mesh(new THREE.BoxGeometry(.24, .22, 1.3), mats.wood); stock.position.y = .72; bellSwing.add(stock);
    const wheel = new THREE.Mesh(new THREE.TorusGeometry(.62, .03, 8, 40), mats.wood); wheel.rotation.y = Math.PI / 2; wheel.position.set(.32, .5, 0); bellSwing.add(wheel);
    for (const z of [-.7, .7]) { const frame = new THREE.Mesh(new THREE.BoxGeometry(.18, 2.0, .18), mats.wood); frame.position.set(0, .2, z); bell.add(frame); }
    const beam = new THREE.Mesh(new THREE.BoxGeometry(2.4, .2, 2.0), mats.wood); beam.position.y = -1.4; bell.add(beam);
  }
  const ropeMat = new THREE.MeshStandardMaterial({ name: 'annex.rope', color: 0x8a7552, roughness: 1 });
  const rope = new THREE.Mesh(new THREE.CylinderGeometry(.014, .014, BELL.y + .5 - (G + .85), 8), ropeMat);
  rope.position.set(BELL_ROPE.x, (BELL.y + .5 + G + .85) / 2, BELL_ROPE.z); scene.add(rope);
  const sally = new THREE.Mesh(new THREE.CylinderGeometry(.034, .034, .55, 12), new THREE.MeshStandardMaterial({ name: 'annex.sally', color: 0x8c2b25, roughness: .95 }));
  sally.position.copy(BELL_ROPE); scene.add(sally);
  stations.push({ id: 'bell', position: BELL_ROPE.clone(), object: sally, label: 'THE PASSING BELL' });
  // The movement of Ashcombe's electric clock: iron frame, wheels and an escapement.
  const movement = new THREE.Group(); movement.position.copy(MOVEMENT).setY(G); scene.add(movement);
  const wheels: THREE.Mesh[] = [];
  {
    box(1.3, .06, .7, MOVEMENT.x, G + .78, MOVEMENT.z, mats.wood); for (const [dx, dz] of [[-.6, -.3], [.6, -.3], [-.6, .3], [.6, .3]]) box(.06, .78, .06, MOVEMENT.x + dx, G + .39, MOVEMENT.z + dz, mats.wood);
    kit.obstacles.push({ x: MOVEMENT.x, z: MOVEMENT.z, w: 1.3, d: .7, h: G + .85 });
    const iron = new THREE.MeshStandardMaterial({ name: 'annex.castIron', color: 0x2b2d2b, metalness: .75, roughness: .55 });
    for (const z of [-.16, .16]) { const plate = new THREE.Mesh(new THREE.BoxGeometry(.8, .55, .03), iron); plate.position.set(0, 1.12, z); movement.add(plate); }
    const gear = (r: number, teeth: number) => {
      const shape = new THREE.Shape();
      for (let i = 0; i <= teeth * 2; i++) { const a = i / (teeth * 2) * Math.PI * 2, rr = i % 2 ? r : r * .9; i ? shape.lineTo(Math.cos(a) * rr, Math.sin(a) * rr) : shape.moveTo(Math.cos(a) * rr, Math.sin(a) * rr); }
      const hole = new THREE.Path(); hole.absarc(0, 0, r * .55, 0, Math.PI * 2, true); shape.holes.push(hole);
      return indexed(new THREE.ExtrudeGeometry(shape, { depth: .012, bevelEnabled: false }));
    };
    for (const [x, y, r, n] of [[-.2, 1.2, .16, 48], [.12, 1.05, .1, 30], [.28, 1.25, .07, 20], [-.05, .95, .06, 16]] as const) {
      const w = new THREE.Mesh(gear(r, n), new THREE.MeshStandardMaterial({ name: 'annex.brassWheel', color: 0x8a7444, metalness: .85, roughness: .4 }));
      w.position.set(x, y, -.006); movement.add(w); wheels.push(w);
      const arbor = new THREE.Mesh(new THREE.CylinderGeometry(.008, .008, .36, 8), iron); arbor.rotation.x = Math.PI / 2; arbor.position.set(x, y, 0); movement.add(arbor);
    }
    const crutch = new THREE.Mesh(new THREE.BoxGeometry(.012, .5, .012), iron); crutch.position.set(.0, .7, .2); movement.add(crutch);
  }
  // The gallery's front: Saint Orison's name on the parapet, seen from the nave below.
  stations.push({ id: 'movement', position: MOVEMENT.clone(), object: movement, label: 'THE CLOCK’S MOVEMENT' });

  // ---- The churchyard ------------------------------------------------------------------
  // The porch floor, then the hill falling away to the village below.
  box(9.2, .2, tz1 - tz0 + .4, (-4.6 + 4.6) / 2, -.1, (tz0 + tz1) / 2, mats.floor);
  for (const x of [-4.35, 4.35]) box(.42, .45, 4.6, x, .225, 19.1, mats.trim);
  // Turf: a canvas of blades, clover and bare earth, tiled down the hill.
  const turfMap = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 512; const g = c.getContext('2d')!;
    g.fillStyle = '#3d4a2c'; g.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 9000; i++) {
      const x = rng() * 512, y = rng() * 512, l = 4 + rng() * 10, a = -Math.PI / 2 + (rng() - .5) * .9, shade = rng();
      g.strokeStyle = shade < .15 ? '#5b4a33' : shade < .55 ? '#4f6236' : shade < .85 ? '#617a40' : '#2b371f';
      g.lineWidth = 1 + rng(); g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke();
    }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(26, 28); t.anisotropy = 8; return t;
  })();
  const outdoor = {
    grass: new THREE.MeshStandardMaterial({ name: 'annex.grass', color: 0xffffff, map: turfMap, roughness: .95 }),
    earth: new THREE.MeshStandardMaterial({ name: 'annex.earth', color: 0x2b241d, roughness: 1 }),
    gravel: new THREE.MeshStandardMaterial({ name: 'annex.gravel', color: 0x58554c, roughness: .95 }),
    headstone: mats.darkStone.clone(),
  };
  outdoor.headstone.name = 'annex.headstone'; kit.weather(outdoor.headstone, { grime: .7, dampHeight: .5, moss: .9 });
  const slope = (z: number) => -Math.max(0, z - 25) * .16 - Math.max(0, z - 34) * .12;
  {
    // Starts at the tower's west face (z 22.4) and runs 60 m down the hill.
    const ground = new THREE.PlaneGeometry(56, 60, 112, 120), p = ground.attributes.position;
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = 52.4 - p.getY(i); p.setZ(i, slope(z) + Math.sin(x * .7) * Math.sin(z * .5) * .12 + (rng() - .5) * .04); }
    ground.rotateX(-Math.PI / 2); ground.translate(0, -.02, 52.4); ground.computeVertexNormals();
    // Keep the porch and tower footprint clear of turf.
    const turf = new THREE.Mesh(ground, outdoor.grass); turf.position.z = 0; turf.receiveShadow = true; scene.add(turf);
    // The path from the porch arch down to the lychgate.
    const path: THREE.Vector3[] = []; for (let z = tz1 + .3; z < 44; z += 1) path.push(v(Math.sin(z * .18) * .6, slope(z) + .03, z));
    const pg = new THREE.PlaneGeometry(1.7, 1, 1, path.length - 1), pp = pg.attributes.position;
    for (let i = 0; i < pp.count; i++) { const k = Math.round((pp.getY(i) + .5) * (path.length - 1)), q = path[path.length - 1 - k]; pp.setXYZ(i, q.x + pp.getX(i), q.y, q.z); }
    pg.computeVertexNormals(); const walk = new THREE.Mesh(pg, outdoor.gravel); walk.receiveShadow = true; scene.add(walk);
  }
  // Eighteen graves in rows either side of the path, the names of the plinths.
  const graveOf = (i: number) => {
    const side = i % 2 ? 1 : -1, row = Math.floor(i / 2) % 4, col = Math.floor(i / 8);
    const x = side * (2.6 + col * 1.9 + (row % 2) * .35), z = 25.2 + row * 2.4 + col * .6;
    return { x, z, y: slope(z) };
  };
  const headstones: THREE.Mesh[] = [];
  BURIED.forEach(([name, age, year], i) => {
    const { x, z, y } = graveOf(i);
    const shape = new THREE.Shape(); const w = .58 + rng() * .14, h = .82 + rng() * .3;
    shape.moveTo(-w / 2, 0); shape.lineTo(w / 2, 0); shape.lineTo(w / 2, h - w / 2); shape.absarc(0, h - w / 2, w / 2, 0, Math.PI, false); shape.lineTo(-w / 2, 0);
    const g = indexed(new THREE.ExtrudeGeometry(shape, { depth: .09, bevelEnabled: true, bevelThickness: .012, bevelSize: .012, bevelSegments: 2, curveSegments: 14 }));
    g.translate(0, 0, -.045);
    const stone = new THREE.Mesh(g, outdoor.headstone); stone.position.set(x, y - .12, z); stone.rotation.set((rng() - .5) * .12, Math.PI + (rng() - .5) * .25, (rng() - .5) * .12);
    stone.castShadow = stone.receiveShadow = true; scene.add(stone); headstones.push(stone);
    const words = carved(`${name.toUpperCase()}\nAGED ${age}\n${year}`, w * .8, h * .55, 110);
    words.position.set(0, h * .52, -.058); words.rotation.y = Math.PI; stone.add(words);
    // The mound of the grave in front.
    const mound = new THREE.SphereGeometry(1, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2); mound.scale(.42, .12, .95);
    add(mound, outdoor.grass, x, y - .02, z - 1.05);
  });
  // The nineteenth: dug, and empty. A spade stands in the spoil.
  const dug = graveOf(18);
  {
    const { x, z, y } = { ...dug, x: -dug.x * .2 + 2.9 };
    const pit = new THREE.Mesh(new THREE.BoxGeometry(.9, 1.6, 2.0), new THREE.MeshStandardMaterial({ name: 'annex.pit', color: 0x0d0b09, roughness: 1, side: THREE.BackSide }));
    pit.position.set(x, y - .78, z); scene.add(pit);
    const spoil = new THREE.SphereGeometry(1, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2); spoil.scale(.7, .45, 1.2);
    add(spoil, outdoor.earth, x + 1.05, y - .05, z);
    line([v(x + .95, y + .2, z + .3), v(x + .9, y + 1.15, z + .26)], .018, mats.wood);
    box(.2, .26, .02, x + .96, y + .12, z + .3, mats.metal);
  }
  // A churchyard wall and a lychgate at the foot of the slope.
  for (const side of [-1, 1]) for (let z = 23; z < 44; z += 3) box(.55, .9, 3.05, side * 13.5, slope(z) + .35, z, outdoor.headstone);
  box(12.4, 1.0, .55, -7.6, slope(44) + .4, 44, outdoor.headstone); box(12.4, 1.0, .55, 7.6, slope(44) + .4, 44, outdoor.headstone);
  for (const x of [-1.4, 1.4]) box(.3, 2.4, .3, x, slope(44) + 1.1, 44, mats.wood);
  add(new THREE.ConeGeometry(2.4, 1.1, 4, 1), mats.darkStone, 0, slope(44) + 2.85, 44, 0, Math.PI / 4, 0);

  // ---- Hollowcombe (ending D) ------------------------------------------------------------
  // The village lies far below the hill; at the passing bell its windows light one by one.
  const glowMap = softDot();
  const glow = (color: number, size: number) => new THREE.PointsMaterial({ map: glowMap, color, size, sizeAttenuation: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  const village = new THREE.Points(new THREE.BufferGeometry(), glow(0xffc27a, 1.6));
  (village.material as THREE.PointsMaterial).fog = false;
  {
    const pts: number[] = [];
    for (let i = 0; i < 46; i++) { const a = rng(), r = rng(); pts.push((a - .5) * 90, -22 - r * 4, 108 + r * 40); }
    village.geometry.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    village.geometry.setDrawRange(0, 0); village.frustumCulled = false; scene.add(village);
  }
  // Lanterns climbing the path, then standing round the gate at first light.
  const LANTERNS = 18;
  const pathAt = (d: number) => { const z = 82 - d * (82 - tz1); return v(Math.sin(z * .18) * .6, slope(z) + 1.05, z); };
  const ring: THREE.Vector3[] = [];
  for (let i = 0; i < LANTERNS; i++) {
    // Two deep in the porch, the rest spreading up the path and between the graves.
    const row = i < 9 ? 0 : 1, k = row ? i - 9 : i;
    const x = row ? (k - 4) * 1.15 + (rng() - .5) * .3 : (k - 4) * .9 + (rng() - .5) * .2;
    const z = row ? 23.6 + rng() * 2.2 + Math.abs(k - 4) * .25 : 17.2 + rng() * .5 + Math.abs(k - 4) * .12;
    ring.push(v(x, (z > tz1 ? slope(z) : 0) + .95 + rng() * .3, z));
  }
  const lanternGlow = new THREE.Points(new THREE.BufferGeometry(), glow(0xffb56a, .55));
  lanternGlow.geometry.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(LANTERNS * 3), 3));
  lanternGlow.frustumCulled = false; lanternGlow.visible = false; scene.add(lanternGlow);
  const held: THREE.Object3D[] = [];
  const lanternModel = await kit.prop('prop-lantern');
  // Lantern models for the nearest few; the rest are their glow, far down the path.
  if (lanternModel) for (const p of ring.filter((_, i) => i < 9 && i % 2 === 0 || i === 9 || i === 13)) {
    const l = lanternModel.clone(); l.position.copy(p).setY(p.y - .22); l.rotation.y = rng() * 6; l.scale.setScalar(.85); l.visible = false; scene.add(l); held.push(l);
  }
  // One warm light stands for all of them in the porch.
  const porchLight = new THREE.PointLight(0xffb36b, 0, 9, 2); porchLight.position.set(0, 2.2, 18.8); scene.add(porchLight);
  let ringing = -1, villagers = false;
  // The sky over the hill: a dome seen only through the porch arch and the lancet, and
  // the light it gives the churchyard, both rising from night to a grey April dawn.
  const sky = new THREE.Mesh(new THREE.SphereGeometry(110, 32, 16), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { dawn: { value: 0 }, flash: { value: 0 } },
    // Centred on the eye wherever it is, inside the far plane.
    vertexShader: 'varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * viewMatrix * vec4(cameraPosition + position, 1.); }',
    fragmentShader: `uniform float dawn, flash; varying vec3 vDir;
      void main(){
        float h = clamp(vDir.y, -.2, 1.);
        vec3 night = mix(vec3(.012,.018,.026), vec3(.004,.007,.011), smoothstep(0., .6, h));
        vec3 day = mix(vec3(.66,.52,.43), vec3(.3,.38,.48), smoothstep(-.05, .45, h));
        vec3 c = mix(night, day, dawn) + flash * vec3(.35,.4,.5) * (1. - dawn);
        gl_FragColor = vec4(c, 1.);
      }`,
  }));
  sky.renderOrder = -1; sky.frustumCulled = false; scene.add(sky);
  const skyFace = (top: string, mid: string, bottom: string) => {
    const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d')!;
    const grad = g.createLinearGradient(0, 0, 0, 64); grad.addColorStop(0, top); grad.addColorStop(.5, mid); grad.addColorStop(1, bottom); g.fillStyle = grad; g.fillRect(0, 0, 64, 64); return c;
  };
  const side = skyFace('#9fb2c4', '#e0b996', '#3a3a30');
  const skyLight = new THREE.CubeTexture([side, side, skyFace('#a9bccd', '#a9bccd', '#a9bccd'), skyFace('#33332a', '#33332a', '#33332a'), side, side]);
  skyLight.colorSpace = THREE.SRGBColorSpace; skyLight.needsUpdate = true;
  for (const m of Object.values(outdoor)) { m.envMap = skyLight; m.envMapIntensity = .05; }
  const setSkyLight = (t: THREE.Texture) => { for (const m of Object.values(outdoor)) m.envMap = t; };

  return {
    stations, bell, bellSwing, rope, sally, letter, plinths, headstones, wheels, movement, jarLight,
    outdoor: Object.values(outdoor), slope,
    /** The sky cube, and the prefiltered version the churchyard lights itself with. */
    skyCube: skyLight, setSkyLight,
    /** Swing the bell once from now (one toll). */
    toll() { ringing = 0; },
    /** How many of the village's windows are lit, 0..1. */
    villageLights(f: number) { village.geometry.setDrawRange(0, Math.round(THREE.MathUtils.clamp(f, 0, 1) * 46)); },
    /** The lanterns on the hill: 0 = in the village, 1 = at the gate. Negative hides them. */
    procession(f: number) {
      if (f < 0) { lanternGlow.visible = false; held.forEach((l) => (l.visible = false)); porchLight.intensity = 0; villagers = false; return; }
      lanternGlow.visible = true;
      const a = lanternGlow.geometry.attributes.position as THREE.BufferAttribute;
      ring.forEach((home, i) => {
        // Each walks the path in turn; the last stretch takes it to its place by the gate.
        const d = THREE.MathUtils.clamp(f * 1.35 - i * .02, 0, 1), onPath = pathAt(Math.min(1, d / .92));
        const p = d < .92 ? onPath : onPath.lerp(home, (d - .92) / .08);
        a.setXYZ(i, p.x, p.y, p.z);
      });
      a.needsUpdate = true;
      porchLight.intensity = THREE.MathUtils.smoothstep(f, .75, 1) * 3.2;
    },
    /** First light: the village stands round the gate, lanterns in hand. */
    standAtGate(on: boolean) { villagers = on; held.forEach((l) => (l.visible = on)); if (on) this.procession(1); },
    get villagersHere() { return villagers; },
    /** Show every hidden piece for a warm-up render at load (shaders, sky light), then hide it again. */
    warm(on: boolean) {
      lanternGlow.visible = on || villagers; held.forEach((l) => (l.visible = on || villagers));
      if (on) village.geometry.setDrawRange(0, 46); else this.villageLights(0);
    },
    update(time: number, powered: boolean, dt: number, dawn = 0, flash = 0) {
      const e = dawn * dawn * (3 - 2 * dawn);
      (sky.material as THREE.ShaderMaterial).uniforms.dawn.value = e; (sky.material as THREE.ShaderMaterial).uniforms.flash.value = flash;
      for (const m of Object.values(outdoor)) m.envMapIntensity = .05 + e * 1.6 + flash * .8;
      // The bell swings out and back; the rope runs up through the hole and returns.
      if (ringing >= 0) {
        ringing += dt;
        const swing = Math.sin(ringing * 2.2) * Math.exp(-ringing * .55) * .7;
        bellSwing.rotation.x = swing; sally.position.y = BELL_ROPE.y - Math.max(0, Math.sin(ringing * 2.2)) * .5 * Math.exp(-ringing * .55);
        rope.position.y = (BELL.y + .5 + G + .85) / 2 + (sally.position.y - BELL_ROPE.y);
        if (ringing > 6) { ringing = -1; bellSwing.rotation.x = 0; sally.position.y = BELL_ROPE.y; }
      }
      if (powered) wheels.forEach((w, i) => (w.rotation.z = -time * (.05 + i * .11) * (i % 2 ? -1 : 1)));
      jarLight.intensity = 1.1 * (1 + Math.sin(time * 7.3) * .08 + Math.sin(time * 17.1) * .05);
      if (villagers) porchLight.intensity = 3.2 * (1 + Math.sin(time * 5.1) * .05);
    },
  };
}

export type Annex = Awaited<ReturnType<typeof buildAnnex>>;
