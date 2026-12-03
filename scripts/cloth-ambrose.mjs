// Drapes Ambrose Hale's watch-cloak with a cloth simulation, then writes the
// Kiln source for the whole figure with the settled cloth baked in.
//
//   node scripts/cloth-ambrose.mjs
//   node kiln.mjs render assets/source/ambrose.kiln.js --views output/ambrose.png
//
// Method: position-based dynamics. A cape cut as a cone is pinned around the
// collar and dropped over a hidden kneeling body (capsules and spheres), the
// communion rail and the floor. Folds come from the physics, not from noise.
// Frame: metres, +X forward (toward the rail), +Y up, +Z right; origin is the
// floor under the centre of the knees. The rail's top is ~1.0 m up, 0.42 m ahead.
import fs from 'node:fs/promises';

const COLS = 112, ROWS = 72;               // cloth resolution
const THETA0 = (58 * Math.PI) / 180, THETA1 = (302 * Math.PI) / 180; // open at the front
const ANCHOR = { x: 0.035, y: 1.165, rx: 0.115, rz: 0.15 };           // collar ring
const SLANT = 1.34;                         // collar to hem, along the cloth
const STEPS = 560, SUB = 2, ITER = 22, DT = 1 / 120;
const MARGIN = 0.011;

// ---- the hidden body, inflated by the coat beneath the cloak ----------------------
const cap = (a, b, r) => ({ a, b, r });
const sph = (c, r) => ({ a: c, b: c, r });
const side = (p, s) => [p[0], p[1], p[2] * s];
const KNEE = [0, 0.075, 0.125], HIP = [-0.07, 0.5, 0.105], ANKLE = [-0.44, 0.07, 0.11], TOE = [-0.53, 0.055, 0.1];
const SHOULDER = [0.07, 1.06, 0.18], ELBOW = [0.33, 1.03, 0.19], WRIST = [0.45, 1.05, 0.06];
const HEAD = [0.185, 1.275, 0.01];
const BODY = [
  cap([-0.08, 0.5, 0], [0.06, 0.9, 0], 0.172),
  sph([-0.04, 0.98, 0], 0.165),
  cap(side(SHOULDER, -1), SHOULDER, 0.088),
  cap([0.11, 1.1, 0], [0.16, 1.2, 0], 0.065),
  sph(HEAD, 0.155), // the hood around the head
  sph([HEAD[0] - 0.09, HEAD[1] + 0.02, 0], 0.15),
];
for (const s of [-1, 1]) {
  BODY.push(cap(side(SHOULDER, s), side(ELBOW, s), 0.075), cap(side(ELBOW, s), side(WRIST, s), 0.062));
  BODY.push(cap(side(HIP, s), side(KNEE, s), 0.105), sph(side(KNEE, s), 0.09));
  BODY.push(cap(side(KNEE, s), side(ANKLE, s), 0.072), cap(side(ANKLE, s), side(TOE, s), 0.058));
}
// The communion rail: top rail and the balusters below it.
const BOXES = [
  { min: [0.32, 0.875, -2], max: [0.52, 1.02, 2] },
  { min: [0.37, -1, -2], max: [0.47, 0.9, 2] },
];

// ---- cloth -------------------------------------------------------------------------
const N = COLS * ROWS;
const pos = new Float32Array(N * 3), prev = new Float32Array(N * 3), inv = new Float32Array(N);
const at = (c, r) => r * COLS + c;
for (let r = 0; r < ROWS; r++) {
  const v = r / (ROWS - 1), drop = v * SLANT;
  const height = Math.min(drop * 0.8, ANCHOR.y - 0.03), spread = Math.sqrt(Math.max(0, drop * drop - height * height));
  for (let c = 0; c < COLS; c++) {
    const th = THETA0 + (THETA1 - THETA0) * (c / (COLS - 1));
    const x = ANCHOR.x + Math.cos(th) * (ANCHOR.rx + spread * 0.7), z = Math.sin(th) * (ANCHOR.rz + spread * 0.75);
    const i = at(c, r) * 3;
    pos[i] = prev[i] = x; pos[i + 1] = prev[i + 1] = ANCHOR.y - height; pos[i + 2] = prev[i + 2] = z;
    inv[at(c, r)] = r === 0 ? 0 : 1;
  }
}
// Constraints from the cut pattern: structural, shear and bending.
const ci = [], cj = [], rest = [], stiff = [];
const link = (a, b, k) => { ci.push(a); cj.push(b); const dx = pos[a * 3] - pos[b * 3], dy = pos[a * 3 + 1] - pos[b * 3 + 1], dz = pos[a * 3 + 2] - pos[b * 3 + 2]; rest.push(Math.hypot(dx, dy, dz)); stiff.push(k); };
for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
  const i = at(c, r);
  if (c + 1 < COLS) link(i, at(c + 1, r), 1);
  if (r + 1 < ROWS) link(i, at(c, r + 1), 1);
  if (c + 1 < COLS && r + 1 < ROWS) { link(i, at(c + 1, r + 1), 0.6); link(at(c + 1, r), at(c, r + 1), 0.6); }
  if (c + 2 < COLS) link(i, at(c + 2, r), 0.18);
  if (r + 2 < ROWS) link(i, at(c, r + 2), 0.18);
}
const CI = Int32Array.from(ci), CJ = Int32Array.from(cj), REST = Float32Array.from(rest), K = Float32Array.from(stiff);

function collide(i) {
  let x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2], hitFloor = false;
  for (const { a, b, r } of BODY) {
    const abx = b[0] - a[0], aby = b[1] - a[1], abz = b[2] - a[2], ll = abx * abx + aby * aby + abz * abz;
    const t = ll > 0 ? Math.max(0, Math.min(1, ((x - a[0]) * abx + (y - a[1]) * aby + (z - a[2]) * abz) / ll)) : 0;
    const px = a[0] + abx * t, py = a[1] + aby * t, pz = a[2] + abz * t;
    const dx = x - px, dy = y - py, dz = z - pz, d = Math.hypot(dx, dy, dz), want = r + MARGIN;
    if (d < want && d > 1e-6) { const s = want / d; x = px + dx * s; y = py + dy * s; z = pz + dz * s; }
  }
  for (const { min, max } of BOXES) {
    if (x > min[0] - MARGIN && x < max[0] + MARGIN && y > min[1] - MARGIN && y < max[1] + MARGIN && z > min[2] && z < max[2]) {
      const push = [[x - (min[0] - MARGIN), 0, min[0] - MARGIN], [max[0] + MARGIN - x, 0, max[0] + MARGIN], [y - (min[1] - MARGIN), 1, min[1] - MARGIN], [max[1] + MARGIN - y, 1, max[1] + MARGIN]];
      push.sort((p, q) => p[0] - q[0]);
      if (push[0][1] === 0) x = push[0][2]; else y = push[0][2];
    }
  }
  if (y < MARGIN) { y = MARGIN; hitFloor = true; }
  pos[i * 3] = x; pos[i * 3 + 1] = y; pos[i * 3 + 2] = z;
  return hitFloor;
}

console.time('drape');
const g = -9.8 * DT * DT;
for (let step = 0; step < STEPS * SUB; step++) {
  const damping = step < 200 ? 0.97 : 0.992;
  for (let i = 0; i < N; i++) {
    if (!inv[i]) continue;
    for (let k = 0; k < 3; k++) {
      const p = pos[i * 3 + k], v = (p - prev[i * 3 + k]) * damping;
      prev[i * 3 + k] = p; pos[i * 3 + k] = p + v + (k === 1 ? g : 0);
    }
  }
  for (let it = 0; it < ITER; it++) {
    for (let n = 0; n < CI.length; n++) {
      const a = CI[n], b = CJ[n], wa = inv[a], wb = inv[b], w = wa + wb;
      if (!w) continue;
      const ax = a * 3, bx = b * 3;
      const dx = pos[bx] - pos[ax], dy = pos[bx + 1] - pos[ax + 1], dz = pos[bx + 2] - pos[ax + 2];
      const d = Math.sqrt(dx * dx + dy * dy + dz * dz);
      if (d < 1e-9) continue;
      let diff = (d - REST[n]) / d;
      if (diff < 0) diff *= 0.35; // cloth resists stretching far more than compression
      const s = (diff * K[n]) / w;
      pos[ax] += dx * s * wa; pos[ax + 1] += dy * s * wa; pos[ax + 2] += dz * s * wa;
      pos[bx] -= dx * s * wb; pos[bx + 1] -= dy * s * wb; pos[bx + 2] -= dz * s * wb;
    }
    if (it % 4 === 3) for (let i = 0; i < N; i++) if (inv[i]) collide(i);
  }
  for (let i = 0; i < N; i++) {
    if (!inv[i]) continue;
    if (collide(i)) { prev[i * 3] = pos[i * 3] * 0.6 + prev[i * 3] * 0.4; prev[i * 3 + 2] = pos[i * 3 + 2] * 0.6 + prev[i * 3 + 2] * 0.4; } // floor friction
  }
}
console.timeEnd('drape');

// Bake as millimetres to keep the source small.
const mm = Array.from(pos, (v) => Math.round(v * 1000));
let lowest = Infinity; for (let i = 1; i < mm.length; i += 3) lowest = Math.min(lowest, mm[i]);
const template = await fs.readFile('assets/source/ambrose.template.kiln.js', 'utf8');
const source = template
  .replace('/*CLOTH_COLS*/0', String(COLS))
  .replace('/*CLOTH_ROWS*/0', String(ROWS))
  .replace('/*CLOTH_MM*/[]', `[${mm.join(',')}]`);
await fs.writeFile('assets/source/ambrose.kiln.js', source);
console.log(`Draped ${N} particles, ${CI.length} constraints. Lowest point ${lowest} mm. Wrote assets/source/ambrose.kiln.js (${(source.length / 1024).toFixed(0)} KB).`);
