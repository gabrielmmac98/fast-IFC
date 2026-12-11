type SaveHandle = {
  createWritable(): Promise<{
    write(data: Blob): Promise<void>;
    close(): Promise<void>;
    abort(): Promise<void>;
  }>;
};
type SaveWindow = Window & {
  chooseFastIFCSaveFile?: (name: string, size: number) => Promise<string>;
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
  if (target.chooseFastIFCSaveFile) {
    const token = await target.chooseFastIFCSaveFile(name, file.size);
    if (!token) return "cancelled";
    const response = await fetch("/__fastifc_save", {
      method: "POST",
      headers: { "X-FastIFC-Save": token },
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
          description: "Trabalho Fast IFC",
          accept: { "application/octet-stream": [".fastifc"] },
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
  const safe = name.replace(/\.ifcflow$/i, "").trim().replace(/[<>:"/\\|?*\p{Cc}]/gu, "_") || "Trabalho";
  return /\.fastifc$/i.test(safe) ? safe : `${safe}.fastifc`;
}

export function downloadWork(file: Blob, name: string) {
  const url = URL.createObjectURL(file);
  const link = document.createElement("a");
  link.href = url;
  link.download = projectName(name);
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
