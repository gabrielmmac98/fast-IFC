import { z } from "zod";
import type { SceneModel } from "./model-data";

const vector = z.tuple([z.number(), z.number(), z.number()]);
const anchor = z.object({ modelId: z.string(), point: vector });
const measurement = z.object({
  id: z.int().positive(),
  value: z.number().nonnegative(),
  a: vector,
  b: vector,
  dx: z.number(),
  dy: z.number(),
  dz: z.number(),
  constraint: z.string(),
  yaw: z.number(),
  projected: z.boolean(),
  attachmentA: anchor.optional(),
  attachmentB: anchor.optional(),
});
const settings = z.object({
  camera: vector,
  target: vector,
  pivot: vector.nullable(),
  pivotName: z.string(),
  yaw: z.number(),
  activeModel: z.string().nullable(),
  view: z.enum(["iso", "top", "front", "side"]),
  profile: z.enum(["eco", "balanced", "high"]),
  theme: z.enum(["light", "dark"]),
  snap: z.boolean(),
  constraint: z.enum(["free", "ortho", "X", "Y", "Z", "horizontal", "face"]),
  hidden: z.array(z.string()),
  showPlane: z.boolean(),
  showFill: z.boolean(),
  showEdges: z.boolean(),
  tab: z
    .enum(["properties", "models", "measure", "cuts"])
    .default("properties"),
  left: z.boolean().default(true),
  alignNorth: z.boolean().default(false),
  northReference: z.string().nullable().default(null),
  importPosition: z.enum(["shared", "overlap"]).default("shared"),
  expanded: z.array(z.string()).default([]),
  toolbar: z
    .tuple([z.number().min(0).max(1), z.number().min(0).max(1)])
    .nullable(),
  cut: z.object({
    active: z.boolean(),
    reverse: z.boolean(),
    axis: z.enum(["X", "Y", "Z", "face"]),
    percent: z.number().min(0).max(100),
    face: z.object({ normal: vector, constant: z.number() }).nullable(),
  }),
  measurements: z.array(measurement),
});
const manifest = z.object({
  version: z.literal(1),
  models: z
    .array(
      z.object({
        id: z.string().min(1),
        name: z.string().regex(/\.ifc$/i),
        size: z.int().positive(),
        manualNorth: z.number().optional(),
        color: z.string().regex(/^#[0-9a-f]{6}$/i).optional(),
        opacity: z.number().min(0).max(1).optional(),
        anchoredPosition: vector.optional(),
        pose: z.object({
          position: vector,
          anchor: vector,
          angle: z.number(),
          visible: z.boolean(),
        }),
      }),
    )
    .min(1),
  settings,
});
export type ProjectSettings = z.infer<typeof settings>;
export type SavedModel = z.infer<typeof manifest>["models"][number];
const signature = 0x49464346; // IFCF
const maximumManifest = 16 * 1024 * 1024;

export function writeProject(models: SceneModel[], settings: ProjectSettings) {
  const metadata = manifest.parse({
    version: 1,
    settings,
    models: models.map(({ id, file, pose, manualNorth, color, opacity, anchoredPosition }) => ({
      manualNorth,
      color,
      opacity,
      anchoredPosition,
      id,
      name: file.name,
      size: file.size,
      pose,
    })),
  });
  const json = new TextEncoder().encode(JSON.stringify(metadata));
  if (json.length > maximumManifest)
    throw new Error("O trabalho tem configurações demais para salvar.");
  const header = new DataView(new ArrayBuffer(8));
  header.setUint32(0, signature);
  header.setUint32(4, json.length);
  // File blobs are kept as parts, avoiding base64 and full-size copies in JS.
  return new Blob([header, json, ...models.map((model) => model.file)], {
    type: "application/octet-stream",
  });
}

export async function readProject(file: File) {
  if (file.size < 8) throw new Error("Arquivo de trabalho inválido.");
  const header = new DataView(await file.slice(0, 8).arrayBuffer());
  const length = header.getUint32(4);
  if (
    header.getUint32(0) !== signature ||
    length > maximumManifest ||
    length > file.size - 8
  ) {
    throw new Error("Arquivo de trabalho inválido ou de outra versão.");
  }
  const parsed = manifest.parse(
    JSON.parse(await file.slice(8, 8 + length).text()),
  );
  let offset = 8 + length;
  const ids = new Set<string>();
  const files = parsed.models.map((model) => {
    const end = offset + model.size;
    if (ids.has(model.id) || end > file.size)
      throw new Error("O trabalho contém IFCs inválidos ou incompletos.");
    ids.add(model.id);
    const part = new File([file.slice(offset, end)], model.name);
    offset = end;
    return part;
  });
  if (offset !== file.size)
    throw new Error("O tamanho do arquivo de trabalho não confere.");
  return { ...parsed, files };
}
