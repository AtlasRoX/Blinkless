const meta = { name: 'Kiln smoke test' };
function build() {
  const root = createRoot('SmokeTest');
  const metal = gameMaterial(0x556677);
  createPart('Base', cylinderGeo(0.25, 0.25, 0.06, 32), metal, { position: [0, 0.03, 0], parent: root });
  createPart('Post', cylinderGeo(0.03, 0.03, 0.8, 16), metal, { position: [0, 0.46, 0], parent: root });
  return root;
}
