export const renderProfiles = {
  eco: { label: "Econômico", scale: 0.75, movingScale: 0.5 },
  balanced: { label: "Equilibrado", scale: 1, movingScale: 0.75 },
  high: { label: "Alta qualidade" },
} as const;

export type RenderProfile = keyof typeof renderProfiles;
export type Theme = "light" | "dark";

export function savedPreference(key: string) {
  return localStorage.getItem(`fast-ifc.${key}`) ?? localStorage.getItem(`ifc-flow.${key}`);
}

export function initialRenderProfile(): RenderProfile {
  const saved = savedPreference("profile");
  return saved === "balanced" || saved === "high" ? saved : "eco";
}

export function initialTheme(): Theme {
  const saved = savedPreference("theme");
  if (saved === "dark" || saved === "light") return saved;
  return matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}
