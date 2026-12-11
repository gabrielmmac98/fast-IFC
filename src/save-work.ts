type SaveHandle = {
  createWritable(): Promise<{
    write(data: Blob): Promise<void>;
    close(): Promise<void>;
    abort(): Promise<void>;
  }>;
};
type SaveWindow = Window & {
  chooseIFCFlowSaveFile?: (name: string, size: number) => Promise<string>;
  showSaveFilePicker?: (options: {
    suggestedName: string;
    types: { description: string; accept: Record<string, string[]> }[];
  }) => Promise<SaveHandle>;
};

export async function saveWorkAs(
  file: Blob,
  name: string,
): Promise<"saved" | "cancelled" | "download"> {
  const target = window as SaveWindow;
  if (target.chooseIFCFlowSaveFile) {
    const token = await target.chooseIFCFlowSaveFile(name, file.size);
    if (!token) return "cancelled";
    const response = await fetch("/__ifcflow_save", {
      method: "POST",
      headers: { "X-IFCFlow-Save": token },
      body: file,
    });
    if (!response.ok) throw new Error((await response.text()).trim());
    return "saved";
  }
  if (!target.showSaveFilePicker) return "download";
  try {
    const handle = await target.showSaveFilePicker({
      suggestedName: name,
      types: [
        {
          description: "Trabalho IFC Flow",
          accept: { "application/octet-stream": [".ifcflow"] },
        },
      ],
    });
    const writable = await handle.createWritable();
    try {
      await writable.write(file);
      await writable.close();
    } catch (error) {
      await writable.abort().catch(() => {});
      throw error;
    }
    return "saved";
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError")
      return "cancelled";
    // Some preview clients expose the API but disallow the picker in an embedded frame.
    if (error instanceof DOMException && error.name === "SecurityError")
      return "download";
    throw error;
  }
}

export function projectName(name: string) {
  const safe = name.trim().replace(/[<>:"/\\|?*\p{Cc}]/gu, "_") || "Trabalho";
  return /\.ifcflow$/i.test(safe) ? safe : `${safe}.ifcflow`;
}

export function downloadWork(file: Blob, name: string) {
  const url = URL.createObjectURL(file);
  const link = document.createElement("a");
  link.href = url;
  link.download = projectName(name);
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
