import * as T from "three";
import type { ModelPose, Vec3, BatchData } from "./model-data";
import { normalizeAngle, signedAngle } from "./north";

export type AlignmentFace = {
  modelId: string;
  center: Vec3;
  normal: Vec3;
  positions: number[];
};

// Recover the connected planar surface of the picked IFC element, not just
// the hit triangle or the bounding box of its whole floor batch.
export function alignmentFace(hit: T.Intersection, meshes: T.Object3D[]): AlignmentFace {
  if (!hit.face || hit.faceIndex == null) throw new Error("Selecione uma face do IFC.");
  const picked = hit.object as T.Mesh;
  const modelId = picked.userData.modelId as string;
  const element = picked.userData.ids?.[hit.faceIndex] ?? picked.userData.itemID;
  const normal = hit.face.normal.clone().applyNormalMatrix(new T.Matrix3().getNormalMatrix(picked.matrixWorld)).normalize();
  if (Math.hypot(normal.x, normal.z) < 0.1)
    throw new Error("Escolha uma face lateral de parede ou elemento. Uma face horizontal não define a rotação em planta.");
  const plane = new T.Plane().setFromNormalAndCoplanarPoint(normal, hit.point);
  const triangles: { points: T.Vector3[]; keys: string[]; area: number }[] = [];
  let seed = -1;
  const key = (p: T.Vector3) => [p.x, p.y, p.z].map((n) => Math.round(n / 1e-5)).join(",");
  for (const object of meshes) {
    const mesh = object as T.Mesh;
    if (!mesh.isMesh || mesh.userData.modelId !== modelId || (element == null && mesh !== picked)) continue;
    const geometry = mesh.geometry;
    const position = geometry.getAttribute("position");
    const index = geometry.index;
    const ranges = mesh.userData.ranges as BatchData["ranges"] | undefined;
    const spans = ranges && element != null
      ? ranges.filter((range) => range.id === element)
      : [{ start: 0, count: index?.count ?? position.count }];
    for (const { start, count } of spans) {
      for (let i = start; i < start + count; i += 3) {
        const id = mesh.userData.ids?.[i / 3] ?? mesh.userData.itemID;
        if (element != null && id !== element) continue;
        const points = [0, 1, 2].map((j) => new T.Vector3().fromBufferAttribute(position, index ? index.getX(i + j) : i + j).applyMatrix4(mesh.matrixWorld));
        if (points.some((p) => Math.abs(plane.distanceToPoint(p)) > 1e-4)) continue;
        const area = new T.Triangle(...points as [T.Vector3, T.Vector3, T.Vector3]).getArea();
        if (area < 1e-12) continue;
        if (mesh === picked && i / 3 === hit.faceIndex) seed = triangles.length;
        triangles.push({ points, keys: points.map(key), area });
      }
    }
  }
  if (seed < 0) throw new Error("Não foi possível identificar a face plana deste elemento.");
  const vertices = new Map<string, number[]>();
  triangles.forEach((triangle, i) => triangle.keys.forEach((k) => {
    const neighbors = vertices.get(k) ?? [];
    neighbors.push(i);
    vertices.set(k, neighbors);
  }));
  const queue = [seed], visited = new Set([seed]);
  const center = new T.Vector3(), positions: number[] = [];
  let area = 0;
  for (let q = 0; q < queue.length; q++) {
    const triangle = triangles[queue[q]];
    area += triangle.area;
    for (const p of triangle.points) {
      center.addScaledVector(p, triangle.area / 3);
      positions.push(...p.toArray());
    }
    for (const k of triangle.keys) {
      for (const i of vertices.get(k) ?? []) {
        if (!visited.has(i)) { visited.add(i); queue.push(i); }
      }
      vertices.delete(k);
    }
  }
  return { modelId, center: center.divideScalar(area).toArray(), normal: normal.toArray(), positions };
}

export function alignCorrespondingFaces(pose: ModelPose, source: AlignmentFace, target: AlignmentFace) {
  const a = new T.Vector3().fromArray(source.normal).normalize();
  const b = new T.Vector3().fromArray(target.normal).normalize();
  if (source.modelId === target.modelId) throw new Error("Escolha a face correspondente em outro IFC.");
  if (Math.min(Math.hypot(a.x, a.z), Math.hypot(b.x, b.z)) < 0.1)
    throw new Error("Escolha faces laterais para definir a rotação em planta.");
  if (Math.abs(a.y - b.y) > 0.02)
    throw new Error("As faces têm inclinações diferentes. Escolha faces correspondentes do mesmo lado da parede.");
  const correction = signedAngle(T.MathUtils.radToDeg(Math.atan2(b.x, b.z) - Math.atan2(a.x, a.z)));
  const position = new T.Vector3().fromArray(pose.position)
    .sub(new T.Vector3().fromArray(source.center))
    .applyAxisAngle(new T.Vector3(0, 1, 0), T.MathUtils.degToRad(correction))
    .add(new T.Vector3().fromArray(target.center)).toArray();
  return { pose: { ...pose, position, angle: normalizeAngle(pose.angle + correction) }, correction };
}
