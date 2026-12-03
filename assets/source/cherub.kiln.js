// Blinkless: a weathered stone cherub (putto) for the chapel.
// A smooth implicit body built from blended capsules and spheres, carved
// facial features, curls of hair, and two feathered wings. Three poses:
//   mourning  - seated, hunched, both hands over the eyes
//   reaching - seated, leaning back, face up, mouth open, arms reaching out
//   crawling - on hands and knees, head raised toward whoever is watching
// Frame: metres, +X forward (the way the face looks), +Y up, +Z right.

const meta = { name: 'Chapel cherub', role: 'prop' };

const P = defineParams({
  pose: { type: 'choice', default: 'mourning', options: ['mourning', 'reaching', 'crawling'], describe: 'Statue pose.' },
}, { presets: { mourning: { pose: 'mourning' }, reaching: { pose: 'reaching' }, crawling: { pose: 'crawling' } } });

const BODY_EDGE = 0.0085;  // sampling size for the body, fine enough for fingers
const WING_EDGE = 0.0065;  // wings are thin plates of feathers
const BLEND = 0.022;       // how softly limbs melt into the body
const DETAIL_BLEND = 0.005; // fingers, toes, curls and features keep their shape
const KEEP = 0.24;         // share of triangles kept after simplification

// ---- small vector helpers --------------------------------------------------
const add3 = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub3 = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mul3 = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const dot3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const len3 = (a) => Math.hypot(a[0], a[1], a[2]);
const norm3 = (a) => mul3(a, 1 / (len3(a) || 1));
const cross3 = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const lerp3 = (a, b, t) => add3(a, mul3(sub3(b, a), t));

// ---- field primitives (positive inside) ----------------------------------------
const sphere = (c, r) => ({ kind: 'sphere', c, r });
const detail = (p) => ((p.detail = true), p);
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
function fieldOf(adds, cuts, blend) {
  return (q) => {
    let v = -1;
    for (const p of adds) if (!p.detail) v = smoothUnion(v, evalPrim(p, q), blend);
    for (const p of adds) if (p.detail) v = smoothUnion(v, evalPrim(p, q), DETAIL_BLEND);
    for (const p of cuts) v = Math.min(v, -evalPrim(p, q)); // carve: subtract
    return v;
  };
}
function boundsOf(prims, pad) {
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  const grow = (c, r) => { for (let i = 0; i < 3; i++) { min[i] = Math.min(min[i], c[i] - r - pad); max[i] = Math.max(max[i], c[i] + r + pad); } };
  for (const p of prims) {
    if (p.kind === 'sphere') grow(p.c, p.r);
    else if (p.kind === 'ellipsoid') grow(p.c, Math.max(...p.r));
    else { grow(p.a, p.ra); grow(p.b, p.rb); }
  }
  return { min, max };
}

// ---- poses -------------------------------------------------------------------------
// Joint positions for each pose. Arms and legs list [left, right] (left is -Z).
const POSES = {
  mourning: {
    seat: [-0.02, 0.12, 0], pelvis: [0.0, 0.2, 0], belly: [0.06, 0.27, 0], chest: [0.08, 0.39, 0],
    head: { c: [0.15, 0.555, 0], pitch: -0.55, yaw: 0, roll: 0 },
    arms: [
      { shoulder: [0.05, 0.44, -0.11], elbow: [0.19, 0.37, -0.13], hand: 'face' },
      { shoulder: [0.05, 0.44, 0.11], elbow: [0.19, 0.37, 0.13], hand: 'face' },
    ],
    legs: [
      { hip: [0.03, 0.17, -0.07], knee: [0.21, 0.25, -0.1], ankle: [0.27, 0.05, -0.09], toe: [0.34, 0.03, -0.09] },
      { hip: [0.03, 0.17, 0.07], knee: [0.21, 0.25, 0.1], ankle: [0.27, 0.05, 0.09], toe: [0.34, 0.03, 0.09] },
    ],
    eyes: false, mouth: 0.6, wingSpread: 0.25,
  },
  reaching: {
    seat: [-0.04, 0.12, 0], pelvis: [-0.02, 0.2, 0], belly: [0.03, 0.27, 0], chest: [0.0, 0.4, 0],
    head: { c: [0.0, 0.6, 0.01], pitch: 0.55, yaw: 0, roll: 0.12 },
    arms: [
      { shoulder: [0.0, 0.45, -0.11], elbow: [0.11, 0.55, -0.17], hand: [0.2, 0.72, -0.19], spread: 1 },
      { shoulder: [0.0, 0.45, 0.11], elbow: [0.14, 0.5, 0.17], hand: [0.27, 0.62, 0.2], spread: 1 },
    ],
    legs: [
      { hip: [0.0, 0.17, -0.07], knee: [0.17, 0.24, -0.12], ankle: [0.3, 0.06, -0.14], toe: [0.37, 0.03, -0.15] },
      { hip: [0.0, 0.17, 0.07], knee: [0.2, 0.1, 0.12], ankle: [0.38, 0.06, 0.13], toe: [0.44, 0.07, 0.14] },
    ],
    eyes: true, mouth: 1.25, wingSpread: 0.6,
  },
  crawling: {
    seat: [-0.17, 0.24, 0], pelvis: [-0.12, 0.27, 0], belly: [-0.01, 0.23, 0], chest: [0.11, 0.3, 0],
    head: { c: [0.26, 0.42, 0], pitch: 0.2, yaw: 0.25, roll: -0.15 },
    arms: [
      { shoulder: [0.14, 0.31, -0.11], elbow: [0.18, 0.17, -0.13], hand: [0.22, 0.025, -0.13], flat: true },
      { shoulder: [0.14, 0.31, 0.11], elbow: [0.2, 0.17, 0.12], hand: [0.27, 0.025, 0.11], flat: true },
    ],
    legs: [
      { hip: [-0.14, 0.24, -0.07], knee: [-0.04, 0.06, -0.1], ankle: [-0.25, 0.045, -0.1], toe: [-0.31, 0.07, -0.1] },
      { hip: [-0.14, 0.24, 0.07], knee: [-0.08, 0.06, 0.11], ankle: [-0.29, 0.05, 0.11], toe: [-0.35, 0.08, 0.11] },
    ],
    eyes: true, mouth: 0.9, wingSpread: 0.85,
  },
};

// Rotate a head-local point (x forward, y up, z right) into the body frame.
function headFrame(h) {
  const cp = Math.cos(h.pitch), sp = Math.sin(h.pitch), cy = Math.cos(h.yaw), sy = Math.sin(h.yaw), cr = Math.cos(h.roll), sr = Math.sin(h.roll);
  return (l) => {
    // roll about x, pitch about z (nose up for +pitch), yaw about y (turn toward -z for +yaw)
    let [x, y, z] = l;
    [y, z] = [y * cr - z * sr, y * sr + z * cr];
    [x, y] = [x * cp - y * sp, x * sp + y * cp];
    [x, z] = [x * cy + z * sy, -x * sy + z * cy];
    return add3(h.c, [x, y, z]);
  };
}

function cherubPrims(pose) {
  const adds = [], cuts = [];
  const H = headFrame(pose.head);

  // Torso: soft baby proportions, round belly, plump seat.
  adds.push(sphere(pose.seat, 0.1), sphere(pose.pelvis, 0.115));
  adds.push(ellipsoid(pose.belly, [0.12, 0.12, 0.125]));
  adds.push(capsule(pose.pelvis, pose.chest, 0.12, 0.108));
  adds.push(capsule(pose.chest, H([-0.03, -0.11, 0]), 0.05, 0.045)); // neck
  adds.push(sphere(add3(pose.chest, [0.065, -0.015, -0.045]), 0.045), sphere(add3(pose.chest, [0.065, -0.015, 0.045]), 0.045)); // chest fat

  // Head: big round skull, full cheeks, small nose, chin, ears, brow.
  adds.push(sphere(H([0, 0, 0]), 0.106), sphere(H([-0.025, 0.015, 0]), 0.1));
  for (const s of [-1, 1]) {
    adds.push(sphere(H([0.07, -0.042, s * 0.052]), 0.048));        // cheek
    adds.push(sphere(H([0.08, 0.028, s * 0.036]), 0.026));         // brow
    adds.push(ellipsoid(H([0.0, -0.01, s * 0.103]), [0.022, 0.03, 0.012])); // ear
  }
  adds.push(sphere(H([0.103, -0.012, 0]), 0.017), sphere(H([0.112, -0.022, 0]), 0.012)); // nose
  adds.push(sphere(H([0.075, -0.088, 0]), 0.036)); // chin
  adds.push(sphere(H([0.096, -0.062, 0]), 0.016)); // upper lip

  // Hair: tight sculpted curls over the crown and back of the head.
  const curls = [];
  for (let i = 0; i < 70; i++) {
    const yy = 1 - (i + 0.5) / 70 * 1.25, r = Math.sqrt(Math.max(0, 1 - yy * yy)), th = i * 2.39996;
    const d = [r * Math.cos(th), yy, r * Math.sin(th)];
    if (d[1] < -0.35 || (d[0] > 0.55 && d[1] < 0.45)) continue; // keep the face and nape clear
    curls.push(d);
  }
  for (const d of curls) adds.push(detail(sphere(H(mul3(d, 0.108)), 0.024)));
  for (const s of [-1, 0, 1]) adds.push(detail(sphere(H([0.078, 0.078, s * 0.03]), 0.021))); // forelock

  // Eyes: hollow sockets when open, soft closed lids when covered.
  for (const s of [-1, 1]) {
    if (pose.eyes) cuts.push(sphere(H([0.1, 0.004, s * 0.037]), 0.019));
    else adds.push(ellipsoid(H([0.092, 0.002, s * 0.037]), [0.012, 0.009, 0.018]));
  }
  // Mouth: an open dark gape, scaled by pose.
  cuts.push(ellipsoid(H([0.104, -0.067, 0]), [0.02, 0.012 * pose.mouth, 0.022]));

  // Arms with chubby wrist creases and small hands.
  for (const [i, arm] of pose.arms.entries()) {
    const s = i === 0 ? -1 : 1;
    const hand = arm.hand === 'face' ? H([0.135, 0.01, s * 0.03]) : arm.hand;
    adds.push(capsule(arm.shoulder, arm.elbow, 0.047, 0.04), sphere(arm.shoulder, 0.05));
    const wrist = lerp3(arm.elbow, hand, 0.82);
    adds.push(capsule(arm.elbow, wrist, 0.04, 0.03));
    addHand(adds, wrist, hand, arm, s, H);
  }
  // Legs: fat thighs, dimpled knees, small feet with toes.
  for (const [i, leg] of pose.legs.entries()) {
    const s = i === 0 ? -1 : 1;
    adds.push(capsule(leg.hip, leg.knee, 0.07, 0.05), sphere(leg.knee, 0.05));
    adds.push(capsule(leg.knee, leg.ankle, 0.05, 0.034));
    adds.push(capsule(leg.ankle, leg.toe, 0.032, 0.028));
    const fwd = norm3(sub3(leg.toe, leg.ankle)), side = [0, 0, 1];
    for (let t = 0; t < 4; t++) adds.push(detail(sphere(add3(leg.toe, add3(mul3(fwd, 0.022), mul3(side, (t - 1.5) * 0.013))), 0.011 - t * 0.0008)));
  }
  return { adds, cuts };
}

function addHand(adds, wrist, palm, arm, s, H) {
  const fwd = norm3(sub3(palm, wrist));
  const ref = arm.flat ? [0, 1, 0] : (arm.hand === 'face' ? norm3(sub3(H([0, 0, 0]), palm)) : [0, 1, 0]);
  let side = norm3(cross3(fwd, ref));
  if (!isFinite(side[0])) side = [0, 0, 1];
  const up = norm3(cross3(side, fwd));
  adds.push(ellipsoid(palm, [0.03, 0.03, 0.03]));
  const spread = arm.spread ?? 0.45;
  for (let f = 0; f < 4; f++) {
    const a = (f - 1.5) * 0.2 * spread;
    const dir = norm3(add3(mul3(fwd, Math.cos(a)), mul3(side, Math.sin(a))));
    const base = add3(add3(palm, mul3(fwd, 0.018)), mul3(side, (f - 1.5) * 0.013));
    const curl = arm.flat ? -0.35 : arm.hand === 'face' ? 0.25 : -0.1;
    const mid = add3(base, mul3(dir, 0.022));
    const tip = add3(mid, mul3(norm3(add3(dir, mul3(up, curl))), 0.018 - Math.abs(f - 1.5) * 0.002));
    adds.push(detail(capsule(base, mid, 0.0095)), detail(capsule(mid, tip, 0.0095, 0.008)));
  }
  const thumbBase = add3(palm, add3(mul3(side, -s * 0.024), mul3(fwd, -0.004)));
  adds.push(detail(capsule(thumbBase, add3(thumbBase, mul3(norm3(add3(fwd, mul3(side, -s * 0.8))), 0.026)), 0.011, 0.009)));
}

// ---- wings ---------------------------------------------------------------------------
// One wing as a slightly cupped plate of overlapping feathers, in a local plane
// (a: outward/back along the wing, b: up) placed at the shoulder blade.
function wingField(root, outDir, upDir, side) {
  const o = norm3(outDir), u = norm3(sub3(upDir, mul3(o, dot3(upDir, o)))), n = mul3(norm3(cross3(o, u)), side);
  const feathers = [];
  const bone = (t) => [0.02 + 0.14 * t, 0.04 + 0.15 * Math.sin(t * 1.9) - 0.03 * t];
  const rows = [
    { n: 13, len: [0.21, 0.16], r: 0.03, c: 0.0, from: 0.04, angles: [-118, -38] },  // flight feathers
    { n: 11, len: [0.12, 0.1], r: 0.03, c: 0.007, from: 0.08, angles: [-112, -42] }, // coverts
    { n: 9, len: [0.06, 0.055], r: 0.028, c: 0.013, from: 0.12, angles: [-100, -50] }, // small scallops
  ];
  for (const row of rows) for (let i = 0; i < row.n; i++) {
    const t = row.from + (1 - row.from) * i / (row.n - 1);
    const [ba, bb] = bone(t), ang = (row.angles[0] + (row.angles[1] - row.angles[0]) * t) * Math.PI / 180;
    const L = row.len[0] + (row.len[1] - row.len[0]) * t;
    feathers.push({ a0: ba, b0: bb, a1: ba + Math.cos(ang) * L, b1: bb + Math.sin(ang) * L, r0: row.r, r1: row.r * 0.7, c: row.c });
  }
  feathers.push({ a0: 0, b0: 0, a1: bone(1)[0], b1: bone(1)[1], r0: 0.03, r1: 0.022, c: 0.01 }); // wing arm
  const field = (q) => {
    const d = sub3(q, root), a = dot3(d, o), b = dot3(d, u), c = dot3(d, n) - 0.35 * (a * a) + 0.12 * b * b; // cup the wing
    let v = -1;
    for (const f of feathers) {
      const ea = f.a1 - f.a0, eb = f.b1 - f.b0, t = Math.max(0, Math.min(1, ((a - f.a0) * ea + (b - f.b0) * eb) / (ea * ea + eb * eb)));
      const plane = (f.r0 + (f.r1 - f.r0) * t) - Math.hypot(a - f.a0 - ea * t, b - f.b0 - eb * t);
      const slab = 0.0085 * (1 - 0.5 * t) - Math.abs(c - f.c);
      v = smoothUnion(v, Math.min(plane, slab), 0.004);
    }
    return v;
  };
  // Bounds: the wing's plane rectangle mapped to world space, padded.
  const corners = [];
  for (const a of [-0.06, 0.34]) for (const b of [-0.3, 0.25]) for (const c of [-0.06, 0.09])
    corners.push(add3(root, add3(add3(mul3(o, a), mul3(u, b)), mul3(n, c))));
  const min = [0, 1, 2].map((k) => Math.min(...corners.map((p) => p[k])));
  const max = [0, 1, 2].map((k) => Math.max(...corners.map((p) => p[k])));
  return { field, bounds: { min, max } };
}

async function build() {
  const pose = POSES[P.pose];
  const root = createRoot('ChapelCherub');
  const marble = gameMaterial(0xa9a596, { roughness: 0.82, flatShading: false, name: 'cherub_stone' });

  const { adds, cuts } = cherubPrims(pose);
  const bodyGeo = await implicitSurface(fieldOf(adds, cuts, BLEND), {
    bounds: boundsOf(adds, 0.03), edgeLength: BODY_EDGE, maxCells: 2000000, maxEvaluations: 12000000,
  });
  createPart('Body', await simplifyGeometry(bodyGeo, { ratio: KEEP }), marble, { parent: root });

  for (const side of [-1, 1]) {
    const blade = add3(pose.chest, [-0.085, 0.045, side * 0.06]);
    const spread = pose.wingSpread;
    const out = [-0.75, 0.15, side * (0.35 + 0.6 * spread)];
    const { field, bounds } = wingField(blade, out, [0, 1, 0.0], side);
    const wingGeo = await implicitSurface(field, { bounds, edgeLength: WING_EDGE, maxCells: 2000000, maxEvaluations: 12000000 });
    createPart(side < 0 ? 'WingLeft' : 'WingRight', await simplifyGeometry(wingGeo, { ratio: KEEP * 1.25 }), marble, { parent: root });
  }
  return root;
}
