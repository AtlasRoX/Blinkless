import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { catalog, artElement, type Element, type Loaded } from './catalog';
import { initTuning, bindObject, bindArt, pick } from './tune';
import { selectionAt, describe, worldBox, isolated, type Selection } from './isolate';
import { setWeathered } from '../src/cinematic';

// ---- Stage --------------------------------------------------------------
const canvas = document.getElementById('stage') as HTMLCanvasElement;
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.shadowMap.enabled = true;

const scene = new THREE.Scene();
const pmrem = new THREE.PMREMGenerator(renderer);
const studioEnv = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;

const camera = new THREE.PerspectiveCamera(35, 1, 0.01, 100);
camera.position.set(2.4, 1.7, 3.6);
const controls = new OrbitControls(camera, canvas);
controls.enableDamping = true;
controls.dampingFactor = 0.08;

const floor = new THREE.Mesh(new THREE.CircleGeometry(6, 64), new THREE.MeshStandardMaterial({ color: 0x1b2124, roughness: 0.95 }));
floor.rotation.x = -Math.PI / 2;
floor.receiveShadow = true;
scene.add(floor);
const grid = new THREE.GridHelper(6, 24, 0x4a5458, 0x2a3236);
(grid.material as THREE.Material).transparent = true;
(grid.material as THREE.Material).opacity = 0.35;
grid.position.y = 0.001;
scene.add(grid);

// ---- Lighting presets ---------------------------------------------------
const rigs: Record<string, THREE.Group> = {};
function rig(name: string, build: (g: THREE.Group) => void) {
  const g = new THREE.Group();
  build(g);
  g.visible = false;
  scene.add(g);
  rigs[name] = g;
}
function shadowed<T extends THREE.DirectionalLight | THREE.SpotLight>(l: T): T {
  l.castShadow = true;
  l.shadow.mapSize.set(2048, 2048);
  l.shadow.normalBias = 0.02;
  return l;
}
rig('Studio', (g) => {
  g.add(new THREE.HemisphereLight(0xcbd5e1, 0x3a332b, 0.9));
  const key = shadowed(new THREE.DirectionalLight(0xffebcd, 2.6));
  key.position.set(-3, 5, 4);
  const rim = new THREE.DirectionalLight(0x9bcaff, 1.8);
  rim.position.set(2.5, 3, -3.5);
  g.add(key, rim);
});
rig('Chapel', (g) => {
  g.add(new THREE.HemisphereLight(0x8ca5bf, 0x2b2a24, 0.25));
  const candle = new THREE.PointLight(0xffbd73, 9, 6, 2);
  candle.position.set(-1.2, 1.1, 1.2);
  candle.castShadow = true;
  const moon = shadowed(new THREE.SpotLight(0xadc5df, 60, 14, 0.5, 0.8, 1.6));
  moon.position.set(1.5, 5, -3);
  g.add(candle, moon, moon.target);
});
rig('Level', () => {});
rig('Flashlight', (g) => {
  const beam = shadowed(new THREE.SpotLight(0xffedd1, 40, 12, Math.PI / 7, 0.75, 1.7));
  beam.name = 'beam';
  g.add(beam, beam.target);
});
const background: Record<string, number> = { Studio: 0x283035, Chapel: 0x0b1115, Level: 0x05080a, Flashlight: 0x030506 };
let lighting = 'Studio';
function setLighting(name: string) {
  lighting = name;
  Object.entries(rigs).forEach(([n, g]) => (g.visible = n === name));
  scene.background = new THREE.Color(background[name]);
  scene.environment = name === 'Studio' ? studioEnv : null;
  scene.environmentIntensity = 0.35;
  renderer.toneMappingExposure = name === 'Studio' ? 1.05 : 1.2;
}

// ---- Selection ----------------------------------------------------------
const holder = new THREE.Group();
scene.add(holder);
const cache = new Map<string, Promise<Loaded>>();
let current: { element: Element; loaded: Loaded } | undefined;
let token = 0;
const state = { wireframe: false, weathering: true, turntable: false, bounds: false };
let boundsHelper: THREE.Box3Helper | undefined;

async function select(element: Element) {
  const mine = ++token;
  location.hash = element.id;
  document.querySelectorAll('[data-id]').forEach((b) => b.classList.toggle('active', (b as HTMLElement).dataset.id === element.id));
  $('title').textContent = element.name;
  $('group').textContent = element.group;
  $('notes').textContent = element.notes;
  $('stats').innerHTML = '<span class="muted">Loading…</span>';
  $('controls').innerHTML = '';
  exitIsolation(false);
  highlight(undefined);
  document.body.classList.toggle('art-mode', !!element.image);
  $('art').hidden = !element.image;
  if (element.image) return showArt(element, mine);
  if (!cache.has(element.id)) cache.set(element.id, element.load(new THREE.Scene()));
  const loaded = await cache.get(element.id)!;
  if (mine !== token) return;
  holder.clear();
  holder.rotation.y = 0;
  holder.add(loaded.object);
  current = { element, loaded };
  applyDisplay();
  frame(loaded.object);
  renderControls(loaded);
  renderStats(element, loaded.object);
  bindObject(loaded.object);
  $('source').innerHTML = element.source.map((s) => `<li><code>${s}</code></li>`).join('');
}

function frame(object: THREE.Object3D) {
  frameBox(new THREE.Box3().setFromObject(object, true));
}

function frameBox(box: THREE.Box3) {
  const size = box.getSize(new THREE.Vector3());
  const center = box.getCenter(new THREE.Vector3());
  const radius = Math.max(size.length() / 2, 0.2);
  const distance = radius / Math.sin(THREE.MathUtils.degToRad(camera.fov / 2)) * 1.05;
  const dir = new THREE.Vector3(0.55, 0.32, 1).normalize();
  controls.target.copy(center);
  camera.position.copy(center).addScaledVector(dir, distance);
  camera.near = distance / 100;
  camera.far = distance * 20;
  camera.updateProjectionMatrix();
  controls.update();
  const key = rigs.Studio.children.find((c) => (c as THREE.DirectionalLight).isDirectionalLight && c.castShadow) as THREE.DirectionalLight;
  const cam = key.shadow.camera;
  cam.left = cam.bottom = -radius * 1.5;
  cam.right = cam.top = radius * 1.5;
  cam.updateProjectionMatrix();
}

function materialsOf(object: THREE.Object3D): THREE.Material[] {
  const set = new Set<THREE.Material>();
  object.traverse((o) => {
    const m = (o as THREE.Mesh).material;
    if (m) (Array.isArray(m) ? m : [m]).forEach((x) => set.add(x));
  });
  return [...set];
}

function applyDisplay() {
  if (!current) return;
  for (const m of materialsOf(current.loaded.object)) {
    if ('wireframe' in m) (m as THREE.MeshStandardMaterial).wireframe = state.wireframe;
    if ((m as THREE.MeshStandardMaterial).isMeshStandardMaterial) setWeathered(m as THREE.MeshStandardMaterial, state.weathering);
  }
  boundsHelper?.removeFromParent();
  boundsHelper = undefined;
  if (state.bounds) {
    boundsHelper = new THREE.Box3Helper(new THREE.Box3().setFromObject(current.loaded.object, true), 0xc9a66b);
    scene.add(boundsHelper);
  }
}

function goTo(view: { position: [number, number, number]; target: [number, number, number] }) {
  exitIsolation(false);
  camera.position.set(...view.position);
  // Target just ahead of the eye, so dragging looks around instead of orbiting a far point.
  const look = new THREE.Vector3(...view.target).sub(camera.position).normalize().multiplyScalar(0.5);
  controls.target.copy(camera.position).add(look);
  camera.near = 0.03;
  camera.far = 200;
  camera.updateProjectionMatrix();
  controls.update();
}

function renderControls(loaded: Loaded) {
  const root = $('controls');
  if (loaded.views) {
    const views = [{ name: 'Exterior' }, ...loaded.views];
    loaded = { ...loaded, controls: [{ label: 'Viewpoint · WASD fly', options: views.map((v) => v.name), apply: (i) => (i ? goTo(loaded.views![i - 1]) : (exitIsolation(false), frame(loaded.object))) }, ...(loaded.controls ?? [])] };
  }
  for (const control of loaded.controls ?? []) {
    const row = document.createElement('div');
    row.className = 'control';
    row.innerHTML = `<span class="label">${control.label}</span>`;
    const seg = document.createElement('div');
    seg.className = 'segmented';
    control.options.forEach((option, i) => {
      const b = document.createElement('button');
      b.textContent = option;
      b.onclick = () => {
        control.apply(i);
        seg.querySelectorAll('button').forEach((x, j) => x.classList.toggle('on', i === j));
        if (current) renderStats(current.element, current.loaded.object);
      };
      if (i === (control.initial ?? 0)) b.classList.add('on');
      seg.append(b);
    });
    control.apply(control.initial ?? 0);
    row.append(seg);
    root.append(row);
  }
}

function renderStats(element: Element, object: THREE.Object3D) {
  let meshes = 0, triangles = 0, vertices = 0, instances = 0;
  const textures = new Map<THREE.Texture, string>();
  object.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    meshes++;
    const g = mesh.geometry;
    const count = (mesh as THREE.InstancedMesh).isInstancedMesh ? (mesh as THREE.InstancedMesh).count : 1;
    instances += count > 1 ? count : 0;
    vertices += g.attributes.position.count;
    triangles += (g.index ? g.index.count : g.attributes.position.count) / 3;
  });
  for (const m of materialsOf(object)) {
    for (const [slot, value] of Object.entries(m)) {
      const t = value as THREE.Texture;
      if (t?.isTexture && !textures.has(t)) {
        const img = t.image as { width?: number; height?: number } | undefined;
        textures.set(t, `${slot} · ${img?.width ?? '?'}×${img?.height ?? '?'}`);
      }
    }
  }
  const size = new THREE.Box3().setFromObject(object, true).getSize(new THREE.Vector3());
  const rows: [string, string][] = [
    ['Size (m)', `${size.x.toFixed(2)} × ${size.y.toFixed(2)} × ${size.z.toFixed(2)}`],
    ['Meshes', String(meshes)],
    ['Triangles', Math.round(triangles).toLocaleString()],
    ['Vertices', vertices.toLocaleString()],
    ['Materials', String(materialsOf(object).length)],
  ];
  if (instances) rows.push(['Instances', String(instances)]);
  $('stats').innerHTML =
    rows.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('') +
    (textures.size ? `<div class="textures"><dt>Textures</dt><dd>${[...textures.values()].map((t) => `<span>${t}</span>`).join('')}</dd></div>` : '');
}

async function showArt(element: Element, mine: number) {
  holder.clear();
  current = undefined;
  const img = $('art-img') as HTMLImageElement;
  img.src = element.image!;
  $('source').innerHTML = element.source.map((s) => `<li><code>${s}</code></li>`).join('');
  bindArt(element.image!, img);
  await img.decode().catch(() => {});
  const bytes = Number((await fetch(element.image!, { method: 'HEAD' })).headers.get('content-length') ?? 0);
  if (mine !== token) return;
  const rows: [string, string][] = [
    ['Pixels', `${img.naturalWidth} × ${img.naturalHeight}`],
    ['Aspect', (img.naturalWidth / img.naturalHeight).toFixed(3)],
    ['File size', bytes ? `${(bytes / 1024).toFixed(0)} KB` : '?'],
    ['Format', element.image!.split('.').pop()!.toUpperCase()],
  ];
  $('stats').innerHTML = rows.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('');
}

// ---- Picking and isolation ---------------------------------------------
// Click selects one element: a mesh, one piece of a merged batch, or one
// instance. Double-click or I shows that element alone; Esc returns.
let picked: Selection | undefined;
let pickHelper: THREE.Box3Helper | undefined;
let isolation: { group: THREE.Group; box: THREE.Box3; camera: THREE.Vector3; target: THREE.Vector3; lighting: string } | undefined;

function highlight(selection: Selection | undefined) {
  picked = selection;
  pickHelper?.removeFromParent();
  pickHelper = undefined;
  $('selection').hidden = !selection && !isolation;
  $('sel-label').textContent = selection ? describe(selection) : '';
  $('isolate').hidden = !selection || !!isolation;
  if (!selection || isolation) return;
  pickHelper = new THREE.Box3Helper(worldBox(selection).expandByScalar(0.01), 0xff6a3d);
  scene.add(pickHelper);
}

function isolate(selection: Selection) {
  if (isolation) exitIsolation(false);
  const mesh = isolated(selection);
  const box = worldBox(selection);
  const center = box.getCenter(new THREE.Vector3());
  // Stand the element on the inspection floor at the origin.
  const group = new THREE.Group();
  group.position.set(-center.x, -box.min.y, -center.z);
  group.add(mesh);
  const stage = new THREE.Group();
  stage.add(group);
  const local = box.clone().translate(group.position);
  isolation = { group: stage, box: local, camera: camera.position.clone(), target: controls.target.clone(), lighting };
  holder.visible = false;
  scene.add(stage);
  if (lighting === 'Level') $('lighting').querySelector<HTMLButtonElement>('button')!.click();
  frameBox(local);
  highlight(undefined);
  $('selection').hidden = false;
  $('sel-label').textContent = `Isolated · ${describe(selection)}`;
  $('show-all').hidden = false;
  const size = box.getSize(new THREE.Vector3());
  const count = selection.piece?.count ?? (mesh.geometry.index?.count ?? mesh.geometry.attributes.position.count);
  $('stats').innerHTML = ([
    ['Size (m)', `${size.x.toFixed(2)} × ${size.y.toFixed(2)} × ${size.z.toFixed(2)}`],
    ['Triangles', Math.round(count / 3).toLocaleString()],
    ['Material', (mesh.material as THREE.Material).name || '(unnamed)'],
  ] as [string, string][]).map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('');
  pick(selection.mesh, describe(selection));
}

function exitIsolation(restore = true) {
  if (!isolation) return;
  const { group, camera: pos, target, lighting: was } = isolation;
  group.removeFromParent();
  isolation = undefined;
  holder.visible = true;
  $('show-all').hidden = true;
  $('selection').hidden = true;
  if (!restore) return;
  camera.position.copy(pos);
  controls.target.copy(target);
  controls.update();
  if (was !== lighting) Array.from($('lighting').querySelectorAll<HTMLButtonElement>('button')).find((b) => b.textContent === was)?.click();
  if (current) renderStats(current.element, current.loaded.object);
}
$('isolate').onclick = () => picked && isolate(picked);
$('show-all').onclick = () => exitIsolation();

function hitAt(e: MouseEvent): Selection | undefined {
  const r = canvas.getBoundingClientRect();
  raycaster.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), camera);
  const root = isolation?.group ?? holder;
  // Skip effect layers (light beams, reflections, decals, flames): they are
  // not surfaces and would block clicks on what lies behind them.
  const solid = (h: THREE.Intersection) => {
    const mesh = h.object as THREE.Mesh;
    if (!mesh.isMesh || !mesh.visible) return false;
    const m = (Array.isArray(mesh.material) ? mesh.material[0] : mesh.material) as THREE.Material;
    return m.depthWrite && !(m as THREE.ShaderMaterial).isShaderMaterial;
  };
  const hit = raycaster.intersectObject(root, true).find(solid);
  return hit && selectionAt(hit);
}
const raycaster = new THREE.Raycaster();
let down: { x: number; y: number } | undefined;
canvas.addEventListener('pointerdown', (e) => (down = { x: e.clientX, y: e.clientY }));
canvas.addEventListener('pointerup', (e) => {
  if (!down || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 4) return;
  if (isolation) return;
  const selection = hitAt(e);
  highlight(selection);
  if (selection) pick(selection.mesh, describe(selection));
});
canvas.addEventListener('dblclick', (e) => {
  if (isolation) return;
  const selection = hitAt(e);
  if (selection) isolate(selection);
});

// ---- UI -----------------------------------------------------------------
function $(id: string) {
  return document.getElementById(id)!;
}

const list = $('elements');
await initTuning();
try {
  const art: string[] = await (await fetch('/__inspector/art')).json();
  catalog.push(...art.map(artElement));
} catch {
  /* art list needs the dev server */
}
for (const groupName of ['Characters', 'Props', 'Materials', 'Level', 'Art'] as const) {
  const section = document.createElement('section');
  section.innerHTML = `<h3>${groupName}</h3>`;
  for (const element of catalog.filter((e) => e.group === groupName)) {
    const b = document.createElement('button');
    b.dataset.id = element.id;
    b.innerHTML = `<span>${element.name}</span><small>${element.source[0]}</small>`;
    b.onclick = () => select(element);
    section.append(b);
  }
  list.append(section);
}

const lightingRoot = $('lighting');
for (const name of Object.keys(rigs)) {
  const b = document.createElement('button');
  b.textContent = name;
  b.onclick = () => {
    setLighting(name);
    lightingRoot.querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === b));
  };
  if (name === lighting) b.classList.add('on');
  lightingRoot.append(b);
}
setLighting(lighting);

document.querySelectorAll<HTMLInputElement>('[data-toggle]').forEach((input) => {
  const key = input.dataset.toggle as keyof typeof state;
  input.checked = state[key];
  input.onchange = () => {
    state[key] = input.checked;
    applyDisplay();
  };
});
$('reframe').onclick = () => (isolation ? frameBox(isolation.box) : current && frame(current.loaded.object));

// Fly camera: moves the camera and orbit target together.
const held = new Set<string>();
window.addEventListener('keyup', (e) => held.delete(e.key.toLowerCase()));
window.addEventListener('blur', () => held.clear());
function fly(dt: number) {
  if (!held.size) return;
  const forward = controls.target.clone().sub(camera.position).setY(0).normalize();
  const right = new THREE.Vector3().crossVectors(forward, camera.up).normalize();
  const move = new THREE.Vector3();
  if (held.has('w')) move.add(forward);
  if (held.has('s')) move.sub(forward);
  if (held.has('d')) move.add(right);
  if (held.has('a')) move.sub(right);
  if (held.has('e')) move.y += 1;
  if (held.has('q')) move.y -= 1;
  if (!move.lengthSq()) return;
  move.normalize().multiplyScalar(dt * (held.has('shift') ? 9 : 3));
  camera.position.add(move);
  controls.target.add(move);
}

window.addEventListener('keydown', (e) => {
  if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement || e.ctrlKey || e.metaKey) return;
  held.add(e.key.toLowerCase());
  const i = catalog.findIndex((x) => x.id === current?.element.id);
  if (e.key === 'ArrowDown' || e.key === 'j') select(catalog[(i + 1) % catalog.length]);
  if (e.key === 'ArrowUp' || e.key === 'k') select(catalog[(i - 1 + catalog.length) % catalog.length]);
  if (e.key === 'f') $('reframe').click();
  if (e.key === 'i' && picked && !isolation) isolate(picked);
  if (e.key === 'Escape') isolation ? exitIsolation() : highlight(undefined);
});

// ---- Loop ---------------------------------------------------------------
function resize() {
  const { clientWidth: w, clientHeight: h } = canvas.parentElement!;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}
new ResizeObserver(resize).observe(canvas.parentElement!);
resize();

const clock = new THREE.Clock();
renderer.setAnimationLoop(() => {
  const dt = Math.min(clock.getDelta(), 0.05);
  const t = clock.elapsedTime;
  if (state.turntable) holder.rotation.y += dt * 0.35;
  const beam = rigs.Flashlight.getObjectByName('beam') as THREE.SpotLight;
  beam.position.copy(camera.position);
  beam.target.position.copy(controls.target);
  fly(dt);
  current?.loaded.tick?.(dt, t);
  controls.update();
  renderer.render(scene, camera);
});

// Dev hook for scripted checks: window.__inspector.select('pew')
(window as unknown as { __inspector: unknown }).__inspector = {
  scene,
  camera,
  controls,
  catalog,
  select: (id: string) => select(catalog.find((e) => e.id === id) ?? catalog[0]),
};

select(catalog.find((e) => e.id === location.hash.slice(1)) ?? catalog[0]);
window.addEventListener('hashchange', () => {
  const e = catalog.find((x) => x.id === location.hash.slice(1));
  if (e && e.id !== current?.element.id) select(e);
});
