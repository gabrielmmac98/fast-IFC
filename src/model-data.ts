import type { NorthData } from "./north";
import type { SerializedBVH } from "three-mesh-bvh";
export type ElementData = {
  id: number;
  name: string;
  type: string;
  floor: string;
  bounds: number[];
};
export type BatchData = {
  floor: string;
  opacity: number;
  positions: Float32Array;
  normals: Int16Array;
  colors: Uint8Array;
  indices: Uint32Array;
  ids: Uint32Array;
  edges: Uint8Array;
  ranges: { id: number; start: number; count: number }[];
  bvh: SerializedBVH;
};

export type Vec3 = [number, number, number];
export type ModelPose = {
  position: Vec3;
  anchor: Vec3;
  angle: number;
  visible: boolean;
};
export type SceneModel = {
  id: string;
  file: File;
  manualNorth?: number;
  color?: string;
  opacity?: number;
  anchoredPosition?: Vec3;
  pose: ModelPose;
  schema: string;
  north: NorthData;
  origin: Vec3;
  placements: number;
};
export type StagedModel = {
  group: import("three").Group;
  elements: ElementData[];
  schema: string;
  north: NorthData;
  origin: Vec3;
  placements: number;
};
export const floorKey = (floor: string, modelId?: string) =>
  modelId ? JSON.stringify([modelId, floor]) : floor;
