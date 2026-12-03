// Blinkless: the watchman's lamp-oil can, dropped and lying on its side.
// A squat tinned-steel oiler with a conical top, a long thin spout and a
// looped handle. Frame: metres, +X along the spout, +Y up; lies on its side.
const meta = { name: 'Lamp oil can', role: 'prop' };
function build() {
  const root = createRoot('OilCan');
  const tin = gameMaterial(0x6d6a5f, { metalness: 0.75, roughness: 0.42, flatShading: false, name: 'oilcan_tin' });
  const brass = gameMaterial(0x8a6d3b, { metalness: 0.85, roughness: 0.38, flatShading: false, name: 'oilcan_brass' });
  // Lying on its side: the can's own axis runs along +X.
  const can = createPivot('Can', [0, 0.062, 0], root);
  can.rotation.z = -Math.PI / 2;
  createPart('Body', cylinderGeo(0.06, 0.062, 0.11, 32), tin, { position: [0, 0, 0], parent: can });
  createPart('Shoulder', cylinderGeo(0.022, 0.06, 0.05, 32), tin, { position: [0, 0.08, 0], parent: can });
  createPart('Rim', cylinderGeo(0.063, 0.063, 0.008, 32), brass, { position: [0, -0.055, 0], parent: can });
  createPart('Neck', cylinderGeo(0.012, 0.016, 0.03, 16), brass, { position: [0, 0.118, 0], parent: can });
  createPart('Spout', cylinderGeo(0.004, 0.008, 0.2, 12), brass, { position: [0, 0.228, 0], parent: can });
  createPart('Handle', torusGeo(0.045, 0.006, 8, 24), tin, { position: [0, 0, -0.07], rotation: [0, 90, 0], parent: can });
  return root;
}
