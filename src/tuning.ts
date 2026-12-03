import * as THREE from 'three';

/**
 * Appearance overrides authored in the inspector (`/inspector/`) and saved to
 * `public/tuning.json`. The game applies them after loading, so a fix made in
 * the inspector ships without touching the source that builds the asset.
 *
 * Materials are matched by `material.name`. Code-built materials get their
 * names from `nameMaterials()`; GLB materials keep the names from the file.
 */

export type MaterialTuning = Partial<{
  color: string;
  emissive: string;
  emissiveIntensity: number;
  roughness: number;
  metalness: number;
  normalScale: number;
  envMapIntensity: number;
  opacity: number;
}>;

export type ArtTuning = Partial<{ brightness: number; contrast: number; saturate: number; hue: number; opacity: number }>;

export type Tuning = { materials: Record<string, MaterialTuning>; art: Record<string, ArtTuning> };

export const emptyTuning = (): Tuning => ({ materials: {}, art: {} });

export async function loadTuning(): Promise<Tuning> {
  try {
    const res = await fetch('/tuning.json', { cache: 'no-store' });
    if (!res.ok) return emptyTuning();
    const data = (await res.json()) as Partial<Tuning>;
    return { materials: data.materials ?? {}, art: data.art ?? {} };
  } catch {
    return emptyTuning();
  }
}

/** Give code-built materials stable names, e.g. `world.stone`. Keeps existing names. */
export function nameMaterials(prefix: string, materials: Record<string, THREE.Material | THREE.Material[]>): void {
  for (const [key, value] of Object.entries(materials)) {
    const list = Array.isArray(value) ? value : [value];
    list.forEach((m, i) => {
      if (!m.name) m.name = `${prefix}.${key}${list.length > 1 ? `.${i}` : ''}`;
    });
  }
}

/** Snapshot of the tunable fields, taken before any override, so the inspector can reset. */
export function readMaterial(m: THREE.Material): Required<MaterialTuning> {
  const s = m as THREE.MeshStandardMaterial;
  return {
    color: s.color ? `#${s.color.getHexString()}` : '#ffffff',
    emissive: s.emissive ? `#${s.emissive.getHexString()}` : '#000000',
    emissiveIntensity: s.emissiveIntensity ?? 1,
    roughness: s.roughness ?? 1,
    metalness: s.metalness ?? 0,
    normalScale: s.normalScale?.x ?? 1,
    envMapIntensity: s.envMapIntensity ?? 1,
    opacity: m.opacity,
  };
}

export function applyMaterialTuning(m: THREE.Material, t: MaterialTuning): void {
  const s = m as THREE.MeshStandardMaterial;
  if (t.color !== undefined && s.color) s.color.set(t.color);
  if (t.emissive !== undefined && s.emissive) s.emissive.set(t.emissive);
  if (t.emissiveIntensity !== undefined && 'emissiveIntensity' in s) s.emissiveIntensity = t.emissiveIntensity;
  if (t.roughness !== undefined && 'roughness' in s) s.roughness = t.roughness;
  if (t.metalness !== undefined && 'metalness' in s) s.metalness = t.metalness;
  if (t.normalScale !== undefined && s.normalScale) s.normalScale.setScalar(t.normalScale);
  if (t.envMapIntensity !== undefined && 'envMapIntensity' in s) s.envMapIntensity = t.envMapIntensity;
  if (t.opacity !== undefined) {
    m.opacity = t.opacity;
    if (t.opacity < 1) m.transparent = true;
  }
}

/** Apply every material override found under `root`. */
export function applyTuning(root: THREE.Object3D, tuning: Tuning): void {
  root.traverse((o) => {
    const mat = (o as THREE.Mesh).material;
    if (!mat) return;
    for (const m of Array.isArray(mat) ? mat : [mat]) {
      const t = m.name ? tuning.materials[m.name] : undefined;
      if (t) applyMaterialTuning(m, t);
    }
  });
}

export function artFilter(t: ArtTuning | undefined): string {
  if (!t) return '';
  const parts: string[] = [];
  if (t.brightness !== undefined && t.brightness !== 1) parts.push(`brightness(${t.brightness})`);
  if (t.contrast !== undefined && t.contrast !== 1) parts.push(`contrast(${t.contrast})`);
  if (t.saturate !== undefined && t.saturate !== 1) parts.push(`saturate(${t.saturate})`);
  if (t.hue) parts.push(`hue-rotate(${t.hue}deg)`);
  return parts.join(' ');
}

/** Apply art overrides to every `<img>` whose src matches a tuned file. */
export function applyArtTuning(tuning: Tuning, root: ParentNode = document): void {
  root.querySelectorAll('img').forEach((img) => {
    const path = decodeURI(new URL(img.src, location.href).pathname);
    const t = tuning.art[path];
    if (!t) return;
    img.style.filter = artFilter(t);
    if (t.opacity !== undefined) img.style.opacity = String(t.opacity);
  });
}
