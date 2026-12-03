import * as THREE from 'three';
import { MeshoptSimplifier } from 'three/addons/libs/meshopt_simplifier.module.js';

/**
 * Distance detail for the heavy scans (angels, the Veiled, Ambrose, the pews, props).
 *
 * meshoptimizer simplifies a mesh's index buffer only: the simplified geometry shares
 * every vertex attribute with the original (positions, normals, skin weights, morph
 * targets), so skinned and morphing statues keep posing exactly, and no vertex data is
 * duplicated. Far away (and in every shadow and reflection pass drawn from that far)
 * a mesh draws the simplified triangles. Bounds are kept from the full mesh so what the
 * observation rules see never changes.
 */
const simplified = new WeakMap<THREE.BufferGeometry, THREE.BufferGeometry>();
type Entry = { mesh: THREE.Mesh; full: THREE.BufferGeometry; low: THREE.BufferGeometry; distance: number };
const entries: Entry[] = [];
const at = new THREE.Vector3();

export const lodReady = MeshoptSimplifier.ready;

/** A geometry sharing `g`'s attributes, with about `ratio` of its triangles. */
export function simplify(g: THREE.BufferGeometry, ratio: number, error = .015) {
  const cached = simplified.get(g);
  if (cached) return cached;
  const position = g.attributes.position;
  if (!position) return g;
  const index = g.index ? new Uint32Array(g.index.array) : Uint32Array.from({ length: position.count }, (_, i) => i);
  // Scans arrive quantized and interleaved (16-bit, normalized): read them back as floats.
  const plain = !(position as THREE.InterleavedBufferAttribute).isInterleavedBufferAttribute && position.array instanceof Float32Array && position.itemSize === 3;
  const positions = plain ? position.array as Float32Array : new Float32Array(position.count * 3);
  if (!plain) for (let i = 0; i < position.count; i++) { positions[i * 3] = position.getX(i); positions[i * 3 + 1] = position.getY(i); positions[i * 3 + 2] = position.getZ(i); }
  const [lod] = MeshoptSimplifier.simplify(index, positions, 3, Math.max(3, Math.floor(index.length * ratio / 3) * 3), error, []);
  if (lod.length >= index.length * .9) { simplified.set(g, g); return g; }
  const low = new THREE.BufferGeometry();
  for (const [name, attribute] of Object.entries(g.attributes)) low.setAttribute(name, attribute);
  low.morphAttributes = g.morphAttributes; low.morphTargetsRelative = g.morphTargetsRelative;
  low.setIndex(new THREE.BufferAttribute(lod, 1));
  if (!g.boundingBox) g.computeBoundingBox();
  if (!g.boundingSphere) g.computeBoundingSphere();
  low.boundingBox = g.boundingBox!.clone(); low.boundingSphere = g.boundingSphere!.clone();
  simplified.set(g, low);
  return low;
}

/** Draw `mesh` at about `ratio` of its triangles beyond `distance` metres. Ratio 1 at any distance means always simplified. */
export function addLod(mesh: THREE.Mesh, ratio: number, distance: number) {
  const full = mesh.geometry, low = simplify(full, ratio);
  if (low !== full) entries.push({ mesh, full, low, distance });
}

/** Swap each registered mesh to the geometry its distance from the eye calls for. */
export function updateLods(camera: THREE.Camera) {
  for (const e of entries) {
    e.mesh.getWorldPosition(at);
    const want = at.distanceToSquared(camera.position) > e.distance * e.distance ? e.low : e.full;
    if (e.mesh.geometry !== want) e.mesh.geometry = want;
  }
}

/** How many meshes carry a distance detail, and the triangles saved when all are far. */
export function lodStats() {
  const tris = (g: THREE.BufferGeometry) => (g.index ? g.index.count : g.attributes.position.count) / 3;
  return { meshes: entries.length, saved: entries.reduce((n, e) => n + tris(e.full) - tris(e.low), 0) };
}
