// Blinkless: Ambrose Hale, the last watchman, dead at his post.
// He kneels at the communion rail in a heavy wool overcoat, forearms on the
// rail, hands clasped around a folded note, head lifted toward the altar,
// eyes open. His cap lies on the floor beside him.
// Frame: metres, +X forward (toward the rail and altar), +Y up, +Z right.
// Origin: the floor beneath the centre of his knees. The rail's top surface
// sits about 1.0 m up and 0.42 m in front of the knees.

const meta = { name: 'Ambrose Hale, kneeling', role: 'prop' };

// ---- vectors ---------------------------------------------------------------
const add3 = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub3 = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mul3 = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const dot3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const len3 = (a) => Math.hypot(a[0], a[1], a[2]);
const norm3 = (a) => mul3(a, 1 / (len3(a) || 1));
const lerp3 = (a, b, t) => add3(a, mul3(sub3(b, a), t));

// ---- field primitives (positive inside) ----------------------------------------
const sphere = (c, r) => ({ kind: 'sphere', c, r });
const capsule = (a, b, ra, rb = ra) => ({ kind: 'capsule', a, b, ra, rb });
const ellipsoid = (c, r) => ({ kind: 'ellipsoid', c, r });
function evalPrim(p, q) {
  if (p.kind === 'sphere') return p.r - len3(sub3(q, p.c));
  if (p.kind === 'ellipsoid') {
    const d = [(q[0] - p.c[0]) / p.r[0], (q[1] - p.c[1]) / p.r[1], (q[2] - p.c[2]) / p.r[2]];
    return (1 - len3(d)) * Math.min(p.r[0], p.r[1], p.r[2]);
  }
  const ab = sub3(p.b, p.a), t = Math.max(0, Math.min(1, dot3(sub3(q, p.a), ab) / dot3(ab, ab)));
  return p.ra + (p.rb - p.ra) * t - len3(sub3(q, add3(p.a, mul3(ab, t))));
}
function boundsOf(prims, pad) {
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  const grow = (c, r) => { for (let i = 0; i < 3; i++) { min[i] = Math.min(min[i], c[i] - r - pad); max[i] = Math.max(max[i], c[i] + r + pad); } };
  for (const p of prims) {
    if (p.kind === 'sphere') grow(p.c, p.r);
    else if (p.kind === 'ellipsoid') grow(p.c, Math.max(...p.r));
    else { grow(p.a, p.ra); grow(p.b, p.rb); }
  }
  min[1] = Math.max(min[1], -0.002);
  return { min, max };
}
function field(adds, cuts, blend, extra) {
  return (q) => {
    let v = -1;
    for (const p of adds) v = smoothUnion(v, evalPrim(p, q), p.blend ?? blend);
    if (extra) v += extra(q, v);
    for (const p of cuts) v = Math.min(v, -evalPrim(p, q));
    return Math.min(v, q[1] + 0.001); // nothing below the floor
  };
}
const tight = (p, b = 0.004) => ((p.blend = b), p);

// ---- the pose ---------------------------------------------------------------------
const KNEE = [0.0, 0.075, 0.125];
const HIP = [-0.07, 0.5, 0.105];
const PELVIS = [-0.08, 0.5, 0];
const CHEST = [0.06, 0.9, 0];
const SHOULDER = [0.07, 1.05, 0.172];
const ELBOW = [0.33, 1.03, 0.19];
const WRIST = [0.45, 1.05, 0.06];
const HANDS = [0.5, 1.06, 0];
const NECK = [0.11, 1.12, 0];
const HEAD = { c: [0.185, 1.275, 0.01], pitch: 0.2, yaw: 0.06, roll: 0.04 };
const side = (p, s) => [p[0], p[1], p[2] * s];

function headFrame(h) {
  const cp = Math.cos(h.pitch), sp = Math.sin(h.pitch), cy = Math.cos(h.yaw), sy = Math.sin(h.yaw), cr = Math.cos(h.roll), sr = Math.sin(h.roll);
  return (l) => {
    let [x, y, z] = l;
    [y, z] = [y * cr - z * sr, y * sr + z * cr];
    [x, y] = [x * cp - y * sp, x * sp + y * cp];
    [x, z] = [x * cy + z * sy, -x * sy + z * cy];
    return add3(h.c, [x, y, z]);
  };
}
const H = headFrame(HEAD);

// Cheap layered sines: wool folds and drape, never exactly regular.
const folds = (q) => {
  const [x, y, z] = q;
  const vertical = Math.sin(z * 38 + Math.sin(y * 6) * 1.6) * 0.0065 + Math.sin(z * 71 + x * 9) * 0.0028;
  const sag = Math.sin(x * 23 + y * 17) * 0.003;
  const low = Math.max(0, 1 - y / 0.9);
  return vertical * (0.45 + low) + sag;
};

// ---- coat -------------------------------------------------------------------------------
function coatPrims() {
  const p = [];
  p.push(capsule(PELVIS, CHEST, 0.15, 0.158));                 // a thin old frame inside a heavy coat
  p.push(ellipsoid([-0.01, 0.66, 0], [0.155, 0.19, 0.172]));    // waist
  p.push(capsule(side(SHOULDER, -1), SHOULDER, 0.078));          // narrow shoulders, rounded forward
  p.push(ellipsoid([-0.04, 0.98, 0], [0.1, 0.11, 0.165]));       // upper back, a slight hunch
  p.push(ellipsoid([0.04, 0.32, 0], [0.11, 0.24, 0.2]));         // coat front falling over the thighs
  for (const s of [-1, 1]) {
    p.push(capsule(side(HIP, s), side(KNEE, s), 0.09, 0.078));   // thighs inside the coat
    p.push(capsule(side(SHOULDER, s), side(ELBOW, s), 0.066, 0.058)); // sleeves
    p.push(capsule(side(ELBOW, s), side(WRIST, s), 0.056, 0.05));
    p.push(sphere(side(ELBOW, s), 0.06));
  }
  // Coat tails falling over the calves and spreading on the floor behind him.
  for (const [x, y, w, h] of [[-0.14, 0.38, 0.17, 0.17], [-0.25, 0.19, 0.18, 0.15], [-0.36, 0.05, 0.2, 0.06]])
    p.push(ellipsoid([x, y, 0], [0.15, h, w]));
  // Raised collar.
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2, r = 0.085;
    if (Math.cos(a) > 0.75) continue; // open at the throat
    p.push(tight(sphere(add3(NECK, [Math.cos(a) * r - 0.01, 0.025 + Math.max(0, -Math.cos(a)) * 0.03, Math.sin(a) * r]), 0.035), 0.01));
  }
  return p;
}

// ---- head ---------------------------------------------------------------------------------
function headPrims() {
  const p = [], cuts = [];
  p.push(sphere(H([0, 0.01, 0]), 0.092), sphere(H([-0.02, 0.025, 0]), 0.09));
  p.push(ellipsoid(H([0.035, -0.06, 0]), [0.07, 0.05, 0.065]));            // jaw
  p.push(ellipsoid(H([0.06, -0.085, 0]), [0.03, 0.024, 0.035]));           // chin
  p.push(capsule(NECK, H([-0.015, -0.08, 0]), 0.05, 0.045));               // neck
  for (const s of [-1, 1]) {
    p.push(tight(ellipsoid(H([0.068, -0.02, s * 0.048]), [0.026, 0.022, 0.03]), 0.008)); // gaunt cheekbones
    p.push(tight(ellipsoid(H([0.083, 0.032, s * 0.033]), [0.014, 0.012, 0.026]), 0.006)); // brow ridge
    p.push(tight(ellipsoid(H([-0.005, -0.004, s * 0.093]), [0.02, 0.031, 0.009]), 0.004)); // ears
    cuts.push(sphere(H([0.088, 0.008, s * 0.033]), 0.017));                // eye sockets
    cuts.push(ellipsoid(H([0.074, -0.042, s * 0.044]), [0.016, 0.014, 0.012])); // hollow cheeks
  }
  p.push(tight(capsule(H([0.088, 0.018, 0]), H([0.112, -0.025, 0]), 0.0105, 0.014), 0.006)); // nose
  p.push(tight(sphere(H([0.108, -0.033, 0]), 0.012), 0.005));
  cuts.push(ellipsoid(H([0.093, -0.064, 0]), [0.009, 0.006, 0.016]));    // a slack, slightly open mouth
  for (const s of [-1, 1]) cuts.push(ellipsoid(H([0.088, -0.072, s * 0.019]), [0.007, 0.005, 0.007])); // corners pulled down
  return { adds: p, cuts };
}

// ---- hands, clasped around the note ----------------------------------------------------------
function handPrims() {
  const p = [];
  for (const s of [-1, 1]) {
    const wrist = side(WRIST, s), palm = add3(HANDS, [-0.01, 0.0, s * 0.02]);
    p.push(capsule(wrist, palm, 0.026, 0.027));
    p.push(ellipsoid(palm, [0.038, 0.034, 0.017]));
    // Fingers laced over the back of the other hand, knuckles up.
    for (let f = 0; f < 4; f++) {
      const x = palm[0] + 0.022 - f * 0.014;
      const base = [x, palm[1] + 0.02 - f * 0.004, palm[2]];
      const tip = [x + 0.004, palm[1] + 0.012 - f * 0.004, palm[2] - s * 0.034];
      p.push(tight(capsule(base, tip, 0.0082, 0.0072), 0.0025));
    }
    p.push(tight(capsule(add3(palm, [0.03, 0.026, -s * 0.004]), add3(palm, [0.05, 0.034, -s * 0.012]), 0.0095, 0.008), 0.0025)); // thumbs
  }
  return p;
}

// ---- hair: a thin white fringe around a bald crown, and heavy brows -------------------------------
function hairPrims() {
  const p = [];
  for (let i = 0; i < 46; i++) {
    const a = (i / 46) * Math.PI * 1.55 + Math.PI * 0.72, wob = Math.sin(i * 2.7) * 0.006;
    p.push(tight(sphere(H([Math.cos(a) * 0.084 - 0.02, -0.005 + Math.sin(i * 1.3) * 0.012 + wob, Math.sin(a) * 0.087]), 0.013), 0.005));
  }
  for (const s of [-1, 1]) p.push(tight(capsule(H([0.09, 0.034, s * 0.016]), H([0.084, 0.04, s * 0.05]), 0.0065, 0.004), 0.003));
  return p;
}

async function build() {
  const root = createRoot('AmbroseHale');
  const wool = gameMaterial(0x23252a, { roughness: 0.96, flatShading: false, name: 'ambrose_coat' });
  const skin = gameMaterial(0xb8a99b, { roughness: 0.78, flatShading: false, name: 'ambrose_skin' });
  const hair = gameMaterial(0xcfcbc2, { roughness: 0.9, flatShading: false, name: 'ambrose_hair' });
  const scarfWool = gameMaterial(0x4a2a24, { roughness: 0.95, flatShading: false, name: 'ambrose_scarf' });
  const eye = gameMaterial(0xcfc8b8, { roughness: 0.18, flatShading: false, name: 'ambrose_eye' });
  const pupil = gameMaterial(0x151110, { roughness: 0.12, flatShading: false, name: 'ambrose_pupil' });
  const leather = gameMaterial(0x141414, { roughness: 0.55, flatShading: false, name: 'ambrose_shoes' });
  const paper = gameMaterial(0xe6dcc6, { roughness: 0.9, flatShading: false, name: 'ambrose_note' });
  const tweed = gameMaterial(0x4a4237, { roughness: 0.97, flatShading: false, name: 'ambrose_cap' });

  const implicit = async (name, adds, cuts, edge, mat, blend, extra, keep) => {
    const geo = await implicitSurface(field(adds, cuts, blend, extra), {
      bounds: boundsOf(adds, 0.03), edgeLength: edge, maxCells: 2400000, maxEvaluations: 16000000,
    });
    createPart(name, await simplifyGeometry(geo, { ratio: keep }), mat, { parent: root });
  };

  await implicit('Coat', coatPrims(), [], 0.011, wool, 0.045, (q) => folds(q), 0.3);
  const head = headPrims();
  await implicit('Head', head.adds, head.cuts, 0.0042, skin, 0.016, null, 0.32);
  await implicit('Hands', handPrims(), [], 0.0034, skin, 0.01, null, 0.35);
  await implicit('Hair', hairPrims(), [], 0.0045, hair, 0.006, (q) => Math.sin(q[0] * 260) * Math.sin(q[2] * 240) * 0.0015, 0.35);

  // Scarf: a wool loop under the collar with one end hanging down his chest.
  const scarf = [];
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * Math.PI * 2;
    scarf.push(sphere(add3(NECK, [Math.cos(a) * 0.07 + 0.005, -0.012 + Math.sin(a * 2) * 0.006, Math.sin(a) * 0.072]), 0.03));
  }
  scarf.push(capsule(add3(NECK, [0.075, -0.02, 0.03]), add3(NECK, [0.16, -0.22, 0.05]), 0.03, 0.026));
  await implicit('Scarf', scarf, [], 0.006, scarfWool, 0.012, (q) => Math.sin(q[1] * 90 + q[2] * 40) * 0.0018, 0.35);

  // Open eyes: pale glossy eyeballs, fixed on the altar, and dark pupils.
  for (const s of [-1, 1]) {
    const ball = H([0.084, 0.008, s * 0.033]);
    createPart(`Eye${s < 0 ? 'L' : 'R'}`, sphereGeo(0.0128, 18, 12), eye, { position: ball, parent: root });
    createPart(`Pupil${s < 0 ? 'L' : 'R'}`, sphereGeo(0.0052, 10, 8), pupil, { position: H([0.096, 0.01, s * 0.033]), parent: root });
  }

  // Shoes: worn black soles turned up behind him.
  const shoes = [];
  for (const s of [-1, 1]) shoes.push(capsule([-0.43, 0.075, s * 0.11], [-0.53, 0.05, s * 0.1], 0.045, 0.038), sphere([-0.43, 0.085, s * 0.11], 0.048));
  await implicit('Shoes', shoes, [], 0.008, leather, 0.02, null, 0.4);

  // The note, folded once and pinched between his fingers.
  createPart('Note', boxGeo(0.002, 0.075, 0.1), paper, { position: add3(HANDS, [0.022, 0.055, 0.0]), rotation: [6, 0, -14], parent: root });
  createPart('NoteFold', boxGeo(0.002, 0.075, 0.1), paper, { position: add3(HANDS, [0.042, 0.05, 0.004]), rotation: [6, 0, -38], parent: root });

  // His cap, taken off for the chapel, on the flagstones by his right knee.
  const cap = [ellipsoid([0, 0.035, 0], [0.11, 0.035, 0.1]), ellipsoid([0.085, 0.018, 0], [0.06, 0.012, 0.085])];
  const capGeo = await implicitSurface(field(cap, [], 0.02, null), { bounds: boundsOf(cap, 0.02), edgeLength: 0.006, maxCells: 800000 });
  createPart('Cap', await simplifyGeometry(capGeo, { ratio: 0.4 }), tweed, { position: [0.06, 0, 0.36], rotation: [0, -35, 0], parent: root });
  return root;
}
