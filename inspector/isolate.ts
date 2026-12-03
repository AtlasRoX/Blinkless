import * as THREE from 'three';
import type { Piece } from '../src/merge';

/**
 * One clickable element: a whole mesh, one piece of a merged batch
 * (see src/merge.ts), or one instance of an InstancedMesh.
 */
export type Selection = { mesh: THREE.Mesh; piece?: Piece; index?: number; instanceId?: number };

export function selectionAt(hit: THREE.Intersection): Selection {
  const mesh = hit.object as THREE.Mesh;
  const instanceId = (mesh as THREE.InstancedMesh).isInstancedMesh ? hit.instanceId : undefined;
  const pieces = mesh.geometry.userData.pieces as Piece[] | undefined;
  if (pieces && hit.faceIndex != null) {
    const at = hit.faceIndex * 3;
    const index = pieces.findIndex((p) => at >= p.start && at < p.start + p.count);
    if (index >= 0) return { mesh, piece: pieces[index], index, instanceId };
  }
  return { mesh, instanceId };
}

export function describe(s: Selection): string {
  const parts = [s.mesh.name || (s.mesh.material as THREE.Material).name || s.mesh.type];
  if (s.index !== undefined) parts.push(`piece ${s.index + 1} of ${(s.mesh.geometry.userData.pieces as Piece[]).length}`);
  if (s.instanceId !== undefined) parts.push(`instance ${s.instanceId + 1} of ${(s.mesh as THREE.InstancedMesh).count}`);
  return parts.join(' · ');
}

/** World matrix of the selection, including the instance transform. */
function matrixOf(s: Selection): THREE.Matrix4 {
  s.mesh.updateWorldMatrix(true, false);
  const m = s.mesh.matrixWorld.clone();
  if (s.instanceId !== undefined) {
    const inst = new THREE.Matrix4();
    (s.mesh as THREE.InstancedMesh).getMatrixAt(s.instanceId, inst);
    m.multiply(inst);
  }
  return m;
}

/** Geometry that draws only the selected piece, sharing the original buffers. */
function geometryOf(s: Selection): THREE.BufferGeometry {
  const src = s.mesh.geometry;
  if (!s.piece) return src;
  const g = new THREE.BufferGeometry();
  for (const [name, attr] of Object.entries(src.attributes)) g.setAttribute(name, attr);
  if (src.index) g.setIndex(src.index);
  g.setDrawRange(s.piece.start, s.piece.count);
  g.boundingBox = localBox(s);
  g.boundingSphere = g.boundingBox.getBoundingSphere(new THREE.Sphere());
  return g;
}

function localBox(s: Selection): THREE.Box3 {
  const src = s.mesh.geometry;
  if (!s.piece) {
    if (!src.boundingBox) src.computeBoundingBox();
    return src.boundingBox!.clone();
  }
  const pos = src.attributes.position;
  const box = new THREE.Box3();
  const v = new THREE.Vector3();
  for (let i = s.piece.start; i < s.piece.start + s.piece.count; i++) box.expandByPoint(v.fromBufferAttribute(pos, src.index ? src.index.getX(i) : i));
  return box;
}

export function worldBox(s: Selection): THREE.Box3 {
  return localBox(s).applyMatrix4(matrixOf(s));
}

/** A standalone mesh showing only the selection, in world space, sharing its material. */
export function isolated(s: Selection): THREE.Mesh {
  const mesh = new THREE.Mesh(geometryOf(s), s.mesh.material);
  mesh.name = describe(s);
  mesh.matrixAutoUpdate = false;
  mesh.matrix.copy(matrixOf(s));
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
}
