import * as T from "three";
import type { MeshBVH } from "three-mesh-bvh";

type Segment = { a: T.Vector3; b: T.Vector3 };
export type Section = {
  segments: Segment[];
  corners: T.Vector3[];
  fill: number[];
  fills: { color?: string; opacity?: number; fill: number[] }[];
};
const tolerance = 1e-5;
const pointKey = (p: T.Vector3) =>
  [p.x, p.y, p.z].map((n) => Math.round(n / tolerance)).join(",");

function triangleSection(vertices: T.Vector3[], plane: T.Plane) {
  const distances = vertices.map((p) => plane.distanceToPoint(p));
  if (!distances.some((d) => d < -tolerance)) return;
  const points: T.Vector3[] = [];
  vertices.forEach((a, i) => {
    const j = (i + 1) % 3;
    const d = distances[i],
      next = distances[j];
    if (Math.abs(d) <= tolerance)
      points.push(plane.projectPoint(a, new T.Vector3()));
    if (
      (d < -tolerance && next > tolerance) ||
      (d > tolerance && next < -tolerance)
    )
      points.push(a.clone().lerp(vertices[j], d / (d - next)));
  });
  if (
    points.length === 2 &&
    points[0].distanceToSquared(points[1]) > tolerance ** 2
  )
    return { a: points[0], b: points[1] };
}

function contains(p: T.Vector2, polygon: T.Vector2[]) {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const a = polygon[i],
      b = polygon[j];
    if (
      a.y > p.y !== b.y > p.y &&
      p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x
    )
      inside = !inside;
  }
  return inside;
}

function closeSection(
  segments: Segment[],
  u: T.Vector3,
  v: T.Vector3,
  result: Section,
) {
  const nodes = new Map<string, { point: T.Vector3; neighbors: Set<string> }>();
  const seen = new Set<string>();
  for (const { a, b } of segments) {
    const first = pointKey(a),
      second = pointKey(b);
    const key = first < second ? first + "|" + second : second + "|" + first;
    if (first === second || seen.has(key)) continue;
    seen.add(key);
    for (const [id, point, neighbor] of [
      [first, a, second],
      [second, b, first],
    ] as const) {
      if (!nodes.has(id)) nodes.set(id, { point, neighbors: new Set() });
      nodes.get(id)!.neighbors.add(neighbor);
    }
    result.segments.push({ a, b });
  }
  const visited = new Set<string>();
  const loops: {
    points: T.Vector3[];
    flat: T.Vector2[];
    area: number;
    parent: number;
    depth: number;
  }[] = [];
  for (const [id, node] of nodes) {
    const neighbors = [...node.neighbors];
    if (neighbors.length !== 2) result.corners.push(node.point);
    else {
      const a = nodes
        .get(neighbors[0])!
        .point.clone()
        .sub(node.point)
        .normalize();
      const b = nodes
        .get(neighbors[1])!
        .point.clone()
        .sub(node.point)
        .normalize();
      if (a.dot(b) > -0.9999) result.corners.push(node.point);
    }
    if (visited.has(id)) continue;
    const points: T.Vector3[] = [];
    let current = id,
      previous = "";
    while (!visited.has(current)) {
      const nextNode = nodes.get(current)!;
      if (nextNode.neighbors.size !== 2) break;
      visited.add(current);
      points.push(nextNode.point);
      const next = [...nextNode.neighbors].find((n) => n !== previous)!;
      previous = current;
      current = next;
    }
    if (current !== id || points.length < 3) continue;
    const flat = points.map((p) => new T.Vector2(p.dot(u), p.dot(v)));
    const area = Math.abs(T.ShapeUtils.area(flat));
    if (area > tolerance ** 2)
      loops.push({ points, flat, area, parent: -1, depth: 0 });
  }
  loops.sort((a, b) => b.area - a.area);
  loops.forEach((loop, i) => {
    for (let j = i - 1; j >= 0; j--) {
      if (!contains(loop.flat[0], loops[j].flat)) continue;
      loop.parent = j;
      loop.depth = loops[j].depth + 1;
      break;
    }
  });
  loops.forEach((loop, i) => {
    if (loop.depth % 2) return;
    const holes = loops.filter((hole) => hole.parent === i);
    const points = loop.points.concat(...holes.map((hole) => hole.points));
    for (const triangle of T.ShapeUtils.triangulateShape(
      loop.flat,
      holes.map((hole) => hole.flat),
    ))
      for (const j of triangle) result.fill.push(...points[j].toArray());
  });
}

export function buildSection(meshes: T.Object3D[], plane: T.Plane): Section {
  const result: Section = { segments: [], corners: [], fill: [], fills: [] };
  const u = new T.Vector3()
    .crossVectors(
      plane.normal,
      Math.abs(plane.normal.y) < 0.9
        ? T.Object3D.DEFAULT_UP
        : new T.Vector3(1, 0, 0),
    )
    .normalize();
  const v = plane.normal.clone().cross(u);
  const elements = new Map<string | T.Mesh, { segments: Segment[]; color?: string; opacity: number }>();
  for (const object of meshes) {
    const mesh = object as T.Mesh;
    if (!mesh.isMesh || !mesh.visible) continue;
    const geometry = mesh.geometry;
    const local = plane.clone().applyMatrix4(mesh.matrixWorld.clone().invert());
    if (!geometry.boundingBox) geometry.computeBoundingBox();
    if (!geometry.boundingBox!.intersectsPlane(local)) continue;
    const collect = (triangle: T.Triangle, index: number) => {
      const segment = triangleSection(
        [triangle.a, triangle.b, triangle.c],
        local,
      );
      if (!segment) return;
      segment.a.applyMatrix4(mesh.matrixWorld);
      segment.b.applyMatrix4(mesh.matrixWorld);
      const id =
        (mesh.userData.ids
          ? mesh.userData.ids[index] + (mesh.userData.idOffset ?? 0)
          : mesh.userData.itemID) ?? mesh;
      const key = typeof id === "number" ? JSON.stringify([mesh.userData.modelId, id]) : id;
      const list = elements.get(key);
      if (list) list.segments.push(segment);
      else elements.set(key, { segments: [segment], color: mesh.userData.highlightColor, opacity: mesh.userData.modelOpacity ?? 1 });
    };
    const tree = geometry.boundsTree as MeshBVH | undefined;
    if (tree) {
      tree.shapecast({
        intersectsBounds: (box) => box.intersectsPlane(local),
        intersectsTriangle: collect,
      });
    } else {
      const pos = geometry.getAttribute("position"),
        index = geometry.index;
      const triangle = new T.Triangle();
      for (let i = 0; i < (index?.count ?? pos.count); i += 3) {
        [triangle.a, triangle.b, triangle.c].forEach((p, j) =>
          p.fromBufferAttribute(pos, index ? index.getX(i + j) : i + j),
        );
        collect(triangle, i / 3);
      }
    }
  }
  const fills = new Map<string, {color?: string; opacity: number; fill: number[]}>();
  for (const { segments, color, opacity } of elements.values()) {
    const start = result.fill.length;
    closeSection(segments, u, v, result);
    const key = JSON.stringify([color, opacity]);
    const group = fills.get(key) ?? {color, opacity, fill: []};
    for (let i = start; i < result.fill.length; i++) group.fill.push(result.fill[i]);
    fills.set(key, group);
  }
  result.fills = [...fills.values()];
  return result;
}
