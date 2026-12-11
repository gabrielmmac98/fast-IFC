import * as T from "three";
import type { ModelPose, Vec3 } from "./model-data";

export function parseMoveDistance(text: string): number | null {
  if (!text.trim()) return null;
  const match = text.trim().match(/^([+-]?(?:\d+(?:[.,]\d*)?|[.,]\d+))\s*(mm|cm|m)?$/i);
  if (!match) throw new Error("Informe uma distância como 0,05 m, 5 cm ou 50 mm.");
  const value = Number(match[1].replace(",", ".")) * ({m:1,cm:0.01,mm:0.001}[match[2]?.toLowerCase() ?? "m"]!);
  if (!Number.isFinite(value)) throw new Error("A distância precisa ser finita.");
  return value;
}

export function moveEndpoint(start: T.Vector3, point: T.Vector3, distance: number | null, fallback?: T.Vector3) {
  if (distance == null) return point.clone();
  const direction = point.clone().sub(start);
  if (direction.lengthSq() < 1e-16 && fallback) direction.copy(fallback);
  return direction.lengthSq() < 1e-16 ? start.clone() : direction.normalize().multiplyScalar(distance).add(start);
}

export function replacementPose(pose: ModelPose, oldOrigin: Vec3, newOrigin: Vec3) {
  const shift = new T.Vector3().fromArray(oldOrigin).sub(new T.Vector3().fromArray(newOrigin));
  return { pose: { ...pose, anchor: new T.Vector3().fromArray(pose.anchor).add(shift).toArray() }, shift: shift.toArray() };
}
