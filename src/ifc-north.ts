import {
  IFCGEOMETRICREPRESENTATIONCONTEXT,
  IFCMAPCONVERSION,
  IFCMAPCONVERSIONSCALED,
  IFCPROJECT,
  type IfcAPI,
} from "web-ifc";
import { Vector3 } from "three";
import { signedAngle, type NorthData } from "./north";

const value = (field: unknown): unknown =>
  typeof field === "object" && field !== null && "value" in field
    ? field.value
    : field;

function number(field: unknown): number | null {
  const raw = value(field);
  return typeof raw === "number" && Number.isFinite(raw) ? raw : null;
}

function direction(ratios: unknown) {
  if (!Array.isArray(ratios)) return null;
  const x = number(ratios[0]),
    y = number(ratios[1]);
  if (x == null || y == null) return null;
  const vector = new Vector3(x, y, number(ratios[2]) ?? 0);
  return vector.lengthSq() > 1e-12 ? vector.normalize() : null;
}

function consensus(values: number[]) {
  const first = values[0];
  return first !== undefined &&
    values.every((angle) => Math.abs(signedAngle(angle - first)) < 0.1)
    ? first
    : null;
}

export function readIfcNorth(api: IfcAPI, model: number): NorthData {
  const get = (handle: unknown) => {
    const id = number(handle);
    return id !== null ? api.GetLine(model, id) : undefined;
  };
  const lines = (type: number) => {
    const ids = api.GetLineIDsWithType(model, type);
    return Array.from({ length: ids.size() }, (_, i) =>
      api.GetLine(model, ids.get(i)),
    );
  };

  const rootContexts = new Set(
    lines(IFCPROJECT).flatMap((project) =>
      (project.RepresentationContexts ?? []).map((handle: unknown) =>
        number(handle),
      ),
    ),
  );
  const contexts = lines(IFCGEOMETRICREPRESENTATIONCONTEXT).filter(
    (ctx) =>
      number(ctx.CoordinateSpaceDimension) === 3 &&
      (rootContexts.size === 0 || rootContexts.has(ctx.expressID)),
  );
  const modelContexts = contexts.filter((ctx) => {
    const type = value(ctx.ContextType);
    return typeof type === "string" && type.trim().toLowerCase() === "model";
  });
  // The WCS reference direction is not applied to streamed placements by web-ifc.
  const trueAngles = (preferred: typeof contexts) =>
    preferred.flatMap((context) => {
      const north = direction(get(context.TrueNorth)?.DirectionRatios);
      if (!north) return [];
      const wcs = get(context.WorldCoordinateSystem);
      const z =
        direction(get(wcs?.Axis)?.DirectionRatios) ?? new Vector3(0, 0, 1);
      const x =
        direction(get(wcs?.RefDirection)?.DirectionRatios) ??
        new Vector3(1, 0, 0);
      x.addScaledVector(z, -x.dot(z));
      if (x.lengthSq() < 1e-12) return [];
      x.normalize();
      const y = new Vector3().crossVectors(z, x);
      const oriented = x
        .multiplyScalar(north.x)
        .addScaledVector(y, north.y)
        .addScaledVector(z, north.z);
      return Math.hypot(oriented.x, oriented.y) > 1e-6
        ? [(Math.atan2(oriented.x, -oriented.y) * 180) / Math.PI]
        : [];
    });
  const modelAngles = trueAngles(modelContexts);
  const angles = modelAngles.length ? modelAngles : trueAngles(contexts);
  const trueNorth = consensus(angles);
  const contextIDs = new Set(contexts.map((ctx) => ctx.expressID));
  const rotations = [
    ...lines(IFCMAPCONVERSION),
    ...lines(IFCMAPCONVERSIONSCALED),
  ].flatMap((conversion) => {
    if (!contextIDs.has(number(conversion.SourceCRS))) return [];
    const name = value(get(conversion.TargetCRS)?.Name);
    const epsg =
      typeof name === "string"
        ? /\bEPSG\b\s*[:/ ]+\s*(\d+)\b/i.exec(name)?.[1]
        : null;
    if (!epsg) return [];
    const x = number(conversion.XAxisAbscissa),
      y = number(conversion.XAxisOrdinate);
    if ((x == null) !== (y == null) || Math.hypot(x ?? 1, y ?? 0) < 1e-6)
      return [];
    // Map conversion describes where the engineering X axis points in east/north.
    // In its engineering plane the grid-north vector is (sin θ, cos θ).
    return [{ epsg, angle: (Math.atan2(y ?? 0, -(x ?? 1)) * 180) / Math.PI }];
  });
  const gridAngle = consensus(rotations.map((grid) => grid.angle));
  const gridNorth =
    gridAngle != null &&
    rotations.every((grid) => grid.epsg === rotations[0].epsg)
      ? { angle: gridAngle, epsg: rotations[0].epsg }
      : null;
  return {
    trueNorth,
    gridNorth,
    issue:
      angles.length && trueNorth == null
        ? "TrueNorth divergente entre contextos"
        : undefined,
  };
}
