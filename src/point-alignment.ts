import { Vector3, MathUtils } from "three";
import type { ModelPose, Vec3 } from "./model-data";
import { normalizeAngle, signedAngle } from "./north";

export function alignCorrespondingPoints(
  pose: ModelPose,
  source: [Vec3, Vec3],
  target: [Vec3, Vec3],
) {
  const a = new Vector3()
    .fromArray(source[1])
    .sub(new Vector3().fromArray(source[0]));
  const b = new Vector3()
    .fromArray(target[1])
    .sub(new Vector3().fromArray(target[0]));
  if (Math.min(Math.hypot(a.x, a.z), Math.hypot(b.x, b.z)) < 0.001)
    throw new Error("Escolha pontos distintos no plano horizontal.");
  const correction = signedAngle(
    MathUtils.radToDeg(Math.atan2(b.x, b.z) - Math.atan2(a.x, a.z)),
  );
  const radians = MathUtils.degToRad(correction);
  const position = new Vector3()
    .fromArray(pose.position)
    .sub(new Vector3().fromArray(source[0]))
    .applyAxisAngle(new Vector3(0, 1, 0), radians)
    .add(new Vector3().fromArray(target[0]))
    .toArray();
  return {
    pose: { ...pose, position, angle: normalizeAngle(pose.angle + correction) },
    correction,
    difference: Math.abs(Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z)),
  };
}
