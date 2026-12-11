import type { SceneModel } from "./model-data";

export type NorthData = {
  trueNorth: number | null;
  gridNorth: { angle: number; epsg: string } | null;
  issue?: string;
};

export const normalizeAngle = (angle: number) => ((angle % 360) + 360) % 360;
export const signedAngle = (angle: number) => normalizeAngle(angle + 180) - 180;
export const degrees = (angle: number) =>
  `${Number(angle.toFixed(2)).toLocaleString("pt-BR")}°`;

function trueDirection(model: SceneModel) {
  return model.manualNorth ?? model.north.trueNorth;
}

export function northLabel(model: SceneModel) {
  if (model.manualNorth != null)
    return `Direção indicada · ${degrees(signedAngle(model.manualNorth - 180))}`;
  if (model.north.trueNorth != null)
    return `TrueNorth em relação ao +Y do IFC · ${degrees(signedAngle(model.north.trueNorth - 180))}`;
  if (model.north.gridNorth)
    return `Norte da grade · EPSG:${model.north.gridNorth.epsg}`;
  return model.north.issue || "Norte não informado no IFC";
}

export function compareNorth(reference: SceneModel, model: SceneModel) {
  const a = trueDirection(reference),
    b = trueDirection(model);
  if (a != null && b != null) {
    return {
      correction: signedAngle(a + reference.pose.angle - b - model.pose.angle),
      source:
        reference.manualNorth != null || model.manualNorth != null
          ? "Direção indicada"
          : "TrueNorth",
    };
  }
  const ag = reference.north.gridNorth,
    bg = model.north.gridNorth;
  if (
    reference.manualNorth == null &&
    model.manualNorth == null &&
    ag &&
    bg &&
    ag.epsg === bg.epsg
  ) {
    return {
      correction: signedAngle(
        ag.angle + reference.pose.angle - bg.angle - model.pose.angle,
      ),
      source: `Norte da grade · EPSG:${ag.epsg}`,
    };
  }
  return null;
}

export function chooseNorthReference(models: SceneModel[]) {
  let reference: SceneModel | undefined;
  let best = 0;
  for (const model of models) {
    if (trueDirection(model) == null && !model.north.gridNorth) continue;
    const matching = models.filter(
      (other) => other.id !== model.id && compareNorth(model, other),
    ).length;
    const score = matching * 2 + (trueDirection(model) != null ? 2 : 1);
    if (score > best) {
      reference = model;
      best = score;
    }
  }
  return reference;
}
