import {
  IfcAPI,
  IFCBUILDINGSTOREY,
  IFCGEOMETRICREPRESENTATIONCONTEXT,
  IFCRELCONTAINEDINSPATIALSTRUCTURE,
} from "web-ifc";
import * as T from "three";
import { MeshBVH } from "three-mesh-bvh";
import { triangleEdges } from "./precision";
import type { BatchData, ElementData } from "./model-data";

type Source = {
  vertices: Float32Array;
  indices: Uint32Array;
  edges: Uint8Array;
};
type Part = {
  id: number;
  source: Source;
  matrix: number[];
  color: { x: number; y: number; z: number; w: number };
};
type Bucket = {
  floor: string;
  opacity: number;
  parts: Part[];
  vertices: number;
  triangles: number;
};
self.onmessage = async (e: MessageEvent<ArrayBuffer>) => {
  const api = new IfcAPI();
  let model: number | undefined;
  let disposed = false;
  try {
    api.SetWasmPath("/");
    await api.Init();
    model = api.OpenModel(new Uint8Array(e.data), {
      COORDINATE_TO_ORIGIN: true,
      CIRCLE_SEGMENTS: 12,
    });
    if (model < 0)
      throw new Error("Arquivo IFC inválido ou versão não suportada.");
    const schema = api.GetModelSchema(model),
      storeys = new Map<number, string>(),
      floors = new Map<number, string>();
    let north: number | null = null;
    const contexts = api.GetLineIDsWithType(
      model,
      IFCGEOMETRICREPRESENTATIONCONTEXT,
    );
    for (let i = 0; i < contexts.size(); i++) {
      const ctx = api.GetLine(model, contexts.get(i));
      if (
        ctx.ContextType?.value?.toLowerCase() !== "model" ||
        !ctx.TrueNorth?.value
      )
        continue;
      const ratios = api.GetLine(model, ctx.TrueNorth.value)?.DirectionRatios;
      const x = ratios?.[0]?.value ?? ratios?.[0],
        y = ratios?.[1]?.value ?? ratios?.[1];
      if (Number.isFinite(x) && Number.isFinite(y) && Math.hypot(x, y) > 0) {
        // IFC +Y points toward viewer -Z.
        north = T.MathUtils.radToDeg(Math.atan2(x, -y));
        break;
      }
    }
    const ids = api.GetLineIDsWithType(model, IFCBUILDINGSTOREY);
    for (let i = 0; i < ids.size(); i++) {
      const line = api.GetLine(model, ids.get(i));
      storeys.set(line.expressID, line.Name?.value || `Pavimento ${i + 1}`);
    }
    const rels = api.GetLineIDsWithType(
      model,
      IFCRELCONTAINEDINSPATIALSTRUCTURE,
    );
    for (let i = 0; i < rels.size(); i++) {
      const rel = api.GetLine(model, rels.get(i));
      for (const el of rel.RelatedElements || [])
        floors.set(
          el.value,
          storeys.get(rel.RelatingStructure?.value) || "Outros elementos",
        );
    }
    const sources = new Map<number, Source>(),
      elements = new Map<number, ElementData>(),
      buckets: Bucket[] = [],
      current = new Map<string, Bucket>();
    const origin = new T.Vector3();
    let hasOrigin = false;
    let placements = 0;
    api.StreamAllMeshes(model, (mesh) => {
      const line = api.GetLine(model!, mesh.expressID),
        floor = floors.get(mesh.expressID) || "Outros elementos";
      if (!elements.has(mesh.expressID))
        elements.set(mesh.expressID, {
          id: mesh.expressID,
          name: line.Name?.value || `Elemento #${mesh.expressID}`,
          type: api.GetNameFromTypeCode(line.type),
          floor,
          bounds: [
            Infinity,
            Infinity,
            Infinity,
            -Infinity,
            -Infinity,
            -Infinity,
          ],
        });
      const seen = new Set<string>();
      for (let i = 0; i < mesh.geometries.size(); i++) {
        const placed = mesh.geometries.get(i),
          signature = `${placed.geometryExpressID}:${placed.flatTransformation.join(",")}`;
        if (seen.has(signature)) continue;
        seen.add(signature);
        let source = sources.get(placed.geometryExpressID);
        if (!source) {
          const geom = api.GetGeometry(model!, placed.geometryExpressID),
            vertices = api
              .GetVertexArray(geom.GetVertexData(), geom.GetVertexDataSize())
              .slice(),
            indices = api
              .GetIndexArray(geom.GetIndexData(), geom.GetIndexDataSize())
              .slice();
          geom.delete();
          source = {
            vertices,
            indices,
            edges: triangleEdges(vertices, indices, 6),
          };
          sources.set(placed.geometryExpressID, source);
        }
        if (!source.indices.length) continue;
        if (!hasOrigin) {
          origin
            .fromArray(source.vertices)
            .applyMatrix4(new T.Matrix4().fromArray(placed.flatTransformation));
          hasOrigin = true;
        }
        const opacity = Math.max(
            0.05,
            Math.min(1, Math.round(placed.color.w * 20) / 20),
          ),
          key = `${floor}|${opacity}`;
        let bucket = current.get(key);
        if (!bucket || bucket.vertices + source.vertices.length / 6 > 160000) {
          bucket = { floor, opacity, parts: [], vertices: 0, triangles: 0 };
          buckets.push(bucket);
          current.set(key, bucket);
        }
        bucket.parts.push({
          id: mesh.expressID,
          source,
          matrix: placed.flatTransformation,
          color: placed.color,
        });
        bucket.vertices += source.vertices.length / 6;
        bucket.triangles += source.indices.length / 3;
        placements++;
      }
      if (elements.size % 250 === 0)
        self.postMessage({
          kind: "progress",
          text: `Lendo ${elements.size.toLocaleString("pt-BR")} elementos…`,
        });
    });
    if (!placements) throw new Error("Nenhuma geometria encontrada neste IFC.");
    const coordinates = api.GetCoordinationMatrix(model);
    const sourceOrigin =
      coordinates?.length === 16
        ? origin
            .clone()
            .applyMatrix4(new T.Matrix4().fromArray(coordinates).invert())
        : origin;
    api.CloseModel(model);
    model = undefined;
    api.Dispose();
    disposed = true;
    sources.clear();
    let triangles = 0;
    for (let b = 0; b < buckets.length; b++) {
      const bucket = buckets[b];
      self.postMessage({
        kind: "progress",
        text: `Otimizando geometria ${b + 1}/${buckets.length}…`,
      });
      const positions = new Float32Array(bucket.vertices * 3),
        normals = new Int16Array(bucket.vertices * 3),
        colors = new Uint8Array(bucket.vertices * 3),
        indices = new Uint32Array(bucket.triangles * 3),
        elementIDs = new Uint32Array(bucket.triangles),
        edges = new Uint8Array(bucket.triangles),
        ranges: BatchData["ranges"] = [];
      let offset = 0,
        indexOffset = 0;
      for (const part of bucket.parts) {
        const matrix = new T.Matrix4().fromArray(part.matrix),
          normalMatrix = new T.Matrix3().getNormalMatrix(matrix),
          p = new T.Vector3(),
          n = new T.Vector3(),
          box = elements.get(part.id)!.bounds;
        for (let j = 0; j < part.source.vertices.length; j += 6) {
          p.fromArray(part.source.vertices, j).applyMatrix4(matrix).sub(origin);
          n.fromArray(part.source.vertices, j + 3)
            .applyMatrix3(normalMatrix)
            .normalize();
          const at = (offset + j / 6) * 3;
          positions.set([p.x, p.y, p.z], at);
          normals.set(
            [
              Math.round(n.x * 32767),
              Math.round(n.y * 32767),
              Math.round(n.z * 32767),
            ],
            at,
          );
          colors.set(
            [
              Math.round(part.color.x * 255),
              Math.round(part.color.y * 255),
              Math.round(part.color.z * 255),
            ],
            at,
          );
          box[0] = Math.min(box[0], p.x);
          box[1] = Math.min(box[1], p.y);
          box[2] = Math.min(box[2], p.z);
          box[3] = Math.max(box[3], p.x);
          box[4] = Math.max(box[4], p.y);
          box[5] = Math.max(box[5], p.z);
        }
        // Transformações espelhadas precisam inverter a orientação das faces.
        const mirrored = matrix.determinant() < 0;
        for (let j = 0; j < part.source.indices.length; j += 3) {
          indices[indexOffset + j] = part.source.indices[j] + offset;
          indices[indexOffset + j + 1] =
            part.source.indices[j + (mirrored ? 2 : 1)] + offset;
          indices[indexOffset + j + 2] =
            part.source.indices[j + (mirrored ? 1 : 2)] + offset;
          let mask = part.source.edges[j / 3];
          edges[(indexOffset + j) / 3] = mirrored
            ? ((mask & 1) << 2) | (mask & 2) | ((mask & 4) >> 2)
            : mask;
        }
        elementIDs.fill(
          part.id,
          indexOffset / 3,
          (indexOffset + part.source.indices.length) / 3,
        );
        ranges.push({
          id: part.id,
          start: indexOffset,
          count: part.source.indices.length,
        });
        offset += part.source.vertices.length / 6;
        indexOffset += part.source.indices.length;
      }
      const geometry = new T.BufferGeometry();
      geometry.setAttribute("position", new T.BufferAttribute(positions, 3));
      geometry.setIndex(new T.BufferAttribute(indices, 1));
      const tree = new MeshBVH(geometry, {
        indirect: true,
        targetLeafSize: 12,
      });
      const bvh = MeshBVH.serialize(tree, { cloneBuffers: false });
      const data: BatchData = {
        floor: bucket.floor,
        opacity: bucket.opacity,
        positions,
        normals,
        colors,
        indices,
        ids: elementIDs,
        edges,
        ranges,
        bvh,
      };
      const transfer = new Set<ArrayBuffer>([
        positions.buffer,
        normals.buffer,
        colors.buffer,
        indices.buffer,
        elementIDs.buffer,
        edges.buffer,
        ...(bvh.roots as ArrayBuffer[]),
      ]);
      if (bvh.indirectBuffer)
        transfer.add(bvh.indirectBuffer.buffer as ArrayBuffer);
      self.postMessage({ kind: "batch", data }, { transfer: [...transfer] });
      triangles += bucket.triangles;
      bucket.parts = [];
    }
    const valid = [...elements.values()].filter((el) =>
      Number.isFinite(el.bounds[0]),
    );
    self.postMessage({
      kind: "done",
      schema,
      elements: valid,
      triangles,
      placements,
      batches: buckets.length,
      origin: sourceOrigin.toArray(),
      north,
    });
  } catch (err) {
    self.postMessage({
      kind: "error",
      message: err instanceof Error ? err.message : String(err),
    });
  } finally {
    if (model !== undefined && model >= 0) api.CloseModel(model);
    if (!disposed) api.Dispose();
  }
};
