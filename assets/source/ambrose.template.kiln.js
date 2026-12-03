// Blinkless: Ambrose Hale, the last watchman, dead at his post.
// GENERATED from assets/source/ambrose.template.kiln.js by
// scripts/cloth-ambrose.mjs, which drapes the cloak with a cloth simulation.
// Edit the template, then re-run the script.
//
// He kneels at the communion rail in the hooded watch-cloak of Saint Orison's,
// forearms on the rail, gloved hands clasped around a folded note, head lifted
// toward the altar. Under the hood: a gaunt face and two open, glassy eyes.
// Frame: metres, +X forward (toward the rail), +Y up, +Z right; origin is the
// floor under the centre of his knees.

const meta = { name: 'Ambrose Hale, kneeling in the watch-cloak', role: 'prop' };

const CLOTH_COLS = /*CLOTH_COLS*/0;
const CLOTH_ROWS = /*CLOTH_ROWS*/0;
const CLOTH_MM = /*CLOTH_MM*/[];

// ---- vectors and field primitives ------------------------------------------------
const add3 = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub3 = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mul3 = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const dot3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const len3 = (a) => Math.hypot(a[0], a[1], a[2]);
const sphere = (c, r) => ({ kind: 'sphere', c, r });
const capsule = (a, b, ra, rb = ra) => ({ kind: 'capsule', a, b, ra, rb });
const ellipsoid = (c, r) => ({ kind: 'ellipsoid', c, r });
const tight = (p, b) => ((p.blend = b), p);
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
    if (extra) v += extra(q);
    for (const p of cuts) v = Math.min(v, typeof p === 'function' ? p(q) : -evalPrim(p, q));
    return Math.min(v, q[1] + 0.001);
  };
}

// ---- the pose ---------------------------------------------------------------------
const SHOULDER = [0.07, 1.06, 0.18], ELBOW = [0.33, 1.03, 0.19], WRIST = [0.45, 1.05, 0.06], HANDS = [0.5, 1.065, 0];
const side = (p, s) => [p[0], p[1], p[2] * s];
const HEAD = { c: [0.185, 1.275, 0.01], pitch: 0.16, yaw: 0.05, roll: 0.03 };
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
const wool = (q) => Math.sin(q[0] * 310 + q[1] * 40) * Math.sin(q[2] * 290 + q[1] * 35) * 0.0009; // knit texture

// ---- the cloak, from the cloth simulation -------------------------------------------
function cloakGeometry() {
  const positions = CLOTH_MM.map((v) => v / 1000), indices = [];
  for (let r = 0; r < CLOTH_ROWS - 1; r++) for (let c = 0; c < CLOTH_COLS - 1; c++) {
    const a = r * CLOTH_COLS + c, b = a + 1, d = a + CLOTH_COLS, e = d + 1;
    indices.push(a, d, b, b, d, e);
  }
  return meshGeo({ positions, indices });
}

// ---- the hood: a heavy wool shell, open at the face ------------------------------------
function hood() {
  const adds = [
    ellipsoid(H([-0.005, 0.022, 0]), [0.172, 0.17, 0.14]),
    tight(capsule(H([-0.07, 0.11, 0]), H([-0.2, 0.04, 0]), 0.06, 0.035), 0.05), // the hood's fall at the back
    capsule(H([-0.06, -0.09, 0]), [0.04, 1.12, 0], 0.12, 0.15),                    // gathered into the collar
  ];
  const cuts = [
    ellipsoid(H([0.03, -0.005, 0]), [0.14, 0.146, 0.114]),                         // the head inside
    (q) => { const f = H([0.0, 0, 0]); const local = (q[0] - f[0]) * Math.cos(HEAD.pitch) + (q[1] - f[1]) * Math.sin(HEAD.pitch); return -(local - 0.075) * 3; }, // open in front, the face set back in shadow
  ];
  const folds = (q) => wool(q) + Math.sin(Math.atan2(q[2] - HEAD.c[2], q[1] - HEAD.c[1]) * 9 + q[0] * 12) * 0.0035;
  return { adds, cuts, folds };
}

// ---- the face: gaunt, lifted toward the altar, eyes open -------------------------------
function face() {
  const p = [], cuts = [];
  p.push(sphere(H([0, 0.01, 0]), 0.09), sphere(H([-0.02, 0.025, 0]), 0.088));
  p.push(ellipsoid(H([0.035, -0.058, 0]), [0.066, 0.048, 0.06]));
  p.push(ellipsoid(H([0.06, -0.084, 0]), [0.028, 0.022, 0.032]));
  for (const s of [-1, 1]) {
    p.push(tight(ellipsoid(H([0.066, -0.018, s * 0.046]), [0.024, 0.02, 0.028]), 0.007));
    p.push(tight(ellipsoid(H([0.082, 0.03, s * 0.032]), [0.013, 0.011, 0.025]), 0.005));
    cuts.push(sphere(H([0.087, 0.006, s * 0.032]), 0.0165));
    cuts.push(ellipsoid(H([0.072, -0.04, s * 0.043]), [0.015, 0.014, 0.012]));
  }
  p.push(tight(capsule(H([0.087, 0.016, 0]), H([0.109, -0.024, 0]), 0.01, 0.0135), 0.005));
  p.push(tight(sphere(H([0.106, -0.031, 0]), 0.0115), 0.004));
  cuts.push(ellipsoid(H([0.092, -0.063, 0]), [0.008, 0.005, 0.015]));
  p.push(capsule(H([-0.01, -0.08, 0]), [0.12, 1.14, 0], 0.045, 0.05)); // neck into the collar
  return { adds: p, cuts };
}

// ---- coat sleeves, the coat front, and gloved hands -------------------------------------
function sleeves() {
  const p = [capsule([-0.06, 0.52, 0], [0.07, 0.92, 0], 0.15, 0.15)];
  for (const s of [-1, 1]) p.push(capsule([-0.06, 0.5, s * 0.1], [0.0, 0.08, s * 0.12], 0.095, 0.08), sphere([0.0, 0.08, s * 0.125], 0.083));
  for (const s of [-1, 1]) {
    p.push(capsule(side(SHOULDER, s), side(ELBOW, s), 0.068, 0.06), sphere(side(ELBOW, s), 0.062));
    p.push(capsule(side(ELBOW, s), side(WRIST, s), 0.058, 0.05));
    p.push(tight(capsule(side(add3(WRIST, [-0.02, 0, 0]), s), side(add3(WRIST, [0.008, 0, 0]), s), 0.056, 0.054), 0.004)); // turned-back cuff
  }
  return p;
}
function gloves() {
  const p = [];
  for (const s of [-1, 1]) {
    const wrist = side(WRIST, s), palm = add3(HANDS, [-0.012, 0, s * 0.021]);
    p.push(capsule(wrist, palm, 0.03, 0.03), ellipsoid(palm, [0.04, 0.036, 0.019]));
    for (let f = 0; f < 4; f++) {
      const x = palm[0] + 0.022 - f * 0.0145;
      p.push(tight(capsule([x, palm[1] + 0.021 - f * 0.004, palm[2]], [x + 0.004, palm[1] + 0.012 - f * 0.004, palm[2] - s * 0.036], 0.0095, 0.0085), 0.003));
    }
    p.push(tight(capsule(add3(palm, [0.03, 0.027, -s * 0.004]), add3(palm, [0.05, 0.035, -s * 0.012]), 0.0105, 0.009), 0.003));
  }
  return p;
}

async function build() {
  const root = createRoot('AmbroseHale');
  const cloakWool = gameMaterial(0x2c2a2b, { roughness: 0.97, flatShading: false, name: 'ambrose_cloak' });
  cloakWool.side = 2; // double-sided: the inside of the cloak shows at the front opening
  const coatWool = gameMaterial(0x1d1e21, { roughness: 0.95, flatShading: false, name: 'ambrose_coat' });
  const leather = gameMaterial(0x121110, { roughness: 0.42, flatShading: false, name: 'ambrose_gloves' });
  const skin = gameMaterial(0x8f8075, { roughness: 0.72, flatShading: false, name: 'ambrose_skin' });
  const eye = gameMaterial(0xcfc8b8, { roughness: 0.12, flatShading: false, name: 'ambrose_eye' });
  const pupil = gameMaterial(0x14100e, { roughness: 0.1, flatShading: false, name: 'ambrose_pupil' });
  const paper = gameMaterial(0xe3d8c0, { roughness: 0.9, flatShading: false, name: 'ambrose_note' });
  const tweed = gameMaterial(0x47402f, { roughness: 0.97, flatShading: false, name: 'ambrose_cap' });

  const implicit = async (name, adds, cuts, edge, mat, blend, extra, keep) => {
    const geo = await implicitSurface(field(adds, cuts, blend, extra), { bounds: boundsOf(adds, 0.03), edgeLength: edge, maxCells: 2400000, maxEvaluations: 16000000 });
    createPart(name, await simplifyGeometry(geo, { ratio: keep }), mat, { parent: root });
  };

  createPart('Cloak', cloakGeometry(), cloakWool, { parent: root });
  const h = hood();
  await implicit('Hood', h.adds, h.cuts, 0.006, cloakWool, 0.03, h.folds, 0.4);
  // No face: inside the hood there is only darkness, and the wet glint of two open eyes.
  const shadow = gameMaterial(0x040404, { roughness: 1, flatShading: false, name: 'ambrose_hood_shadow' });
  const hollow = [ellipsoid(H([0.03, -0.01, 0]), [0.105, 0.13, 0.1])];
  await implicit('HoodShadow', hollow, [], 0.008, shadow, 0.02, null, 0.5);
  void face; void skin;
  await implicit('Coat', sleeves(), [], 0.008, coatWool, 0.02, (q) => wool(q) + Math.sin(q[0] * 60 + q[2] * 20) * 0.002, 0.35);
  await implicit('Gloves', gloves(), [], 0.0034, leather, 0.008, null, 0.4);
  for (const s of [-1, 1]) {
    createPart(`Eye${s < 0 ? 'L' : 'R'}`, sphereGeo(0.0085, 16, 10), eye, { position: H([0.118, 0.004, s * 0.031]), parent: root });
    void pupil;
  }
  createPart('Note', boxGeo(0.002, 0.075, 0.1), paper, { position: add3(HANDS, [0.024, 0.06, 0]), rotation: [6, 0, -14], parent: root });
  createPart('NoteFold', boxGeo(0.002, 0.075, 0.1), paper, { position: add3(HANDS, [0.044, 0.055, 0.004]), rotation: [6, 0, -38], parent: root });
  const capShape = [ellipsoid([0, 0.035, 0], [0.11, 0.035, 0.1]), ellipsoid([0.085, 0.018, 0], [0.06, 0.012, 0.085])];
  const capGeo = await implicitSurface(field(capShape, [], 0.02, null), { bounds: boundsOf(capShape, 0.02), edgeLength: 0.006, maxCells: 800000 });
  createPart('Cap', await simplifyGeometry(capGeo, { ratio: 0.4 }), tweed, { position: [0.12, 0, 0.42], rotation: [0, -35, 0], parent: root });
  return root;
}
