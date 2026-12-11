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
