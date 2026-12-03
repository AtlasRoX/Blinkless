import * as THREE from 'three';
import {
  applyMaterialTuning, artFilter, emptyTuning, loadTuning, readMaterial,
  type ArtTuning, type MaterialTuning, type Tuning,
} from '../src/tuning';

/**
 * The Tune panel: edits material and art overrides, keeps them in memory,
 * and saves them to public/tuning.json through the dev server.
 */

type Range = { key: keyof MaterialTuning & keyof ReturnType<typeof readMaterial>; label: string; min: number; max: number; step: number };
const RANGES: Range[] = [
  { key: 'roughness', label: 'Roughness', min: 0, max: 1, step: 0.01 },
  { key: 'metalness', label: 'Metalness', min: 0, max: 1, step: 0.01 },
  { key: 'normalScale', label: 'Normal depth', min: 0, max: 3, step: 0.01 },
  { key: 'emissiveIntensity', label: 'Glow', min: 0, max: 5, step: 0.01 },
  { key: 'envMapIntensity', label: 'Reflections', min: 0, max: 3, step: 0.01 },
  { key: 'opacity', label: 'Opacity', min: 0, max: 1, step: 0.01 },
];
const ART_RANGES: { key: keyof ArtTuning; label: string; min: number; max: number; step: number; base: number }[] = [
  { key: 'brightness', label: 'Brightness', min: 0, max: 2, step: 0.01, base: 1 },
  { key: 'contrast', label: 'Contrast', min: 0, max: 2, step: 0.01, base: 1 },
  { key: 'saturate', label: 'Saturation', min: 0, max: 2, step: 0.01, base: 1 },
  { key: 'hue', label: 'Hue (°)', min: -180, max: 180, step: 1, base: 0 },
  { key: 'opacity', label: 'Opacity', min: 0, max: 1, step: 0.01, base: 1 },
];

export let tuning: Tuning = emptyTuning();
const originals = new WeakMap<THREE.Material, ReturnType<typeof readMaterial>>();
let dirty = false;
let root: THREE.Object3D | undefined;
let selected: string | undefined;

const $ = (id: string) => document.getElementById(id)!;

export async function initTuning() {
  tuning = await loadTuning();
  $('save').onclick = save;
  $('copy').onclick = () => navigator.clipboard.writeText(JSON.stringify(tuning, null, 2));
  window.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
      e.preventDefault();
      void save();
    }
  });
  window.addEventListener('beforeunload', (e) => dirty && e.preventDefault());
}

function setDirty(on: boolean, text = on ? 'Unsaved changes' : 'Saved') {
  dirty = on;
  $('dirty').textContent = text;
  $('dirty').classList.toggle('on', on);
}

async function save() {
  const res = await fetch('/__inspector/tuning', { method: 'POST', body: JSON.stringify(tuning) });
  setDirty(!res.ok, res.ok ? 'Saved to public/tuning.json' : `Save failed: ${await res.text()}`);
}

function materialsOf(object: THREE.Object3D) {
  const byName = new Map<string, THREE.Material[]>();
  object.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh || !mesh.material) return;
    for (const m of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) {
      if (!(m as THREE.MeshStandardMaterial).isMeshStandardMaterial && !(m as THREE.MeshBasicMaterial).isMeshBasicMaterial) continue;
      const key = m.name || '';
      if (!byName.has(key)) byName.set(key, []);
      if (!byName.get(key)!.includes(m)) byName.get(key)!.push(m);
    }
  });
  return byName;
}

/** Snapshot originals, apply saved overrides, and show the panel for a 3D element. */
export function bindObject(object: THREE.Object3D) {
  root = object;
  const groups = materialsOf(object);
  for (const list of groups.values())
    for (const m of list) {
      if (!originals.has(m)) originals.set(m, readMaterial(m));
      const t = m.name ? tuning.materials[m.name] : undefined;
      if (t) applyMaterialTuning(m, t);
    }
  const names = [...groups.keys()].filter(Boolean).sort();
  if (!selected || !groups.has(selected)) selected = names[0];
  renderMaterialPanel();
}

/** Select the material on a mesh picked in the viewport. */
export function pick(mesh: THREE.Mesh | undefined, label?: string) {
  const m = mesh && (Array.isArray(mesh.material) ? mesh.material[0] : mesh.material);
  if (!m) return;
  selected = m.name || '';
  renderMaterialPanel(label);
}

function renderMaterialPanel(picked?: string) {
  const panel = $('tune');
  panel.innerHTML = '';
  if (!root) return;
  const groups = materialsOf(root);
  const names = [...groups.keys()].sort();
  if (!names.length) {
    panel.innerHTML = '<p class="muted">No tunable materials.</p>';
    return;
  }
  const select = document.createElement('select');
  for (const name of names) {
    const o = document.createElement('option');
    o.value = name;
    o.textContent = `${name || '(unnamed, not saved)'}${tuning.materials[name] ? ' ●' : ''} · ${groups.get(name)!.length}`;
    select.append(o);
  }
  select.value = selected ?? names[0];
  select.onchange = () => {
    selected = select.value;
    renderMaterialPanel();
  };
  panel.append(select);
  if (picked) panel.insertAdjacentHTML('beforeend', `<div class="picked">Picked: ${picked}</div>`);

  const name = select.value;
  const mats = groups.get(name)!;
  const base = originals.get(mats[0])!;
  const current = readMaterial(mats[0]);
  const overrides = () => (tuning.materials[name] ??= {});
  const update = (patch: MaterialTuning) => {
    for (const m of mats) applyMaterialTuning(m, patch);
    if (!name) return; // unnamed materials preview only
    const t = overrides();
    for (const [k, v] of Object.entries(patch) as [keyof MaterialTuning, never][]) {
      if (base[k] === v) delete t[k];
      else t[k] = v;
    }
    if (!Object.keys(t).length) delete tuning.materials[name];
    setDirty(true);
  };
  const isStd = (mats[0] as THREE.MeshStandardMaterial).isMeshStandardMaterial;

  for (const key of (isStd ? ['color', 'emissive'] : ['color']) as ('color' | 'emissive')[]) {
    const row = field(key === 'color' ? 'Colour' : 'Glow colour', current[key] !== base[key]);
    const input = Object.assign(document.createElement('input'), { type: 'color', value: current[key] });
    input.oninput = () => {
      update({ [key]: input.value });
      row.classList.toggle('changed', input.value !== base[key]);
    };
    row.append(input, document.createElement('span'));
    panel.append(row);
  }
  for (const r of RANGES) {
    if (!isStd && r.key !== 'opacity') continue;
    const row = field(r.label, current[r.key] !== base[r.key]);
    const input = Object.assign(document.createElement('input'), { type: 'range', min: r.min, max: r.max, step: r.step, value: String(current[r.key]) });
    const out = document.createElement('output');
    out.textContent = (+current[r.key]).toFixed(2);
    input.oninput = () => {
      const v = +input.value;
      out.textContent = v.toFixed(2);
      update({ [r.key]: v });
      row.classList.toggle('changed', v !== base[r.key]);
    };
    row.append(input, out);
    panel.append(row);
  }
  const reset = Object.assign(document.createElement('button'), { className: 'ghost', textContent: 'Reset material' });
  reset.onclick = () => {
    update({ ...base });
    renderMaterialPanel();
  };
  panel.append(reset);
}

function field(label: string, changed: boolean) {
  const row = document.createElement('div');
  row.className = 'field' + (changed ? ' changed' : '');
  row.innerHTML = `<label>${label}</label>`;
  return row;
}

/** Panel for a 2D art file. */
export function bindArt(path: string, img: HTMLImageElement) {
  root = undefined;
  const panel = $('tune');
  panel.innerHTML = '';
  const apply = () => {
    const t = tuning.art[path];
    img.style.filter = artFilter(t);
    img.style.opacity = String(t?.opacity ?? 1);
  };
  apply();
  for (const r of ART_RANGES) {
    const value = tuning.art[path]?.[r.key] ?? r.base;
    const row = field(r.label, value !== r.base);
    const input = Object.assign(document.createElement('input'), { type: 'range', min: r.min, max: r.max, step: r.step, value: String(value) });
    const out = document.createElement('output');
    out.textContent = String(value);
    input.oninput = () => {
      const v = +input.value;
      out.textContent = String(v);
      const t = (tuning.art[path] ??= {});
      if (v === r.base) delete t[r.key];
      else t[r.key] = v;
      if (!Object.keys(t).length) delete tuning.art[path];
      row.classList.toggle('changed', v !== r.base);
      apply();
      setDirty(true);
    };
    row.append(input, out);
    panel.append(row);
  }
  const reset = Object.assign(document.createElement('button'), { className: 'ghost', textContent: 'Reset art' });
  reset.onclick = () => {
    delete tuning.art[path];
    setDirty(true);
    bindArt(path, img);
  };
  panel.append(reset);
}
