// Reversible baseline from release 2.6.1 (commit f6181e4).
// Keep this value: setting IFC_SATURATION back to 1 restores the original colors.
export const ORIGINAL_IFC_SATURATION = 1;
export const IFC_SATURATION = 1.08;

export function ifcDisplayColor(red: number, green: number, blue: number, saturation = IFC_SATURATION): [number, number, number] {
  if (saturation === ORIGINAL_IFC_SATURATION) return [red, green, blue].map((channel) => Math.round(channel * 255)) as [number, number, number];
  const gray = red * 0.2126 + green * 0.7152 + blue * 0.0722;
  return [red, green, blue].map((channel) => Math.round(Math.max(0, Math.min(1, gray + (channel - gray) * saturation)) * 255)) as [number, number, number];
}
