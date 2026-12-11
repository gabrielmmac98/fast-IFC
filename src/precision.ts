import * as T from "three";
export type Constraint =
  "free" | "ortho" | "X" | "Y" | "Z" | "horizontal" | "face";
export const UP = new T.Vector3(0, 1, 0);
export function workAxes(degrees: number) {
  const a = T.MathUtils.degToRad(degrees);
  return {
    X: new T.Vector3(Math.cos(a), 0, -Math.sin(a)),
    Y: new T.Vector3(Math.sin(a), 0, Math.cos(a)),
    Z: UP.clone(),
  };
}
export function projectMeasure(
  start: T.Vector3,
  point: T.Vector3,
  normal: T.Vector3,
  constraint: Constraint,
  degrees: number,
) {
  const axes = workAxes(degrees),
    delta = point.clone().sub(start);
  let resolved: string = constraint;
  if (constraint === "ortho") {
    resolved = (["X", "Y", "Z"] as const).reduce((a, b) =>
      Math.abs(delta.dot(axes[a])) >= Math.abs(delta.dot(axes[b])) ? a : b,
    );
  }
  let result = point.clone();
  if (resolved === "X" || resolved === "Y" || resolved === "Z")
    result
      .copy(start)
      .addScaledVector(axes[resolved], delta.dot(axes[resolved]));
  if (resolved === "horizontal") result.y = start.y;
  if (resolved === "face") result.addScaledVector(normal, -delta.dot(normal));
  const d = result.clone().sub(start);
  return {
    point: result,
    resolved,
    dx: d.dot(axes.X),
    dy: d.dot(axes.Y),
    dz: d.dot(axes.Z),
    projected: result.distanceTo(point) > 1e-5,
  };
}
// Marca apenas bordas abertas ou vincos; diagonais coplanares de triangulação não são snaps de aresta.
export function triangleEdges(
  positions: ArrayLike<number>,
  indices: ArrayLike<number>,
  stride = 3,
) {
  const flags = new Uint8Array(indices.length / 3);
  const edges = new Map<
    string,
    { tri: number; bit: number; normal: T.Vector3; count: number }
  >();
  const a = new T.Vector3(),
    b = new T.Vector3(),
    c = new T.Vector3();
  const key = (id: number) =>
    `${Math.round(positions[id * stride] * 1e5)},${Math.round(positions[id * stride + 1] * 1e5)},${Math.round(positions[id * stride + 2] * 1e5)}`;
  for (let i = 0; i < indices.length; i += 3) {
    const ids = [indices[i], indices[i + 1], indices[i + 2]],
      keys = ids.map(key);
    a.fromArray(positions, ids[0] * stride);
    b.fromArray(positions, ids[1] * stride);
    c.fromArray(positions, ids[2] * stride);
    const normal = b.clone().sub(a).cross(c.clone().sub(a)).normalize();
    for (let j = 0; j < 3; j++) {
      const k =
        keys[j] < keys[(j + 1) % 3]
          ? `${keys[j]}|${keys[(j + 1) % 3]}`
          : `${keys[(j + 1) % 3]}|${keys[j]}`;
      const old = edges.get(k),
        bit = 1 << j,
        tri = i / 3;
      if (!old) {
        edges.set(k, { tri, bit, normal: normal.clone(), count: 1 });
        flags[tri] |= bit;
      } else {
        old.count++;
        if (Math.abs(old.normal.dot(normal)) > 0.9995) {
          flags[old.tri] &= ~old.bit;
        } else {
          flags[tri] |= bit;
          flags[old.tri] |= old.bit;
        }
      }
    }
  }
  return flags;
}
export function boxCorners(box: T.Box3) {
  const points: T.Vector3[] = [];
  for (const x of [box.min.x, box.max.x])
    for (const y of [box.min.y, box.max.y])
      for (const z of [box.min.z, box.max.z])
        points.push(new T.Vector3(x, y, z));
  return points;
}
