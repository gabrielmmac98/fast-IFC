import * as T from "three";
import type { Viewer } from "./engine";
import type { StagedModel } from "./model-data";

export function stageIFC(
  viewer: Viewer,
  file: File,
  signal: AbortSignal,
  progress: (text: string) => void,
) {
  return new Promise<StagedModel>((resolve, reject) => {
    signal.throwIfAborted();
    const group = new T.Group();
    const worker = new Worker(new URL("./ifc.worker.ts", import.meta.url), {
      type: "module",
    });
    let settled = false;

    function cleanup() {
      settled = true;
      signal.removeEventListener("abort", abort);
      worker.terminate();
    }
    function fail(error: unknown) {
      if (settled) return;
      cleanup();
      viewer.disposeGroup(group);
      reject(error);
    }
    function abort() {
      fail(signal.reason);
    }

    signal.addEventListener("abort", abort, { once: true });
    worker.onerror = () => fail(new Error("Falha no leitor IFC."));
    worker.onmessageerror = () =>
      fail(new Error("Falha ao receber a geometria IFC."));
    worker.onmessage = ({ data }) => {
      try {
        if (data.kind === "error") throw new Error(data.message);
        if (data.kind === "progress") progress(data.text);
        if (data.kind === "batch") viewer.addBatch(group, data.data);
        if (data.kind === "done") {
          if (!data.elements.length)
            throw new Error("O IFC não contém geometria.");
          cleanup();
          resolve({ ...data, group });
        }
      } catch (error) {
        fail(error);
      }
    };
    file
      .arrayBuffer()
      .then((buffer) => {
        if (!settled) worker.postMessage(buffer, [buffer]);
      })
      .catch(fail);
  });
}
